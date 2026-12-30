import { issue, receive, storeFile, hydrate, loadBackup, processAfterSave, discard } from './cloud-files.js'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { spawn, execFile } from 'node:child_process'
import multer from 'multer'
import sharp from 'sharp'
import { ZipFile } from 'yazl'
import {
  cloud,
  get,
  set,
  run,
  one,
  all,
  root,
  random,
  tx,
  who,
  check,
  log,
  db,
  user,
  people,
  topicList,
} from './db.js'
import { stamp } from './admin.js'
import { requireOk, participants, judges } from './competition.js'
let running = false
export function queue(notify) {
  if (running) return
  const f = one("SELECT * FROM files WHERE status='Processing' ORDER BY time LIMIT 1")
  if (!f) return
  running = true
  let dir = path.join(root, f.id)
  let env = Object.fromEntries(
    ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'HOME', 'PDF_BIN', 'SOFFICE', 'WINDIR', 'PATHEXT']
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k]]),
  )
  const task = spawn(
    process.execPath,
    [fileURLToPath(new URL('./worker.js', import.meta.url)), dir, f.format],
    { env, cwd: dir, timeout: 180000, windowsHide: true, stdio: 'ignore' },
  )
  task.on('error', () => {})
  task.once('close', (code) => {
    try {
      if (code !== 0) throw Error()
      const v = JSON.parse(fs.readFileSync(path.join(dir, 'ready.json')))
      tx(() => {
        run('UPDATE files SET active=0 WHERE owner=?', f.owner)
        run(
          "UPDATE files SET status='Ready for preview',active=1,pages=?,width=?,height=?,warning=? WHERE id=?",
          v.pages,
          v.width,
          v.height,
          v.warning,
          f.id,
        )
        log('worker', 'Processed', f.id)
      })
    } catch {
      run(
        "UPDATE files SET status='Upload failed',warning='Cannot read this file. Check the format or export a PDF with up to 100 slides.' WHERE id=?",
        f.id,
      )
    }
    running = false
    notify()
    queue(notify)
  })
}
const deck = (id) => one('SELECT * FROM files WHERE id=?', id)
function playing(id) {
  const live = get('live')
  return live.video === id || live.resume?.video === id
}
function editor(s, id, write = true) {
  let row = who(id)
  check(row?.role === 'participant' && (s.role === 'admin' || (s.role === 'participant' && s.id === id)))
  if (write && s.role !== 'admin') {
    const cfg = get('settings'),
      lock = JSON.parse(row.data).lock
    check(
      lock === 'Open' || (lock !== 'Locked' && (!cfg.deadline || stamp(cfg.deadline, cfg.zone) > Date.now())),
      'Submission locked. Ask the organiser to unlock it.',
    )
  }
}
export function fileAction(s, b) {
  if (b.cmd === 'removeVideo') {
    editor(s, b.id)
    let clip = one('SELECT * FROM clips WHERE owner=?', b.id)
    check(clip && !playing(clip.id), 'No clip available or video is in use.')
    run('DELETE FROM clips WHERE id=?', clip.id)
    fs.rmSync(path.join(root, clip.id), { force: true })
    log(s.id, 'Removed MP4', b.id)
    return
  }
  if (b.cmd === 'lock') {
    check(s.role === 'admin' && ['Open', 'Locked', 'Default'].includes(b.value))
    editor(s, b.id)
    run("UPDATE people SET data=json_set(data,'$.lock',?) WHERE id=?", b.value, b.id)
    return
  }
  const f = deck(b.id)
  requireOk(f, 'File not found.')
  editor(s, f.owner, b.cmd !== 'confirm')
  check(f.status !== 'Processing' && get('live').deck?.id !== f.id, 'File in use.')
  if (b.cmd === 'remove') {
    run('DELETE FROM files WHERE id=?', f.id)
    fs.rmSync(path.join(root, f.id), { recursive: true, force: true })
  } else if (b.cmd === 'retry') {
    requireOk(!f.pages, 'Already processed.')
    run("UPDATE files SET status='Processing',warning=null WHERE id=?", f.id)
  } else {
    requireOk(f.pages, 'Preview is not ready.')
    if (b.cmd === 'restore') {
      check(s.role === 'admin')
      run('UPDATE files SET active=0 WHERE owner=?', f.owner)
      run('UPDATE files SET active=1 WHERE id=?', f.id)
    } else {
      check(b.cmd === 'confirm' && f.active)
      run("UPDATE files SET status='Ready for presentation' WHERE id=?", f.id)
    }
  }
  log(s.id, b.cmd, f.owner)
}
export function files(app, notify) {
  if (cloud)
    app.post('/api/stage/:kind/:id', async (req, res) => {
      const { kind, id } = req.params
      if (kind === 'deck' || kind === 'video') editor(req.s, id)
      else check(req.s.role === 'admin' && ['photo', 'resource'].includes(kind))
      await issue(req, res, (kind === 'photo' ? 8 : get('settings').limit) * 1048576)
    })
  app.post('/api/upload/:kind/:id', (req, res, next) => {
    const { kind, id } = req.params
    if (kind === 'deck' || kind === 'video') editor(req.s, id)
    else check(req.s.role === 'admin' && ['photo', 'resource'].includes(kind))
    const parse =
      cloud && req.is('application/json')
        ? async (req, res, done) => {
            try {
              req.file = await receive(req, res, (kind === 'photo' ? 8 : get('settings').limit) * 1048576)
              done()
            } catch (e) {
              done(e)
            }
          }
        : multer({
            dest: root,
            limits: {
              fileSize: (kind === 'photo' ? 8 : get('settings').limit) * 1048576,
              files: 1,
              fields: 0,
            },
          }).single('file')
    parse(req, res, async (err) => {
      const f = req.file
      try {
        requireOk(!err && f?.size, 'File missing or exceeds the size limit.')
        const s = user(req.s.token)
        check(s)
        const key = random(),
          format = path.extname(f.originalname).slice(1).toLowerCase(),
          name = path.basename(f.originalname).slice(-180)
        let fd = fs.openSync(f.path, 'r'),
          head = Buffer.alloc(8)
        fs.readSync(fd, head)
        fs.closeSync(fd)
        const valid =
          (format === 'pptx' && head.readUInt32LE(0) === 0x04034b50) ||
          (format === 'pdf' && head.toString().startsWith('%PDF-'))
        if (kind === 'video') {
          editor(s, id)
          requireOk(format === 'mp4' && head.slice(4).toString() === 'ftyp', 'Use an H.264 MP4 file.')
          try {
            await promisify(execFile)(
              process.execPath,
              ['--max-old-space-size=384', fileURLToPath(new URL('./video.js', import.meta.url)), f.path],
              { timeout: 15000, windowsHide: true, env: { SystemRoot: process.env.SystemRoot || '' } },
            )
          } catch {
            requireOk(false, 'Cannot verify this video. Export as H.264 MP4.')
          }
          const fresh = user(s.token)
          check(fresh)
          editor(fresh, id)
          const old = one('SELECT * FROM clips WHERE owner=?', id)
          check(!old || !playing(old.id), 'Video in use.')
          fs.renameSync(f.path, path.join(root, key))
          run('REPLACE INTO clips VALUES(?,?,?,?,?)', key, id, name, f.size, Date.now())
          if (old) discard(res, [old.id])
          if (old) fs.rmSync(path.join(root, old.id), { force: true })
        } else if (kind === 'deck') {
          editor(s, id)
          requireOk(valid, 'Choose a valid PowerPoint (.pptx) or PDF.')
          requireOk(
            !one("SELECT 1 FROM files WHERE owner=? AND status='Processing'", id),
            'Wait for the current file to finish.',
          )
          const dir = path.join(root, key)
          fs.mkdirSync(dir)
          fs.renameSync(f.path, path.join(dir, 'source.' + format))
          run(
            "INSERT INTO files(id,owner,name,format,size,time,status) VALUES(?,?,?,?,?,?,'Processing')",
            key,
            id,
            name,
            format,
            f.size,
            Date.now(),
          )
          if (cloud) processAfterSave(res, key, notify)
          else queue(notify)
        } else {
          check(s.role === 'admin')
          let out = path.join(root, key)
          if (kind === 'photo') {
            // Read the capped 8 MB upload first. Sharp can cache a path and hold a
            // Windows file handle beyond the response, blocking temporary cleanup.
            const image = sharp(await fs.promises.readFile(f.path), { limitInputPixels: 24000000 })
            requireOk(
              ['png', 'jpeg', 'webp'].includes((await image.metadata()).format),
              'Please select a PNG, JPEG or WebP.',
            )
            await image.rotate().resize({ width: 1400, withoutEnlargement: true }).webp().toFile(out)
          } else {
            requireOk(valid, 'Resources must be PDF or PPTX files.')
            fs.renameSync(f.path, out)
          }
          run('INSERT INTO assets VALUES(?,?,?,?)', key, name, kind, f.size)
        }
        if (cloud) await storeFile(kind === 'deck' ? key + '/source.' + format : key, res)
        log(s.id, 'Uploaded ' + kind, id)
        res.locals.notify = true
        res.json({ key })
      } catch (e) {
        next(e)
      } finally {
        if (f?.path)
          await fs.promises.rm(f.path, { force: true }).catch((error) => {
            console.warn('Upload cleanup failed', error.code)
          })
      }
    })
  })
  app.get('/api/clip/:key', async (req, res) => {
    const c = one('SELECT * FROM clips WHERE id=?', req.params.key),
      s = req.s
    check(c)
    if (!(['tv', 'host'].includes(s.role) && get('live').video === c.id)) editor(s, c.owner, false)
    await hydrate(c.id)
    res.type('mp4').sendFile(path.join(root, c.id), { dotfiles: 'allow' })
  })
  app.get('/api/asset/:key', async (req, res) => {
    let a = one('SELECT * FROM assets WHERE id=?', req.params.key)
    check(a)
    await hydrate(a.id)
    let file = path.join(root, a.id)
    if (a.kind === 'photo') {
      check(
        req.s.role === 'admin' ||
          [...people(), ...topicList(), get('settings')].some((p) => !p.hidden && p.photo === a.id),
      )
      res.type('webp').sendFile(file, { dotfiles: 'allow' })
    } else res.download(file, a.name, { dotfiles: 'allow' })
  })
  app.get('/api/file/:id/:page', async (req, res) => {
    const { id, page } = req.params,
      f = deck(id),
      s = req.s
    check(f)
    if (/^\d+$/.test(page)) {
      if (!(['host', 'tv'].includes(s.role) && get('live').deck?.id === id)) editor(s, f.owner, false)
      check(+page >= 1 && +page <= f.pages)
      await hydrate(id + '/' + page + '.jpg')
      res.sendFile(path.join(root, id, page + '.jpg'), { dotfiles: 'allow' })
    } else {
      editor(s, f.owner, false)
      await hydrate(id + '/' + (page === 'pdf' && f.pages ? 'slides.pdf' : 'source.' + f.format))
      if (page === 'pdf' && f.pages)
        res.download(path.join(root, id, 'slides.pdf'), f.owner + '.pdf', { dotfiles: 'allow' })
      else res.download(path.join(root, id, 'source.' + f.format), f.name, { dotfiles: 'allow' })
    }
  })
  app.get('/api/backup', async (req, res) => {
    check(req.s.role === 'admin')
    if (cloud) await loadBackup()
    let zip = new ZipFile(),
      cfg = get('settings'),
      roster = participants(),
      topics = topicList()
    res.attachment('TMB-backup.zip')
    zip.outputStream.pipe(res)
    const snapshot = path.join(root, random() + '.sqlite')
    db.prepare('VACUUM INTO ?').run(snapshot)
    zip.addFile(snapshot, 'private/event.sqlite')
    zip.outputStream.on('close', () => fs.rmSync(snapshot, { force: true }))
    for (let c of all('SELECT * FROM clips')) {
      zip.addFile(path.join(root, c.id), 'private/' + c.id)
      zip.addFile(path.join(root, c.id), 'presentations/' + c.owner + '.mp4')
    }
    for (let a of all('SELECT id FROM assets')) zip.addFile(path.join(root, a.id), 'private/' + a.id)
    for (let f of all('SELECT * FROM files')) {
      for (let file of fs
        .readdirSync(path.join(root, f.id))
        .filter((file) => fs.statSync(path.join(root, f.id, file)).isFile()))
        zip.addFile(path.join(root, f.id, file), 'private/' + f.id + '/' + file)
      if (f.active) {
        zip.addFile(path.join(root, f.id, 'source.' + f.format), 'presentations/' + f.owner + '.' + f.format)
        zip.addFile(path.join(root, f.id, 'slides.pdf'), 'presentations/' + f.owner + '-slides.pdf')
      }
    }
    const text = (name, str) => zip.addBuffer(Buffer.from(str), name + '.txt')
    text(
      'Rules',
      cfg.rules.replaceAll('|', '\n') +
        '\n\nNever admit that your argument is nonsense.\n5–10 slides · 3–5 min · 2–3 min Q&A',
    )
    text(
      'Running order',
      roster
        .map((p) => p.id + ' ' + p.name + ' — ' + (topics.find((t) => t.id === p.topic)?.title || 'Pending'))
        .join('\n') +
        '\n\nCompleted: ' +
        get('live').done.join(', ') +
        '\nCurrent: ' +
        (get('live').current || 'TBD'),
    )
    text(
      'Offline instructions',
      'Open presentations in a local PDF viewer or PowerPoint. Advance manually. Use a stopwatch. Print the marking sheets and one paper ballot per eligible voter. No self-votes. Cross each voter off once. Enter confirmed marks and the People’s Choice result in Admin once online. The private folder contains the database, credentials hashes and uploads. Never share it.',
    )
    text(
      'Scoreboard',
      'Presenter | J1 /30 | J2 /30 | J3 /40 | Penalty | Total /100\n' +
        roster.map((p) => p.name + '    | ____ | ____ | ____ | ____ | ____').join('\n'),
    )
    for (const j of judges())
      text(
        j.id,
        j.category +
          ' — ' +
          j.name +
          '\n\n' +
          roster
            .map((p) => p.name + '\n' + j.criteria.map((k) => k + ' ____ /10').join('\n') + '\nTotal ____')
            .join('\n\n'),
      )
    zip.end()
    if (!cloud) set('backup', Date.now())
  })
  if (!cloud) queue(notify)
}
