import fs from 'node:fs'
import Pptx from 'pptxgenjs'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
const port = '3272',
  origin = 'http://127.0.0.1:' + port,
  dir = '.tmp/smoke-' + Date.now()
fs.mkdirSync(dir, { recursive: true })
const ppt = new Pptx()
for (let i = 1; i <= 5; i++) ppt.addSlide().addText('Research ' + i, { x: 1, y: 2, w: 6, h: 1, fontSize: 40 })
await ppt.writeFile({ fileName: dir + '/sample.pptx' })
const env = {
  ...process.env,
  VERCEL: '0',
  TMB_CLOUD: '0',
  HOST: '127.0.0.1',
  PUBLIC_ORIGIN: '',
  PORT: port,
  DATA_DIR: dir,
  OWNER_PASSWORD: randomBytes(12).toString('hex'),
  FAMILY_CODE: randomBytes(12).toString('hex'),
}
let server = spawn(process.execPath, ['server/index.js'], {
  env,
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
await once(server.stdout, 'data')
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const errors = []
async function page(w = 375, h = 840) {
  let p = await browser.newPage({ viewport: { width: w, height: h } })
  p.on('pageerror', (e) => {
    console.error(p.url(), e)
    errors.push(e)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(p.url(), m.text().slice(0, 180))
  })
  p.setDefaultTimeout(6000)
  return p
}
const shot = (p, n) => p.screenshot({ path: '.tmp/' + n + '.png' })
const button = (p, name) => p.getByRole('button', { name, exact: true })
const click = (p, name) => button(p, name).click()
const login = async (id, secret) => {
  let p = await page()
  await p.goto(origin + '/login')
  await p.getByLabel('Researcher / Staff ID').fill(id)
  await p.locator('input[type=password]').fill(secret)
  await click(p, 'Enter Laboratory')
  await p.waitForSelector('.status')
  return p
}
try {
  const guest = await page(320, 568)
  await guest.goto(origin)
  const credit = guest.locator('#developer')
  await credit.focus()
  await guest.keyboard.press('Enter')
  const award = guest.getByRole('dialog', { name: 'Uncle Roy’s secret award' })
  await award.getByText('Greatest Uncle of All Time').waitFor()
  assert.equal(await award.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await click(guest, 'Demand a recount')
  await award.getByText(/Still Uncle Roy/).waitFor()
  await guest.keyboard.press('Escape')
  await guest.waitForFunction(() => document.activeElement.id === 'developer')
  await guest.locator('footer .developerCredit').click()
  await award.getByText(/Nominated by Muhammad Faiq/).waitFor()
  await click(guest, 'Close')
  await guest.close()
  console.log('Public developer credit, recount and keyboard focus checked')
  const shared = await login('FAMILY', env.FAMILY_CODE)
  await shared.waitForURL(origin + '/')
  await shared.locator('.status button').click()
  await shared.getByText('Enter code', { exact: true }).waitFor()
  await shared.close()
  let a = await login('OWNER', env.OWNER_PASSWORD)
  const post = async (path, body) => {
    let r = await a.request.post(origin + '/api/' + path, { headers: { 'x-bro': '1' }, data: body })
    assert.equal(r.status(), 200)
    return r.json()
  }
  await a.goto(origin + '/admin/accounts')
  await button(a, 'Generate all missing logins').waitFor()
  // Losing the follow-up read must not hide the one-time passwords.
  let interrupted = false
  const blockRead = (route) => {
    interrupted = true
    return route.abort('internetdisconnected')
  }
  await a.route('**/api/state', blockRead)
  // Hashing all 14 passwords can outlast the usual UI timeout during deck conversion.
  const batch = a.waitForResponse((res) => res.url() === origin + '/api/security', { timeout: 30000 })
  await click(a, 'Generate all missing logins')
  assert.ok(await button(a, 'Generate all missing logins').isDisabled())
  const creds = (await (await batch).json()).credentials
  await a.getByText('One-time credentials', { exact: true }).waitFor({ timeout: 20000 })
  assert.equal(await button(a, 'Copy for WhatsApp').count(), 14)
  assert.ok(interrupted)
  await a.unroute('**/api/state', blockRead)
  await a.evaluate(() => dispatchEvent(new Event('online')))
  await click(a, 'Dismiss')
  await a.waitForFunction(() =>
    [...document.querySelectorAll('button')].some(
      (b) => b.textContent.includes('Generate all missing logins') && b.disabled,
    ),
  )
  console.log('Family sign-in, sign-out and 14 one-time cards checked')
  const signin = (id) => login(id, creds.find((c) => c.id === id).secret)
  let f = await page()
  await f.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Device storage unavailable')
      },
    })
  })
  await f.goto(origin + '/judges')
  await f.getByLabel('Family invitation code').fill(env.FAMILY_CODE)
  await click(f, 'Unlock event')
  await f.getByText('IVY', { exact: true }).waitFor()
  console.log('Judges directory opened')
  for (const route of [
    '/',
    '/participants',
    '/topics',
    '/rules',
    '/resources',
    '/find',
    '/schedule',
    '/results',
    '/scoring',
    '/announcements',
    '/venue',
    '/faq',
  ]) {
    await f.goto(origin + route)
    await f.waitForSelector('main')
    await f.evaluate(() => document.fonts.ready)
    for (let width of [320, 375, 390, 430, 768, 1024, 1440]) {
      await f.setViewportSize({ width, height: 850 })
      assert.ok(
        await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        route + ' overflows at ' + width,
      )
    }
  }
  await f.setViewportSize({ width: 375, height: 840 })
  await a.goto(origin + '/admin/announcements')
  await click(a, 'Add post')
  await a.getByLabel('Title', { exact: true }).fill('Research rehearsal')
  await a.getByLabel('Message', { exact: true }).fill('Please bring your slides.')
  await click(a, 'Save changes')
  await a.getByText('Research rehearsal', { exact: true }).waitFor()
  await f.goto(origin + '/announcements')
  await f.getByText('Research rehearsal', { exact: true }).waitFor()
  console.log('Responsive layouts and admin notice checked')
  await f.goto(origin + '/live')
  let r = await login(' tmb-001 ', ' ' + creds.find((c) => c.id === 'TMB-001').secret + ' ')
  await r.route('**/api/upload/deck/*', (route) => route.fulfill({ status: 409, json: { retry: true } }), {
    times: 1,
  })
  await r.locator('input[accept=".pdf,.pptx"]').setInputFiles(dir + '/sample.pptx')
  await button(r, 'Preview').waitFor({ timeout: 75000 })
  await click(r, 'Preview')
  await r.locator('dialog img').waitFor()
  await r.keyboard.press('Escape')
  r.once('dialog', (d) => d.accept())
  await click(r, 'Confirm slides')
  await r.getByText('Ready for presentation', { exact: true }).first().waitFor()
  console.log('Slides uploaded and confirmed via phone')
  await r
    .getByText(/Optional MP4/)
    .first()
    .click()
  await r.locator('input[accept="video/mp4"]').setInputFiles('tests/video.mp4')
  await r.waitForSelector('video')
  console.log('MP4 validated and previewed')
  let j = await signin('JDG-001')
  let tv = await page(1920, 1080)
  const audio = []
  tv.on('response', (r) => {
    if (r.url().includes('/audio/')) audio.push(r.status())
  })
  await tv.goto(origin + '/tv')
  await tv
    .locator('.pairCode')
    .filter({ hasText: /^\d{6}$/ })
    .waitFor()
  let code = await tv.locator('.pairCode').innerText()
  assert.equal(audio.length, 0)
  await click(tv, 'Enable sound')
  await button(tv, 'Mute sound').waitFor()
  assert.deepEqual(audio, Array(9).fill(200))
  await click(tv, 'Sound settings')
  await tv.getByRole('slider', { name: 'Music' }).fill('23')
  await tv.getByRole('slider', { name: 'Effects' }).fill('65')
  await click(tv, 'Test effect')
  await tv.keyboard.press('Escape')
  await tv.locator('#tv-mix').waitFor({ state: 'detached' })
  await post('pairTV', { code })
  await tv.waitForSelector('.qr')
  await button(tv, 'Mute sound').waitFor()
  await tv.keyboard.press('m')
  await button(tv, 'Unmute').waitFor()
  await tv.keyboard.press('m')
  await button(tv, 'Mute sound').waitFor()
  assert.equal(audio.length, 9)
  assert.equal(await j.locator('.tvSound').count(), 0)
  await post('control', { cmd: 'claim' })
  await post('control', { cmd: 'override', id: 'TMB-001', version: 0 })
  await post('control', { cmd: 'release' })
  let h = await signin('HOST-001')
  await click(h, 'Take control')
  await click(h, 'Start MP4')
  await tv.locator('video.screen').waitFor()
  await tv.waitForFunction(() => document.querySelector('video.screen')?.readyState >= 2)
  await click(h, 'Reveal presenter')
  await click(h, 'Start presentation')
  await tv.waitForSelector('.screen')
  await h.getByText(/Preloaded/).waitFor()
  await h.locator('footer .developerCredit').click()
  await h.getByRole('dialog', { name: 'Uncle Roy’s secret award' }).waitFor()
  await h.keyboard.press('ArrowRight')
  await h.keyboard.press('Escape')
  await tv.getByAltText('Slide 1').waitFor()
  await h.waitForTimeout(300)
  await click(h, 'Next')
  await tv.getByAltText('Slide 2').waitFor()
  await tv.reload()
  await tv.getByAltText('Slide 2').waitFor()
  await button(tv, 'Enable sound').waitFor()
  await click(tv, 'Sound settings')
  assert.equal(await tv.getByRole('slider', { name: 'Music' }).inputValue(), '23')
  assert.equal(await tv.getByRole('slider', { name: 'Effects' }).inputValue(), '65')
  await click(tv, 'Close sound settings')
  console.log('TV sound activation, pairing, mute and volume persistence checked')
  await h.getByText(/Preloaded/).waitFor()
  await tv.waitForTimeout(500)
  let idleRequests = 0
  function countRefresh(req) {
    if (req.url() === origin + '/api/state') idleRequests++
  }
  tv.on('request', countRefresh)
  await tv.waitForTimeout(1700)
  tv.off('request', countRefresh)
  console.log('Idle TV state requests in 1.7 seconds:', idleRequests)
  assert.ok(idleRequests <= 2, 'TV preload must settle without a continuous refresh loop')
  await shot(tv, 'slides')
  await shot(h, 'remote')
  console.log('Remote advanced separate TV and survived refresh')
  await tv.context().setOffline(true)
  await tv.waitForSelector('.offline', { timeout: 21000 })
  await tv.keyboard.press('ArrowRight')
  await tv.getByAltText('Slide 3').waitFor()
  await tv.waitForTimeout(300)
  assert.ok((await tv.locator('.screen').evaluate((el) => el.naturalWidth)) > 0)
  await tv.context().setOffline(false)
  await tv.getByAltText('Slide 2').waitFor()
  console.log('Preloaded slides work offline and reconnect')
  h.once('dialog', (d) => d.accept())
  await click(h, 'Start Q&A')
  await click(h, 'Open judging')
  for (let i = 0; i < 3; i++) await j.locator('.scale').nth(i).getByText('9', { exact: true }).click()
  await j.getByText('Draft saved').waitFor()
  await shot(j, 'judge')
  assert.ok((await j.locator('.scale button').first().boundingBox()).height >= 40)
  j.once('dialog', (d) => d.accept())
  await click(j, 'Submit marks')
  await j.getByText('✓ Submitted', { exact: true }).waitFor()
  await tv.getByText('1 / 3 judges submitted').waitFor()
  await a.goto(origin + '/admin/results')
  const firstJudge = a.locator('details').filter({ hasText: 'IVY' }).first()
  await firstJudge.locator('summary').click()
  await firstJudge.getByText('27 / 30', { exact: true }).waitFor()
  a.once('dialog', (d) => d.accept())
  await click(a, 'Reopen sheet')
  await j.locator('.scale').first().waitFor()
  assert.equal(await j.locator('.scale [aria-pressed=true]').count(), 3)
  j.once('dialog', (d) => d.accept())
  await click(j, 'Submit marks')
  await tv.getByText('1 / 3 judges submitted').waitFor()
  console.log('Draft and judging status delivered')
  await f.locator('.reactionTray button').first().click()
  await tv.locator('.effects span').first().waitFor()
  await click(h, 'Open audience rating')
  await tv.waitForTimeout(450)
  await shot(tv, 'rate')
  for (const p of [h, j, f, r, tv]) assert.equal(await button(p, 'New game').count(), 0)
  await a.goto(origin + '/admin/live')
  await click(a, 'New game')
  const dialog = a.getByRole('dialog', { name: 'Start a new game?' })
  const start = button(a, 'Start new game')
  await dialog.waitFor()
  assert.ok(await start.isDisabled())
  await a.getByLabel('Type RESET to confirm').fill('no')
  assert.ok(await start.isDisabled())
  await click(a, 'Cancel')
  await dialog.waitFor({ state: 'detached' })
  await tv.getByText('1 / 3 judges submitted').waitFor()
  await click(a, 'New game')
  await a.getByLabel('Type RESET to confirm').fill('RESET')
  await click(h, 'Close ratings')
  await dialog.getByRole('alert').waitFor()
  assert.ok(await start.isDisabled())
  await a.keyboard.press('Escape')
  await a.goto(origin + '/admin')
  await click(a, 'New game')
  await dialog.waitFor()
  await a.getByLabel('Type RESET to confirm').fill('RESET')
  for (const width of [320, 390, 1280]) {
    await a.setViewportSize({ width, height: width === 320 ? 568 : 840 })
    await a.evaluate(() => document.fonts.ready)
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth))
    await shot(a, 'new-game-' + width)
  }
  await j.evaluate(() =>
    localStorage.setItem(
      'draft-TMB-001-JDG-001',
      JSON.stringify({
        changed: Date.now(),
        scores: [10, 10, 10],
        comment: 'Previous game',
      }),
    ),
  )
  await start.click()
  await dialog.waitFor({ state: 'detached' })
  await a.getByText('Welcome · 0/10 presented').waitFor()
  await h.getByText('Welcome · 0/10 complete').waitFor()
  await j.getByText('Waiting for a researcher…').waitFor()
  await tv.locator('main[data-scene="Welcome"]').waitFor()
  await tv.locator('.qr').waitFor()
  await f.getByText(/Send a reaction · 0 taps/).waitFor()
  await shot(a, 'after-new-game')
  const after = await (await a.request.get(origin + '/api/state')).json()
  assert.equal(after.clips.length, 1)
  assert.equal(after.files.filter((f) => f.active).length, 1)
  assert.equal(after.posts[0].title, 'Research rehearsal')
  assert.equal(after.status.hype, 0)
  await post('control', { cmd: 'claim' })
  await post('control', { cmd: 'override', id: 'TMB-001', version: after.live.version })
  await j.locator('.scale').first().waitFor()
  assert.equal(await button(j, 'Restore local draft').count(), 0)
  assert.equal(await j.locator('.scale [aria-pressed=true]').count(), 0)
  await j.locator('.scale').first().getByText('8', { exact: true }).click()
  await j.getByText('Draft saved').waitFor()
  await f.locator('.reactionTray button').first().click()
  await tv.locator('.effects span').first().waitFor()
  console.log(
    'Owner-only new game, cancellation, stale confirmation, retained uploads and fresh judging checked',
  )
  assert.equal(errors.length, 0)
  console.log('Reaction and rating view delivered', errors.length, 'uncaught errors')
} finally {
  await browser.close()
  server.kill()
}
