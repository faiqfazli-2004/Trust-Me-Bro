// Run the whole competition on an isolated loopback server with 15 Chrome profiles.
// Requires a built client, Chrome and the same PDF tools as the local app.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, request } from 'playwright-core'

const key = () => randomBytes(20).toString('hex')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bro-practice-'))
const port = String(randomInt(32000, 52000))
const origin = 'http://127.0.0.1:' + port
const env = {
  ...process.env,
  PORT: port,
  HOST: '127.0.0.1',
  DATA_DIR: root,
  PUBLIC_ORIGIN: '',
  VERCEL: '0',
  TMB_CLOUD: '0',
  TMB_STATE_KEY: '',
  BLOB_READ_WRITE_TOKEN: '',
  VERCEL_OIDC_TOKEN: '',
  OWNER_PASSWORD: key(),
  FAMILY_CODE: key(),
}
const started = Date.now()
const log = (...x) => console.log(Math.round((Date.now() - started) / 1000) + 's', ...x)
const out = path.resolve('.tmp', 'rehearsal-' + started)
fs.mkdirSync(out, { recursive: true })
const all = async (arr, fn) => Promise.all(arr.map(fn))
const metrics = { slides: [], judging: [], ratings: [], rounds: [], errors: [], http: {}, early: 0 }
const server = spawn(process.execPath, ['server/index.js'], {
  env,
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser,
  owner,
  stage = 'launch',
  host,
  tv,
  track = false
async function api(ctx, route, data) {
  const resp = data
    ? await ctx.post(origin + '/api/' + route, { headers: { 'x-bro': '1' }, data })
    : await ctx.get(origin + '/api/' + route)
  assert.equal(resp.status(), 200, 'Unexpected response to ' + route)
  return await resp.json()
}
const state = () => api(owner, 'state')
const btn = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => btn(p, name).click()
const show = async (name, scene) => {
  stage = name
  await click(host, name)
  await tv.locator('main[data-scene="' + scene + '"]').waitFor()
  await host
    .locator('h3')
    .filter({ hasText: scene + ' · ' })
    .first()
    .waitFor()
}
const capture = (p, name) => p.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 86 })
async function newPage(id) {
  const p = await browser.newPage({
    viewport: id === 'TV' ? { width: 1600, height: 900 } : { width: 390, height: 844 },
    reducedMotion: id === 'TV' ? 'no-preference' : 'reduce',
  })
  p.setDefaultTimeout(16000)
  p.on('dialog', (d) => {
    if (d.message().includes('before 3 minutes')) metrics.early++
    return d.accept()
  })
  p.on('pageerror', (e) => {
    metrics.errors.push([stage, id, e.message])
    log('UI ERROR', id, e.message)
  })
  p.on('response', (r) => {
    if (id !== 'TV' && r.url().startsWith(origin + '/audio/'))
      metrics.errors.push([stage, id, 'Non-TV audio'])
    if (!r.url().startsWith(origin + '/api/')) return
    const code = r.status()
    metrics.http[code] = (metrics.http[code] || 0) + 1
    if (code >= 400) {
      metrics.errors.push([stage, id, code, new URL(r.url()).pathname])
      log('HTTP ERROR', stage, id, code, new URL(r.url()).pathname)
    }
  })
  p.on('crash', () => metrics.errors.push([stage, id, 'crash']))
  p.on('websocket', (ws) =>
    ws.on('close', () => {
      if (track) metrics.errors.push([stage, id, 'socket closed'])
    }),
  )
  return p
}
const summarize = (a) => {
  const v = [...a].sort((x, y) => x - y)
  return {
    n: v.length,
    median: v[Math.ceil(v.length * 0.5) - 1],
    p95: v[Math.ceil(v.length * 0.95) - 1],
    max: v.at(-1),
  }
}
async function deck(p, name, title) {
  const html = ['My theory', 'Exhibit A', 'The evidence', 'My conclusion', 'Questions?']
    .map(
      (s, i) =>
        '<section><small>TRUST ME, BRO! &nbsp; / &nbsp; REHEARSAL ONLY &nbsp; / &nbsp; ' +
        name +
        '</small><h1>' +
        title +
        '</h1><p>' +
        (i + 1) +
        ' / 5 &nbsp; ' +
        s +
        '</p></section>',
    )
    .join('')
  await p.setContent(
    '<style>@page{size:960px 540px;margin:0}body{margin:0;font:700 30px Arial;color:#172044}section{box-sizing:border-box;padding:60px;width:960px;height:540px;background:#ffdc35;break-after:page}section:nth-child(even){background:#61efce}h1{font-size:60px}p{font-size:32px}</style>' +
      html,
  )
  return p.pdf({ printBackground: true, preferCSSPageSize: true })
}
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Server exited before listening')
    }),
  ])
  owner = await request.newContext()
  await api(owner, 'login', { id: 'OWNER', secret: env.OWNER_PASSWORD })
  const original = await state()
  assert.equal(original.cloud, false)
  assert.equal(original.live.scene, 'Welcome')
  const creds = (await api(owner, 'security', { cmd: 'batch' })).credentials
  assert.equal(creds.length, 14)
  const people = original.list.filter((p) => p.role === 'participant')
  const panel = original.list.filter((p) => p.role === 'judge')
  assert.equal(people.length, 10)
  assert.deepEqual(
    panel.map((j) => j.criteria.length),
    [3, 3, 4],
  )
  const players = [...people, ...panel, original.list.find((p) => p.role === 'host')]
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  })
  const generator = await browser.newPage()
  for (const user of people)
    user.pdf = await deck(generator, user.name, original.topics.find((t) => t.id === user.topic).title)
  await generator.close()
  stage = 'sign-in'
  log('Signing in 14 accounts together. Artifacts:', out)
  await all(players, async (u) => {
    const p = (u.page = await newPage(u.id))
    await p.goto(origin + '/login')
    await p.getByLabel('Researcher / Staff ID').fill(u.id)
    await p.locator('input[type=password]').fill(creds.find((c) => c.id === u.id).secret)
    await click(p, 'Enter Laboratory')
    await p.locator('.status').filter({ hasText: 'Connected' }).first().waitFor({ timeout: 40000 })
    const user = (await api(p.request, 'state')).me
    assert.equal(user.id, u.id)
    assert.equal(user.role, u.role)
  })
  host = players.at(-1).page
  stage = 'slides'
  log('All 14 connected. Sending 10 distinct five-slide PDF decks at once.')
  const uploadStart = Date.now()
  await all(people, async (u) => {
    const p = u.page
    await p.locator('input[accept=".pdf,.pptx"]').setInputFiles({
      name: 'Practice-' + u.id + '.pdf',
      mimeType: 'application/pdf',
      buffer: u.pdf,
    })
    await btn(p, 'Preview').waitFor({ timeout: 90000 })
    await click(p, 'Preview')
    await p.locator('dialog img').first().waitFor()
    await p.keyboard.press('Escape')
    await click(p, 'Confirm slides')
    await p.getByText('Ready for presentation', { exact: true }).first().waitFor()
    await p.goto(origin + '/live')
    await p.locator('.reactionTray').waitFor()
  })
  metrics.readyMs = Date.now() - uploadStart
  const files = (await state()).files
  assert.equal(
    files.filter((f) => f.active && f.pages === 5 && f.status === 'Ready for presentation').length,
    10,
  )
  stage = 'pair'
  log('Ten decks confirmed. Pairing TV with the host.')
  tv = await newPage('TV')
  // Observe the real decoded clips and playback without replacing Web Audio.
  await tv.addInitScript(() => {
    window.cues = []
    const names = new WeakMap()
    const bytes = Response.prototype.arrayBuffer
    const decode = AudioContext.prototype.decodeAudioData
    const start = AudioBufferSourceNode.prototype.start
    Response.prototype.arrayBuffer = async function () {
      const buffer = await bytes.call(this)
      names.set(buffer, this.url.split('/').pop().split('.')[0])
      return buffer
    }
    AudioContext.prototype.decodeAudioData = async function (data) {
      const buffer = await decode.call(this, data)
      names.set(buffer, names.get(data))
      return buffer
    }
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      window.cues.push({ name: names.get(this.buffer), scene: document.querySelector('main').dataset.scene })
    }
  })
  await tv.goto(origin + '/tv')
  const pin = tv.locator('.pairCode').filter({ hasText: /^\d{6}$/ })
  await pin.waitFor()
  await click(tv, 'Enable sound')
  await btn(tv, 'Mute sound').waitFor()
  await host.getByLabel('Pairing code').fill(await pin.innerText())
  await click(host, 'Pair TV')
  await tv.locator('.qr').waitFor()
  await host
    .getByText(/TV connected · 10 watching/)
    .first()
    .waitFor()
  await click(host, 'Take control')
  await show('Open lobby', 'Lobby')
  track = true
  await show('Introduce judges', 'Opening')
  await tv.getByText('Meet the council').waitFor()
  await delay(520)
  await capture(tv, 'intro')
  log('TV paired. Ten presenters present, three judges online and host in control.')
  const seen = new Set()
  for (let i = 0; i < 10; i++) {
    await show('Spin the wheel', 'Wheel')
    const wheel = (await state()).live
    const u = people.find((p) => p.id === wheel.current)
    assert(u && !seen.has(u.id))
    seen.add(u.id)
    assert.equal(wheel.deck.id, files.find((f) => f.owner === u.id).id)
    assert.equal(wheel.wheel.length, 10 - i)
    if (i === 0) {
      await tv.getByText('The wheel has spoken!').waitFor()
      await show('Reveal presenter', 'Presenter')
    } else await show('Skip animation', 'Presenter')
    await host
      .getByText(/Preloaded/)
      .first()
      .waitFor()
    await show('Start presentation', 'Presentation')
    await tv.locator('.slideLabel').filter({ hasText: u.name }).waitFor()
    assert.equal((await state()).live.clock.seconds, 300)
    const slideReady = (n) =>
      tv.waitForFunction((n) => {
        const el = document.querySelector('img.screen')
        return el?.alt === 'Slide ' + n && el.complete && el.naturalWidth > 0
      }, n)
    await slideReady(1)
    if (i === 0) {
      await click(host, 'Pause')
      await btn(host, 'Resume').waitFor()
      assert.equal((await state()).live.clock.start, null)
      await click(host, 'Resume')
      await btn(host, 'Pause').waitFor()
      await capture(tv, 'presentation')
      await all(people, (u) => u.page.locator('.reactionTray button').first().click())
      await tv.locator('.effects span').first().waitFor()
    }
    for (let n = 2; n <= 5; n++) {
      stage = 'Next slide ' + n
      await delay(260)
      const t = Date.now()
      await click(host, 'Next')
      await slideReady(n)
      metrics.slides.push(Date.now() - t)
    }
    await show('Start Q&A', 'Q&A')
    assert.equal((await state()).live.clock.seconds, 180)
    await show('Open judging', 'Judging')
    stage = 'judging ' + (i + 1)
    const marks = panel.map((j, k) => j.criteria.map((_, idx) => (idx === 0 ? i + 1 : 6 + k)))
    const points = marks.map((s) => s.reduce((a, b) => a + b, 0))
    await all(panel, async (j, k) => {
      const p = j.page
      await p.getByRole('heading', { name: u.name, exact: true }).first().waitFor()
      for (const [n, value] of marks[k].entries())
        await p.locator('.scale').nth(n).getByText(String(value), { exact: true }).click()
      await p.getByText('Draft saved', { exact: true }).waitFor()
    })
    const jt = Date.now()
    await all(panel, async (j) => {
      await click(j.page, 'Submit marks')
      await j.page.getByText('✓ Submitted', { exact: true }).waitFor()
    })
    await tv.getByText('3 / 3 judges submitted', { exact: true }).waitFor()
    await host.getByText('All marks received!').waitFor()
    metrics.judging.push(Date.now() - jt)
    const graded = await state()
    const scores = graded.report.board.find((q) => q.id === u.id)
    assert.deepEqual(scores.points, points)
    assert.equal(
      scores.score,
      points.reduce((a, b) => a + b),
    )
    if (i === 0) await capture(tv, 'judges')
    await show('Open audience rating', 'Ratings')
    await u.page.getByText('You cannot rate your own talk.', { exact: false }).first().waitFor()
    const voters = people.filter((q) => q !== u)
    await all(voters, (q, k) => click(q.page, 3 + (k % 3) + ' stars'))
    const rt = Date.now()
    await all(voters, async (q) => {
      await click(q.page, 'Send rating')
      await q.page.getByText('✓ Submitted. Thank you!', { exact: true }).waitFor()
    })
    await tv.locator('h3').filter({ hasText: '9 ratings' }).waitFor()
    metrics.ratings.push(Date.now() - rt)
    const rated = (await state()).report.ratings.find((q) => q.id === u.id)
    assert.equal(rated.n, 9)
    assert.equal(rated.avg, 4)
    await show('End presentation', 'Lobby')
    metrics.rounds.push({ name: u.name, slides: 5, judges: 3, ratings: rated.n })
    log(
      'Round',
      i + 1,
      u.name,
      '5 slides, 3 verified sheets, 9 ratings. Last joint submissions (ms)',
      metrics.judging.at(-1),
      metrics.ratings.at(-1),
    )
  }
  assert.equal(metrics.early, 10)
  assert(await btn(host, 'Spin the wheel').isDisabled())
  await show('Open People’s Choice', 'People’s Choice')
  await all(people, async (p, k) => {
    const options = p.page.locator('button.paper.row')
    await options.first().waitFor()
    assert.equal(await options.count(), 9)
    await options
      .filter({ hasText: people[k === 0 ? 1 : 0].name })
      .first()
      .click()
  })
  await all(people, async (p) => {
    await click(p.page, 'Confirm vote')
    await p.page.getByText('✓ Submitted. Thank you!', { exact: true }).waitFor()
  })
  await show('Close voting', 'Break')
  const results = await state()
  assert.equal(results.report.sheets.filter((s) => s.confirmed).length, 30)
  assert.equal(results.report.complete, true)
  assert.deepEqual(results.report.choice, { [people[0].id]: 9, [people[1].id]: 1 })
  assert.equal((await api(people[0].page.request, 'state')).results, null)
  log('All 10 votes counted. Approving awards in rehearsal.')
  await api(owner, 'admin', { cmd: 'approve' })
  const n = (await state()).approved
  assert(n >= 4)
  for (let j = 1; j <= n; j++) {
    stage = 'award ' + j
    await click(host, 'Reveal award ' + j + ' of ' + n)
    await tv
      .locator('h2')
      .filter({ hasText: results.report.awards[j - 1].name })
      .first()
      .waitFor()
    await tv.locator('main[data-scene="Awards"] .enter').waitFor()
    await tv.waitForFunction(
      (count) => window.cues.filter((c) => c.scene === 'Awards' && c.name === 'winner').length === count,
      j,
    )
  }
  await show('End event', 'Thank you')
  await tv.getByText('Grand Champion', { exact: true }).waitFor()
  await tv.getByText('Website developed by Faiq Fazli · Uncle Roy', { exact: true }).waitFor()
  const cues = await tv.evaluate(() => window.cues)
  const total = (name) => cues.filter((c) => c.name === name).length
  metrics.sound = Object.fromEntries([...new Set(cues.map((c) => c.name))].map((name) => [name, total(name)]))
  log('TV audio', metrics.sound)
  assert.equal(total('wheel'), 10)
  assert.equal(total('drumroll'), n)
  assert.equal(total('winner'), n + 10)
  assert.equal(total('question'), 10)
  assert.equal(total('deliberation'), 11)
  assert.equal(cues.filter((c) => c.scene === 'Presentation').length, 0)
  await api(owner, 'admin', { cmd: 'publish' })
  const final = await state()
  assert.equal(final.live.done.length, 10)
  assert.equal(final.live.revealed.length, n)
  assert.equal(final.status.audience.length, 10)
  assert.equal(final.status.tv, true)
  assert.equal(final.status.host, true)
  assert.equal(final.results.board.length, 10)
  await all(players, async (u) => {
    const s = await api(u.page.request, 'state')
    assert.equal(s.live.scene, 'Thank you')
    assert.deepEqual(
      s.results.board.map((r) => r.score),
      results.report.board.map((r) => r.score),
    )
    assert(!s.report)
    if (u.role === 'judge') assert(s.sheets.length === 10 && s.sheets.every((r) => r.judge === u.id))
    await u.page.locator('.status').filter({ hasText: 'Connected' }).first().waitFor()
  })
  stage = 'new game after publication'
  await api(owner, 'admin', { cmd: 'newGame', confirm: 'RESET', version: final.live.version })
  await tv.locator('main[data-scene="Welcome"]').waitFor()
  await btn(tv, 'Mute sound').waitFor()
  await host.getByText('Welcome · 0/10 complete').waitFor()
  await all(panel, async (j) => j.page.getByText('Waiting for a researcher…').waitFor())
  await all(people, async (p) => p.page.getByRole('heading', { name: 'Welcome', exact: true }).waitFor())
  const fresh = await state()
  assert.deepEqual(fresh.live.done, [])
  assert.deepEqual(fresh.live.history, [])
  assert.equal(fresh.results, null)
  assert.equal(fresh.approved, 0)
  assert.equal(fresh.report.sheets.length, 0)
  assert.deepEqual(fresh.files, final.files)
  assert.deepEqual(fresh.list, final.list)
  await click(host, 'Take control')
  await show('Open lobby', 'Lobby')
  await show('Spin the wheel', 'Wheel')
  const restarted = await state()
  assert.equal(restarted.live.wheel.length, 10)
  assert.equal(restarted.live.history.length, 1)
  await show('Skip animation', 'Presenter')
  await host
    .getByText(/Preloaded/)
    .first()
    .waitFor()
  await show('Start presentation', 'Presentation')
  await tv.getByAltText('Slide 1').waitFor()
  log('New game on all devices. All ten back on the wheel, first deck ready on slide 1.')
  track = false
  metrics.elapsedMs = Date.now() - started
  metrics.awards = n
  metrics.votes = Object.values(final.report.choice).reduce((a, b) => a + b)
  assert.deepEqual(metrics.errors, [])
  fs.writeFileSync(path.join(out, 'passed.json'), JSON.stringify(metrics, null, 2))
  log(
    'PASS',
    JSON.stringify({
      slides: summarize(metrics.slides),
      judging: summarize(metrics.judging),
      ratings: summarize(metrics.ratings),
      http: metrics.http,
      awards: n,
      errors: metrics.errors.length,
    }),
  )
} catch (err) {
  track = false
  log('Stopped at', stage, err.message.slice(0, 420))
  if (host && tv)
    log(
      'State at interruption:',
      (await state()).live.scene,
      'Host message:',
      await host.locator('.toast').allTextContents(),
    )
  throw err
} finally {
  track = false
  await browser?.close()
  await owner?.dispose()
  if (server.exitCode === null && server.signalCode === null) {
    const done = once(server, 'exit')
    server.kill()
    await done
  }
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 })
}
