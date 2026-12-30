import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { store } from './fake-blob.js'

test('Cloud saves, dropped connections and concurrent game taps', { timeout: 30000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bro-cloud-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }))
  Object.assign(process.env, {
    VERCEL: '0',
    TMB_CLOUD: '1',
    HOST: '127.0.0.1',
    PORT: '0',
    PUBLIC_ORIGIN: '',
    TMB_STATE_KEY: 'fixture',
    OWNER_PASSWORD: randomUUID(),
    FAMILY_CODE: randomUUID(),
    VERCEL_OIDC_TOKEN: '',
    BLOB_READ_WRITE_TOKEN: '',
    BLOB_STORE_ID: '',
    DATA_DIR: dir,
  })
  execFileSync(
    process.execPath,
    ['--input-type=module', '-e', "import { db } from './server/db.js'; db.close()"],
    {
      env: { ...process.env, TMB_CLOUD: '0' },
      windowsHide: true,
    },
  )
  store.bytes = gzipSync(fs.readFileSync(path.join(dir, 'event.sqlite')))
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id === '@vercel/blob')
        return { url: new URL('./fake-blob.js', import.meta.url).href, shortCircuit: true }
      return next(id, context)
    },
  })
  const { default: server } = await import('../server/index.js')
  const database = await import('../server/db.js')
  const sockets = []
  t.after(async () => {
    hook.deregister()
    for (const socket of sockets) socket.terminate()
    await new Promise((resolve) => server.close(resolve))
    database.db.close()
    if (database.cloud) fs.rmSync(database.root, { recursive: true, force: true, maxRetries: 3 })
  })
  if (!server.listening) await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  function request(path, cookie = '', body, signal) {
    return fetch(origin + '/api/' + path, {
      signal,
      headers: { cookie, 'x-bro': '1', 'content-type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
    })
  }
  async function login(id, secret) {
    const response = await request('login', '', { id, secret })
    assert.equal(response.status, 200)
    return response.headers.get('set-cookie').split(';')[0]
  }
  const state = async (cookie) => (await (await request('state', cookie)).json()).live
  const credentials = { id: 'FAMILY', secret: process.env.FAMILY_CODE }
  store.rejects = 1
  const conflict = await request('login', '', credentials)
  assert.equal(conflict.status, 409)
  assert.equal((await conflict.json()).retry, true)
  assert.equal(conflict.headers.has('set-cookie'), false)
  const admin = await login('OWNER', process.env.OWNER_PASSWORD)
  assert.equal(database.one('SELECT COUNT(*) n FROM sessions').n, 1)
  const saved = Promise.withResolvers(),
    started = Promise.withResolvers()
  const controller = new AbortController()
  store.block = () => {
    started.resolve()
    return saved.promise
  }
  const dropped = request('login', '', credentials, controller.signal).catch((e) => e.name)
  await started.promise
  const reads = store.reads
  controller.abort()
  assert.equal(await dropped, 'AbortError')
  const next = request('control', admin, { cmd: 'claim' })
  await delay(80)
  const held = store.reads === reads
  store.block = null
  saved.resolve()
  assert.equal((await next).status, 200)
  assert.ok(held, 'next writer must wait for an interrupted save')
  const play = async (name) => {
    const response = await request('control', admin, {
      cmd: 'game',
      version: (await state(admin)).version,
      name,
      prompt: 'Tap!',
    })
    assert.equal(response.status, 200)
    const { game, runId } = await state(admin)
    return JSON.stringify({ game: true, round: game.id, runId })
  }
  const cookie = await login('FAMILY', process.env.FAMILY_CODE)
  const egg = await play('Emergency Egg')
  for (let i = 0; i < 10; i++)
    sockets.push(new WebSocket(origin.replace('http', 'ws') + '/api/server', { headers: { cookie } }))
  await Promise.all(sockets.map((ws) => once(ws, 'open')))
  store.rejects = 1
  const before = store.writes
  for (const socket of sockets) for (let i = 0; i < 11; i++) socket.send(egg)
  for (let i = 0; i < 40 && store.writes === before; i++) await delay(50)
  const result = (await state(admin)).game
  assert.equal(store.writes - before, 1)
  assert.equal(store.rejects, 0)
  assert.deepEqual(result.counts, [100, 0])
  assert.ok(result.prize && !result.open)
  const battle = await play('Tap Battle')
  sockets[0].send(battle)
  await delay(50)
  await play('Emergency Egg')
  sockets[0].send(egg)
  await delay(400)
  assert.deepEqual((await state(admin)).game.counts, [0, 0])

  await t.test('A file can finish after a storage conflict without a second upload', async () => {
    const { key, presignedUrl } = await (await request('stage/photo/profile', admin, {})).json()
    store.files.set(presignedUrl, fs.readFileSync('public/bro0.webp'))
    const finish = () => request('upload/photo/profile', admin, { key, name: 'avatar.webp' })
    store.rejects = 1
    const rejected = await finish()
    assert.equal(rejected.status, 409)
    assert.equal((await rejected.json()).retry, true)
    assert.deepEqual([...store.files.keys()], [presignedUrl])
    const saved = await finish()
    assert.equal(saved.status, 200)
    const { key: id } = await saved.json()
    assert.deepEqual([...store.files.keys()], ['rehearsal/files/' + id])
    assert.equal(database.one('SELECT COUNT(*) n FROM assets').n, 1)
    assert.equal((await request('asset/' + id, admin)).status, 200)
  })
})
