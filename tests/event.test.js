import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import pptxgen from 'pptxgenjs'
import WebSocket from 'ws'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tmb-test-')),
  port = String(36000 + Math.floor(Math.random() * 5000)),
  url = 'http://127.0.0.1:' + port
const key = () => randomBytes(15).toString('hex')
const env = {
  ...process.env,
  VERCEL: '0',
  TMB_CLOUD: '0',
  PORT: port,
  HOST: '127.0.0.1',
  DATA_DIR: dir,
  FAMILY_CODE: key(),
  OWNER_PASSWORD: key(),
  PUBLIC_ORIGIN: '',
}
function client() {
  let cookie = ''
  async function call(action, body, status = 200) {
    let res = await fetch(url + '/api/' + action, {
      headers: {
        cookie,
        'x-bro': '1',
        ...(body && !(body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
      },
      method: body ? 'POST' : 'GET',
      body: !body ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    const data = res.headers.get('content-type')?.includes('json')
      ? await res.json()
      : new Uint8Array(await res.arrayBuffer())
    assert.equal(
      res.status,
      status,
      action + ' ' + JSON.stringify(data instanceof Uint8Array ? 'binary' : data).slice(0, 300),
    )
    return data
  }
  return {
    call,
    state: () => call('state'),
    login: (id, secret) => call('login', { id, secret }),
    socket: () => new WebSocket(url.replace('http', 'ws') + '/events', { headers: { cookie } }),
  }
}
test('Private event rehearsal', { timeout: 300000 }, async (t) => {
  let server
  async function boot() {
    server = spawn(process.execPath, ['server/index.js'], {
      env,
      stdio: ['ignore', 'pipe', 'inherit'],
      windowsHide: true,
    })
    await once(server.stdout, 'data')
  }
  async function stop() {
    if (server.exitCode === null) {
      server.kill()
      await once(server, 'exit')
    }
  }
  t.after(async () => {
    await stop()
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  })
  await boot()
  let admin = client(),
    publicUser = client(),
    audience = client(),
    tv = client()
  assert.equal((await publicUser.state()).list, undefined)
  await publicUser.call('admin', { cmd: 'settings' }, 401)
  await admin.login('OWNER', env.OWNER_PASSWORD)
  const original = await admin.state()
  assert.equal(original.topics.length, 10)
  assert.equal(original.list.find((p) => p.id === 'TMB-010').name, 'ASTRO')
  assert.equal(original.list.find((p) => p.id === 'HOST-001').name, 'JET')
  assert.equal(original.list.find((p) => p.id === 'JDG-002').name, 'FINN')
  await admin.call('admin', { cmd: 'assign', id: 'TMB-001', topic: 2 }, 400)
  let cfg = { ...original.cfg, start: '2027-04-10T12:00' }
  await admin.call('admin', { cmd: 'settings', data: cfg })
  await audience.login('FAMILY', env.FAMILY_CODE)
  assert.equal((await audience.state()).cfg.startAt, Date.UTC(2027, 3, 10, 4))
  for (let cmd of ['person', 'assign', 'topic', 'settings', 'approve'])
    await audience.call('admin', { cmd }, 403)
  await audience.call('backup', null, 403)
  await audience.call('security', { cmd: 'batch' }, 403)
  await admin.call('admin', { cmd: 'settings', data: { ...cfg, locked: false } })
  await admin.call('admin', { cmd: 'assign', id: 'TMB-001', topic: 2 })
  let swapped = (await admin.state()).list.filter((p) => p.role === 'participant')
  assert.equal(swapped[1].topic, 1)
  assert.equal(new Set(swapped.map((p) => p.topic)).size, 10)
  await admin.call('admin', { cmd: 'assign', id: 'TMB-001', topic: 1 })
  await admin.call('admin', { cmd: 'settings', data: cfg })
  let creds = (await admin.call('security', { cmd: 'batch' })).credentials
  assert.deepEqual((await admin.call('security', { cmd: 'batch' })).credentials, [])
  await admin.call('security', { cmd: 'not-an-action', id: 'TMB-001' }, 400)
  assert.equal(creds.length, 14)
  assert.equal(new Set(creds.map((c) => c.secret)).size, 14)
  let clients = {}
  for (let c of creds) {
    let u = client()
    await u.login(c.id, c.secret)
    clients[c.id] = u
  }
  const entries = Object.keys(clients).filter((s) => s.startsWith('TMB')),
    panel = Object.keys(clients).filter((s) => s.startsWith('JDG')),
    host = clients['HOST-001'],
    researcher = clients[entries[0]]
  await host.call('admin', { cmd: 'assign' }, 403)
  await researcher.call('admin', { cmd: 'person' }, 403)
  await researcher.call('control', { cmd: 'claim' }, 403)
  await t.test('Uploads and per-owner isolation', async () => {
    const ppt = new pptxgen()
    for (let i = 0; i < 5; i++)
      ppt.addSlide().addText('Research slide ' + i, { x: 1, y: 2, w: 8, h: 1, fontSize: 30 })
    const source = await ppt.write({ outputType: 'nodebuffer' })
    function upload(u, id = entries[0], data = source, expect = 200) {
      const form = new FormData()
      form.append('file', new Blob([data]), 'research.pptx')
      return u.call('upload/deck/' + id, form, expect)
    }
    await upload(researcher, entries[0], 'invalid', 400)
    await upload(researcher, entries[1], source, 403)
    for (let id of entries) await upload(clients[id], id)
    for (let i = 0; i < 240; i++) {
      let files = (await admin.state()).files
      if (files.some((f) => f.status === 'Upload failed')) assert.fail('PowerPoint conversion failed')
      if (files.every((f) => f.active)) break
      await sleep(750)
    }
    let files = (await admin.state()).files
    assert.equal(files.filter((f) => f.active && f.pages === 5).length, 10)
    let f = (await researcher.state()).files[0],
      endpoint = 'file/' + f.id + '/'
    assert.equal((await researcher.call(endpoint + '1'))[0], 255)
    assert.equal((await researcher.call(endpoint + 'pdf'))[0], 37)
    await publicUser.call(endpoint + '1', null, 401)
    await audience.call(endpoint + '1', null, 403)
    await clients[entries[1]].call(endpoint + '1', null, 403)
    await host.call(endpoint + 'source', null, 403)
    await researcher.call('file', { cmd: 'confirm', id: f.id })
    await upload(researcher, entries[0], Buffer.from([80, 75, 3, 4, 0, 1, 2, 3]))
    await sleep(1600)
    assert.equal((await researcher.state()).files.find((f) => f.active).status, 'Ready for presentation')
    await admin.call('file', { cmd: 'lock', id: entries[0], value: 'Locked' })
    await upload(researcher, entries[0], source, 403)
  })
  let token = await tv.call('pair', {})
  await host.call('pairTV', { code: token.code })
  await tv.call('watch', token)
  assert.equal((await tv.state()).me.role, 'tv')
  await t.test('50 audience connections and aggregated reactions', async () => {
    let users = Array.from({ length: 50 }, client)
    for (let i = 0; i < 50; i += 5)
      await Promise.all(users.slice(i, i + 5).map((u) => u.login('FAMILY', env.FAMILY_CODE)))
    let connections = [tv, ...users].map((s) => s.socket())
    await Promise.all(connections.map((ws) => once(ws, 'open')))
    let count = 0,
      batches = 0
    connections[0].on('message', (m) => {
      let v = JSON.parse(m)
      if (v.bursts?.length) {
        batches++
        count += v.bursts.reduce((n, b) => n + b.n, 0)
      }
    })
    for (let ws of connections.slice(1)) for (let i = 0; i < 10; i++) ws.send(JSON.stringify({ tap: 0 }))
    await sleep(1450)
    connections.forEach((ws) => ws.close())
    assert.equal(count, 500)
    assert.ok(batches < 10)
  })
  async function cmd(cmd, extra = {}, status = 200) {
    return host.call('control', { cmd, version: (await host.state()).live.version, ...extra }, status)
  }
  await cmd('claim')
  await cmd('lobby')
  await host.call('control', { cmd: 'intro', version: -1 }, 400)
  await cmd('game', { name: 'Trust or Cap', prompt: 'Do cats file tax returns?' })
  const gameRound = (await audience.state()).live.game.id
  await audience.call('vote', { type: 'game', round: 'old-round', value: 'Cap' }, 403)
  await audience.call('vote', { type: 'game', round: gameRound, value: 'Cap' })
  assert.equal((await audience.state()).voted.game, true)
  await audience.call('vote', { type: 'game', round: gameRound, value: 'Cap' }, 400)
  await cmd('closeGame')
  assert.equal((await tv.state()).live.game.totals.Cap, 1)
  await cmd('game', { name: 'Guess the Researcher', prompt: 'Who am I?', answer: entries[0] })
  await cmd('break')
  assert.equal((await audience.state()).live.resume.game.answer, undefined)
  await cmd('resume')
  await cmd('closeGame')
  assert.equal((await tv.state()).live.game.answer, entries[0])
  await cmd('lobby')
  const pass = (await admin.call('admin', { cmd: 'passes', n: 1 })).codes[0]
  await audience.call('redeem', { code: pass })
  let seen = new Set()
  for (let round = 0; round < 10; round++) {
    await cmd('spin')
    await cmd('spin', {}, 400)
    await cmd('reveal')
    const l = (await tv.state()).live
    assert.ok(!seen.has(l.current))
    seen.add(l.current)
    assert.equal((await clients[panel[0]].state()).live.current, l.current)
    await cmd('start')
    await cmd('slide', { delta: 1 })
    assert.equal((await tv.state()).live.slide, 2)
    assert.equal((await tv.call('file/' + l.deck.id + '/2'))[0], 255)
    assert.equal((await host.state()).live.clock.start, (await tv.state()).live.clock.start)
    await cmd('pause')
    await cmd('pause')
    if (!round) {
      await cmd('break')
      await cmd('resume')
      assert.equal((await tv.state()).live.scene, 'Presentation')
      await cmd('pause')
    }
    await cmd('qa')
    await cmd('judge')
    for (let j of panel) {
      let u = clients[j],
        scores = j === panel[2] ? [10, 10, 10, 10] : [10, 10, round === 0 ? 10 : round - 1]
      let sheet = { person: l.current, judge: j, scores, confirmed: true }
      await u.call('score', { ...sheet, scores: scores.map(() => null) }, 400)
      await u.call('score', sheet)
      await u.call('score', sheet, 403)
      assert.ok((await u.state()).sheets.every((s) => s.judge === j))
    }
    const view = await tv.state()
    assert.equal(view.submitted.length, 3)
    assert.equal(view.report, undefined)
    await cmd('rate')
    if (!round) {
      const until = (await tv.state()).live.ratingUntil
      await cmd('break')
      await sleep(100)
      await cmd('resume')
      const resumed = (await tv.state()).live
      assert.equal(resumed.scene, 'Ratings')
      assert.ok(resumed.ratingUntil >= until + 90)
    }
    const vote = { type: 'rating', person: l.current, value: 5 }
    await clients[l.current].call('vote', vote, 403)
    await audience.call('vote', vote)
    await audience.call('vote', vote, 400)
    await cmd('finish')
  }
  await cmd('spin', {}, 400)
  await cmd('vote')
  let vote = { type: 'choice', round: 1, value: entries[0] }
  await researcher.call('vote', vote, 403)
  await audience.call('vote', vote)
  await audience.call('vote', vote, 400)
  await cmd('closeVote')
  assert.equal((await admin.state()).report.board[0].score, 100)
  const first = [...seen][0]
  await admin.call('admin', {
    cmd: 'penalty',
    data: { person: first, points: 3, reason: 'Under 3 minutes', dq: false },
  })
  assert.equal((await admin.state()).report.board[0].score, 97)
  assert.equal((await audience.state()).results, null)
  await cmd('award', {}, 400)
  await admin.call('admin', { cmd: 'approve' })
  assert.equal((await audience.state()).approved, undefined)
  await admin.call('admin', { cmd: 'publish' }, 400)
  await cmd('award')
  assert.equal((await tv.state()).live.revealed.length, 1)
  await cmd('end')
  await admin.call('admin', { cmd: 'publish' })
  assert.equal((await audience.state()).results.board[0].score, 97)
  await stop()
  await boot()
  assert.equal((await audience.state()).results.board[0].score, 97)
  assert.equal((await admin.state()).report.sheets.length, 30)
  assert.equal((await admin.call('backup'))[0], 80)
  await admin.call('admin', { cmd: 'unpublish' })
  assert.equal((await audience.state()).results, null)
  await t.test('Only the owner can restart a scored game, with confirmation', async () => {
    await admin.call('admin', {
      cmd: 'config',
      data: {
        ...original.config,
        awards: [{ name: 'Best dance', id: first }],
        manualChoice: first,
        tieWinner: first,
        surprise: 'A private question',
        disabled: ['Family Clown'],
        breakdown: true,
      },
    })
    await admin.call('admin', { cmd: 'approve' })
    await admin.call('admin', { cmd: 'publish' })
    const before = await admin.state()
    assert.ok(before.results.awards.some((a) => a.name === 'Best dance'))
    const reset = { cmd: 'newGame', version: before.live.version, confirm: 'RESET' }
    await publicUser.call('admin', reset, 401)
    for (const u of [host, researcher, audience, tv, clients[panel[0]]]) await u.call('admin', reset, 403)
    await admin.call('admin', { ...reset, confirm: '' }, 400)
    await admin.call('admin', { ...reset, version: reset.version - 1 }, 400)
    assert.deepEqual((await admin.state()).report, before.report)
    assert.deepEqual((await admin.state()).results, before.results)
    await admin.call('admin', reset)
    await admin.call('admin', reset, 400)
    await stop()
    await boot()
    const after = await admin.state()
    const { runId, version, changed, ...fresh } = after.live
    assert(runId && changed && version > reset.version)
    const { version: firstVersion, ...initial } = original.live
    assert.deepEqual(fresh, initial)
    for (const k of ['cfg', 'list', 'topics', 'accounts', 'posts', 'files', 'clips', 'resources', 'passes'])
      assert.deepEqual(after[k], before[k], k)
    assert.deepEqual(after.config, { ...before.config, awards: [], tieWinner: '', manualChoice: '' })
    assert.deepEqual(after.report, original.report)
    assert.equal(after.approved, 0)
    assert.equal(after.results, null)
    assert.equal(after.control, 'free')
    assert.equal(after.status.hype, 0)
    assert(after.logs.some((e) => e.action === 'newGame' && e.actor === 'OWNER'))
    assert.equal((await tv.state()).me.role, 'tv')
    assert.equal((await audience.state()).me.eligible, false)
    await audience.call('redeem', { code: pass, runId })
    for (const j of panel) assert.deepEqual((await clients[j].state()).sheets, [])
    await cmd('claim')
    await cmd('lobby')
    await cmd('spin')
    const spin = (await tv.state()).live
    assert.deepEqual(new Set(spin.wheel), new Set(entries))
    assert.equal(spin.history.length, 1)
    await cmd('reveal')
    await cmd('start')
    await cmd('qa')
    await cmd('rate')
    const sheet = { person: spin.current, judge: panel[0], scores: [8, 9, 10], confirmed: true }
    const rating = { type: 'rating', person: spin.current, value: 4 }
    await clients[panel[0]].call('score', sheet, 409)
    await audience.call('vote', rating, 409)
    await admin.call('admin', { cmd: 'config', data: before.config }, 409)
    await clients[panel[0]].call('score', { ...sheet, runId })
    await audience.call('vote', { ...rating, runId })
    assert.equal((await tv.state()).ratings, 1)
    assert.equal((await tv.state()).submitted.length, 1)
    await admin.call('admin', { ...reset, version: (await admin.state()).live.version })
    const again = await admin.state()
    assert.notEqual(again.live.runId, runId)
    assert.equal(again.live.scene, 'Welcome')
    assert.deepEqual(again.report, original.report)
    await cmd('spin', {}, 403)
  })
  await admin.call('admin', { cmd: 'revoke', id: 'FAMILY' })
  assert.equal((await audience.state()).me, undefined)
  assert.equal((await tv.state()).me, undefined)
})
