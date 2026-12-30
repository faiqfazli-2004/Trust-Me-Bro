import { issueSignedToken, presignUrl, get, put, del } from '@vercel/blob'
import { waitUntil } from '@vercel/functions'
import { gunzipSync } from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { check, random, digest, cloud, root, run, tx, log, all, one } from './db.js'
import { locked } from './cloud.js'
const execute = promisify(execFile)
const sourceName = (f) => f.id + '/source.' + f.format
const store = () => (process.env.TMB_STATE_KEY ? 'rehearsal/' : 'uploads/')
const incoming = (req, key) =>
  store() + 'incoming/' + digest([req.s.token, req.params.kind, req.params.id, key].join('|'))
const keyPath = (file) => store() + 'files/' + file

export async function issue(req, res, limit) {
  const key = random(),
    options = {
      pathname: incoming(req, key),
      validUntil: Date.now() + 900000,
      maximumSizeInBytes: limit,
    }
  const token = await issueSignedToken({ ...options, operations: ['put'] })
  const { presignedUrl } = await presignUrl(token, {
    ...options,
    access: 'private',
    operation: 'put',
    allowOverwrite: false,
    addRandomSuffix: false,
    ttlDays: 1,
  })
  res.json({ key, presignedUrl })
}
async function fetchBytes(key) {
  const obj = await get(key, { access: 'private' })
  check(obj?.stream, 'Upload missing. Please try again.', 404)
  return Buffer.from(await new Response(obj.stream).arrayBuffer())
}
export async function receive(req, res, limit) {
  const { key, name } = req.body
  check(
    typeof key === 'string' && /^[\w-]{20,32}$/.test(key) && typeof name === 'string' && name.length <= 300,
  )
  const temp = path.join(root, random()),
    src = incoming(req, key)
  const data = await fetchBytes(src)
  check(data.length <= limit, 'File exceeds upload limit.', 400)
  fs.writeFileSync(temp, data)
  // A different instance may win the snapshot write. Keep the staged upload for a retry.
  res.once('finish', () => {
    if (res.statusCode === 200) waitUntil(del(src).catch(() => {}))
  })
  return { originalname: name, path: temp, size: data.length }
}
export async function storeFile(file, res) {
  const data = await fs.promises.readFile(path.join(root, file))
  await put(keyPath(file), data, { access: 'private', addRandomSuffix: false, allowOverwrite: true })
  // A rejected conditional write cannot reference this new, randomly named upload.
  res?.once('finish', () => {
    if (res.statusCode === 409) waitUntil(del(keyPath(file)).catch(() => {}))
  })
}
export async function hydrate(file) {
  if (!cloud) return
  const out = path.join(root, file)
  if (fs.existsSync(out)) return
  const data = await fetchBytes(keyPath(file))
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, data)
}
export async function loadBackup() {
  for (const a of all('SELECT id FROM assets UNION SELECT id FROM clips')) await hydrate(a.id)
  for (const f of all('SELECT * FROM files')) {
    await hydrate(sourceName(f))
    if (f.pages)
      for (const name of ['slides.pdf', ...Array.from({ length: f.pages }, (_, i) => i + 1 + '.jpg')])
        await hydrate(f.id + '/' + name)
  }
}
function office() {
  const to = path.join(root, 'office', 'wasm')
  const worker = path.join(root, 'office', 'dist', 'subprocess.worker.cjs')
  if (!fs.existsSync(worker)) {
    fs.mkdirSync(to, { recursive: true })
    const pack = path.resolve('packed-office')
    for (let name of fs.readdirSync(pack)) {
      if (!name.endsWith('.gz')) continue
      const local = path.join(to, name.slice(0, -3))
      fs.writeFileSync(local, gunzipSync(fs.readFileSync(path.join(pack, name))))
    }
    // The package's subprocess imports ../wasm/loader.cjs relative to itself.
    fs.mkdirSync(path.dirname(worker), { recursive: true })
    fs.copyFileSync(path.join(pack, 'subprocess.worker.cjs'), worker)
  }
  return to
}
export function processAfterSave(res, id, notify) {
  // Start after the version row has been committed, keep the function alive until its assets are ready.
  const result = new Promise((resolve) => {
    res.once('finish', () => resolve(res.statusCode === 200))
    res.once('close', () => resolve(false))
  })
  waitUntil(
    result
      .then(async (ok) => {
        if (!ok) return
        const f = await locked(() => one("select * from files where id=? and status='Processing'", id))
        if (!f) return
        let output
        try {
          await hydrate(sourceName(f))
          const dir = path.join(root, id)
          const env = {
            TMB_RENDER: 'pdfium',
            PATH: process.env.PATH,
            SystemRoot: process.env.SystemRoot || '',
            TEMP: root,
            TMP: root,
            HOME: root,
          }
          if (f.format === 'pptx') env.TMB_OFFICE = office()
          await execute(
            process.execPath,
            [fileURLToPath(new URL('./worker.js', import.meta.url)), dir, f.format],
            { cwd: dir, env, timeout: 195000, windowsHide: true },
          )
          output = JSON.parse(fs.readFileSync(path.join(dir, 'ready.json')))
          await storeFile(id + '/slides.pdf')
          for (let i = 1; i <= output.pages; i += 4)
            await Promise.all(
              Array.from({ length: Math.min(4, output.pages - i + 1) }, (_, k) =>
                storeFile(id + '/' + (i + k) + '.jpg'),
              ),
            )
        } catch (e) {
          console.error('Deck processing error', e.name, e.code, String(e.stderr || '').slice(0, 240))
          output = null
        }
        for (let i = 0; i < 5; i++) {
          try {
            await locked(
              () =>
                tx(() => {
                  if (!one('select 1 from files where id=?', id)) return
                  if (output) {
                    run('UPDATE files SET active=0 WHERE owner=?', f.owner)
                    run(
                      "UPDATE files SET status='Ready for preview',active=1,pages=?,width=?,height=?,warning=? WHERE id=?",
                      output.pages,
                      output.width,
                      output.height,
                      output.warning,
                      id,
                    )
                    log('worker', 'Processed', id)
                  } else
                    run(
                      "UPDATE files SET status='Upload failed',warning='Retry conversion or upload a PDF export.' WHERE id=?",
                      id,
                    )
                }),
              true,
            )
            notify()
            return
          } catch (e) {
            if (i === 4) throw e
          }
        }
      })
      .catch((e) => console.error('Deck status unavailable', e.name)),
  )
}
export function discard(res, files) {
  if (!cloud || !files.length) return
  res.once('finish', () => {
    if (res.statusCode === 200) waitUntil(del(files.map(keyPath)).catch(() => {}))
  })
}
export function discardVersion(res, id) {
  const f = one('SELECT * FROM files WHERE id=?', id)
  if (f)
    discard(res, [
      sourceName(f),
      ...(f.pages
        ? [id + '/slides.pdf', ...Array.from({ length: f.pages }, (_, n) => id + '/' + (n + 1) + '.jpg')]
        : []),
    ])
}
