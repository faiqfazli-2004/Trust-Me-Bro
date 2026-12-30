import { processAfterSave, discard, discardVersion } from './cloud-files.js'
import { synchronize, expire } from './cloud.js'
import express from 'express'
import helmet from 'helmet'
import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import path from 'node:path'
import {
  cloud,
  get,
  set,
  run,
  all,
  one,
  people,
  topicList,
  rows,
  random,
  user,
  verify,
  digest,
  check,
  tx,
  log,
} from './db.js'
import { notify, presence, realtime } from './realtime.js'
import { control, controlStatus, report, cast, confirmed, record, requireOk } from './competition.js'
import { security, stamp, manage } from './admin.js'
import { files, fileAction, queue } from './files.js'
const app = express(),
  server = createServer(app),
  secure = process.env.VERCEL === '1' || process.env.PUBLIC_ORIGIN?.startsWith('https:')
app.disable('x-powered-by')
if (cloud)
  app.use((req, res, next) => {
    const u = new URL(req.url, 'https://localhost')
    if (u.pathname === '/api/server' && u.searchParams.has('__path')) {
      const p = u.searchParams.get('__path')
      if (!/^[a-zA-Z0-9_\-./]+$/.test(p) || p.includes('..')) return res.sendStatus(400)
      req.url = '/api/' + p
    }
    next()
  })
if (cloud || process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(
  helmet({
    strictTransportSecurity: secure ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': null,
        'connect-src': ["'self'", 'ws:', 'wss:', 'https://*.blob.vercel-storage.com'],
        'img-src': ["'self'", 'blob:', 'data:'],
        'frame-ancestors': ["'none'"],
      },
    },
  }),
)
const sessionToken = (req) => digest(req.headers.cookie?.match(/(?:^|; *)bro=([\w-]+)/)?.[1] || '')
const origin = (req) =>
  !req.headers.origin ||
  req.headers.origin === (process.env.PUBLIC_ORIGIN || (secure ? 'https://' : 'http://') + req.headers.host)
app.use((req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow, noarchive')
  next()
})
app.use('/api', express.json({ limit: '128kb' }))
app.use((req, res, next) => {
  if (!cloud) return next()
  if (!req.path.startsWith('/api/')) return process.env.VERCEL === '1' ? res.sendStatus(404) : next()
  if (req.method !== 'GET' && (!origin(req) || req.headers['x-bro'] !== '1'))
    return res.status(403).json({ error: 'Invalid origin.' })
  synchronize(req, res, next)
})
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  if (req.method !== 'GET') check(origin(req) && req.headers['x-bro'] === '1', 'Invalid origin.')
  req.s = user(sessionToken(req))
  if (req.method === 'POST') {
    // The cloud response is sent only after its conditional write succeeds.
    res.once('finish', () => {
      if (res.statusCode < 300 && res.locals.notify) notify()
    })
  }
  next()
})
const attempts = new Map()
function limit(key, max = 18) {
  let a = attempts.get(key) || { n: 0, until: Date.now() + 60000 }
  if (a.until < Date.now()) a = { n: 0, until: Date.now() + 60000 }
  attempts.set(key, a)
  check(++a.n <= max, 'Too many attempts. Try again in one minute.', 429)
}
setInterval(() => {
  for (let [k, v] of attempts) if (v.until < Date.now()) attempts.delete(k)
  if (!cloud) expire()
}, 60000).unref()
function cookie(req, res, id, remember = false, tv = false, nick = '', avatar = 1) {
  if (cloud) expire()
  const token = random(32),
    age = (tv ? 12 : remember ? 24 * 14 : 12) * 3600000
  run('DELETE FROM sessions WHERE token=?', sessionToken(req))
  run(
    'INSERT INTO sessions(token,account,expires,tv,nick,avatar) VALUES (?,?,?,?,?,?)',
    digest(token),
    id,
    Date.now() + age,
    +tv,
    nick,
    avatar,
  )
  res.cookie('bro', token, {
    httpOnly: true,
    secure: !!secure,
    sameSite: 'lax',
    ...(remember ? { maxAge: age } : {}),
  })
  res.locals.notify = true
}
app.post('/api/login', async (req, res) => {
  let { id, secret, remember, nick, avatar } = z
    .object({
      id: z.string().max(25),
      secret: z.string().min(1).max(150),
      remember: z.boolean().optional(),
      nick: z.string().trim().max(28).optional(),
      avatar: z.number().int().min(1).max(16).optional(),
    })
    .parse(req.body)
  id = id.toUpperCase().trim()
  // Copying a login card from a phone may add surrounding spaces.
  if (id !== 'OWNER' && id !== 'FAMILY') secret = secret.trim()
  limit(req.ip + ':login', 140)
  limit(req.ip + ':' + id, id === 'FAMILY' ? 110 : 12)
  const a = one('SELECT * FROM accounts WHERE id=?', id),
    l = get('live')
  const room = id === 'FAMILY' && l.join && l.join === secret && l.joinExpiry > Date.now()
  const valid =
    room || (await verify(secret, a?.secret || one("SELECT secret FROM accounts WHERE id='OWNER'").secret))
  check(
    valid &&
      a?.secret &&
      !a.disabled &&
      one('SELECT secret FROM accounts WHERE id=? AND disabled=0', id)?.secret === a.secret,
    'That ID or code didn’t match. Check with the organiser.',
    401,
  )
  run('UPDATE accounts SET last=? WHERE id=?', Date.now(), id)
  cookie(req, res, id, !room && remember, false, nick, avatar)
  log(id, 'Signed in')
  res.json({ ok: true })
})
app.post('/api/pair', (req, res) => {
  limit(req.ip + ':pair')
  let key = random(24),
    code
  do code = String(randomInt(100000, 1000000))
  while (get('pair-' + code))
  set('pair-' + code, { key, until: Date.now() + 180000 })
  res.json({ code, key })
})
app.post('/api/watch', (req, res) => {
  check(req.body && typeof req.body.code === 'string', 'Check the pairing code.', 400)
  const p = get('pair-' + req.body.code)
  check(p && p.key === req.body.key && p.until > Date.now(), 'Pairing code expired.')
  if (p.ready) {
    run('DELETE FROM kv WHERE key=?', 'pair-' + req.body.code)
    cookie(req, res, 'FAMILY', false, true)
  }
  res.json({ ready: !!p.ready })
})
function snapshot(s) {
  let cfg = get('settings'),
    now = Date.now(),
    { title, year, subtitle, intro, ticker, privateSite } = cfg
  const base = { now, cloud, cfg: { title, year, subtitle, intro, ticker, privateSite } }
  if (!s) return base
  let admin = s.role === 'admin',
    host = admin || s.role === 'host',
    l = get('live'),
    mine = s.voter || s.token,
    panel = s.role === 'judge'
  let list = people(),
    topics = topicList(),
    saved = get('config')
  if (!admin) {
    topics = topics.filter((t) => !t.hidden)
    list = list.map((p) => {
      if (p.hidden && p.role === 'judge')
        return {
          id: p.id,
          role: p.role,
          hidden: true,
          title: p.title,
          category: p.category,
          criteria: p.criteria,
          name: 'Classified',
        }
      if (p.topic && !topics.some((t) => t.id === p.topic)) p.topic = null
      if (!panel && p.role === 'participant' && p.id !== s.id) delete p.lock
      return p
    })
  }
  let files = admin
    ? all('SELECT * FROM files ORDER BY time DESC')
    : s.role === 'participant'
      ? all('SELECT * FROM files WHERE owner=? ORDER BY time DESC', s.id)
      : []
  const clips = admin
    ? all('SELECT * FROM clips')
    : s.role === 'participant'
      ? all('SELECT * FROM clips WHERE owner=?', s.id)
      : []
  const hasClip = host && !!one('SELECT 1 FROM clips WHERE owner=?', l.current)
  const voted = (round, id = mine) => !!one('SELECT 1 FROM votes WHERE round=? AND voter=?', round, id)
  if (!host && !s.tv) delete l.join
  if (l.scene !== 'Final Defence') {
    delete l.surprise
    delete l.tied
  }
  if (l.game?.open) delete l.game.answer
  if (l.resume?.game?.open) delete l.resume.game.answer
  if (l.scene === 'Wheel' && l.spinEnd > now && !host && !s.tv) {
    l.current = null
    l.deck = null
    l.history = l.history.slice(0, -1)
  }
  let status = presence()
  const data = {
    cloud,
    now,
    cfg: {
      ...cfg,
      startAt: stamp(cfg.start, cfg.zone),
      endAt: stamp(cfg.end, cfg.zone),
      deadlineAt: stamp(cfg.deadline, cfg.zone),
    },
    me: {
      id: s.id,
      role: s.role,
      eligible: !!s.voter,
      nick: s.nick,
      avatar: s.avatar,
      team: parseInt(s.token[0], 16) % 2,
    },
    list,
    topics,
    files,
    clips,
    hasClip,
    live: l,
    status,
    resources: all("SELECT * FROM assets WHERE kind='resource'"),
    posts: rows('SELECT * FROM posts ORDER BY id DESC')
      .filter(
        (p) =>
          admin ||
          ((!p.from || stamp(p.from, cfg.zone) <= now) && (!p.until || stamp(p.until, cfg.zone) > now)),
      )
      .sort((a, b) => +b.pinned - +a.pinned),
    results: get('published'),
    submitted: confirmed(l.current),
    voted: {
      choice: voted('choice' + l.choice),
      rating: voted('ratings' + l.current),
      game: voted('game' + l.game?.id, 'game-' + mine),
      tie: voted('tie' + l.tie, s.id),
    },
    ratings: one('SELECT COUNT(*) AS n FROM votes WHERE round=?', 'ratings' + l.current).n,
    ...(saved.showRatings && !panel ? { averages: report().ratings } : {}),
    ...(host ? { control: controlStatus(s), approved: get('approved')?.length || 0 } : {}),
    ...(panel
      ? {
          sheets: all('SELECT * FROM marks WHERE judge=?', s.id).map((m) => ({
            ...m,
            scores: JSON.parse(m.scores),
          })),
        }
      : {}),
  }
  if (admin)
    Object.assign(data, {
      config: saved,
      report: report(),
      accounts: all(
        'SELECT id,disabled,last,secret IS NOT NULL AS active FROM accounts WHERE person IS NOT NULL ORDER BY id',
      ),
      logs: all('SELECT * FROM audit ORDER BY id DESC LIMIT 100'),
      backup: get('backup'),
      passes: one('SELECT count(*) AS n FROM passes').n,
    })
  return data
}
app.get('/api/state', (req, res) => res.json(snapshot(req.s)))
app.use('/api', (req, res, next) => {
  check(req.s, 'Family or staff access required.', 401)
  next()
})
app.post('/api/:action', async (req, res) => {
  const a = req.params.action,
    s = req.s,
    b = req.body
  limit(s.token + ':action', 350)
  check(b && typeof b === 'object' && !Array.isArray(b), 'Check the request and try again.', 400)
  let result
  if (a === 'logout') {
    run('DELETE FROM sessions WHERE token=?', s.token)
    res.clearCookie('bro')
  } else if (a === 'security') result = await security(s, b)
  else
    result = tx(() => {
      // An old tab can submit a draft or retry a vote after the same person is drawn again.
      if (
        ['score', 'vote', 'redeem'].includes(a) ||
        (a === 'admin' && ['penalty', 'config', 'approve', 'publish', 'unpublish'].includes(b.cmd))
      ) {
        check(b.runId === get('live').runId, 'A new game started. Refresh this page before continuing.', 409)
      }
      if (a === 'admin' && cloud && b.cmd === 'removeAsset') {
        check(s.role === 'admin')
        if (one('select id from assets where id=?', b.id)) discard(res, [b.id])
      }
      if (a === 'admin') return manage(s, b)
      if (a === 'score') return record(s, b)
      if (a === 'vote') return cast(s, b)
      if (a === 'control') return control(s, b)
      if (a === 'file' && cloud) {
        if (b.cmd === 'remove') discardVersion(res, b.id)
        if (b.cmd === 'removeVideo') {
          const clip = one('select id from clips where owner=?', b.id)
          if (clip) discard(res, [clip.id])
        }
        if (b.cmd === 'retry') processAfterSave(res, b.id, notify)
      }
      if (a === 'file') return fileAction(s, b)
      if (a === 'redeem') {
        limit(s.token + ':redeem', 10)
        check(s.role === 'audience' && !s.voter)
        const hash = digest(z.string().max(128).parse(b.code))
        requireOk(
          run('UPDATE passes SET used=? WHERE hash=? AND used IS NULL', Date.now(), hash).changes,
          'Invalid or used pass.',
        )
        run('UPDATE sessions SET voter=? WHERE token=?', hash, s.token)
        return
      }
      if (a === 'pairTV') {
        check(['host', 'admin'].includes(s.role))
        limit(s.id + 'pair', 10)
        const p = get('pair-' + b.code)
        requireOk(p && p.until > Date.now(), 'Check the TV code.')
        set('pair-' + b.code, { ...p, ready: true })
        log(s.id, 'Paired display')
        return
      }
      requireOk(false, 'Not found.')
    })
  res.locals.notify = b.cmd !== 'ping'
  res.json(result || { ok: true })
  if (a === 'file' && !cloud) queue(notify)
  if (a === 'control' && b.cmd === 'spin') setTimeout(notify, 8040).unref()
})
files(app, notify)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }))
app.use(express.static('dist'))
app.get('/{*any}', (req, res) => res.sendFile(path.resolve('dist/index.html')))
app.use((e, req, res, next) => {
  if (res.headersSent) return next(e)
  const invalid = e instanceof z.ZodError || e.errcode || (e.status === 400 && e.type)
  if (!invalid && !e.status) console.error(e)
  res.status(invalid ? 400 : e.status || 500).json({
    error: invalid
      ? 'Check the fields and try again. Duplicate or linked records cannot be changed.'
      : e.status
        ? e.message
        : 'Something went wrong. Please retry.',
  })
})
realtime(server, sessionToken, origin)
const host = process.env.HOST || '127.0.0.1',
  port = Number(process.env.PORT || 3270)
export default server
if (process.env.VERCEL !== '1')
  server.listen(port, host, () => console.log('Trust Me, Bro! http://' + host + ':' + port))
