import { WebSocketServer } from 'ws'
import { BlobPreconditionFailedError } from '@vercel/blob'
import { locked } from './cloud.js'
import { cloud, user, get, set, run } from './db.js'
import { controlStatus } from './competition.js'
const sockets = new Map()
let activeRun
let counts = {},
  sum = {},
  history = [],
  hype = 0,
  last = 0,
  updated = false
// A cloud instance can learn about a reset through a later snapshot.
function syncRun(live) {
  if (activeRun === live.runId) return
  activeRun = live.runId
  counts = {}
  sum = {}
  history = []
  hype = last = 0
  for (const session of sockets.values()) delete session.loaded
}
export function presence() {
  syncRun(get('live'))
  const sessions = [...new Map([...sockets.values()].map((s) => [s.token, s])).values()]
  const watchers = sessions.filter((s) => ['participant', 'audience'].includes(s.role))
  return {
    audience: watchers.map((s) => ({ nick: s.nick, avatar: s.avatar })),
    tv: sessions.some((s) => s.tv),
    host: sessions.some((s) => controlStatus(s) === 'mine'),
    loaded: sessions.some((s) => s.tv && s.loaded && s.loaded === get('live').deck?.id),
    hype,
  }
}
function broadcast(data) {
  const body = JSON.stringify(data)
  for (const [ws, s] of sockets)
    if (s.expires > Date.now() && ws.readyState === 1 && ws.bufferedAmount < 64000) ws.send(body)
}
export function notify() {
  if (updated) return
  updated = true
  setTimeout(() => {
    updated = false
    for (const [ws, s] of sockets) if (!user(s.token)) ws.close(4001)
    broadcast({ refresh: true })
  }, 80)
}
function applyTaps(batch) {
  const live = get('live'),
    game = live.game
  if (live.runId !== batch.runId || live.scene !== 'Game' || game?.id !== batch.round || !game.open)
    return false
  if (game.name === 'Tap Battle' && live.clock?.start !== batch.start) return false
  game.counts = game.counts.map((n, i) => n + batch.counts[i])
  if (game.name === 'Emergency Egg' && game.counts[0] >= 100) {
    game.counts[0] = 100
    game.open = false
    game.prize = [
      'Everyone do a chicken dance!',
      'An omelette. Years of research for this.',
      'The egg requests an academic holiday.',
    ][Math.floor(Math.random() * 3)]
  }
  set('live', live)
  return true
}

// A cloud write saves the entire event. Keep at most one batch waiting behind a save.
let pending,
  flushing = false
async function flushTaps() {
  const batch = pending
  pending = null
  try {
    for (let retry = 0; ; retry++) {
      try {
        if (await locked(() => applyTaps(batch), true)) notify()
        return
      } catch (error) {
        // Only a rejected conditional write is safe to replay.
        if (!(error instanceof BlobPreconditionFailedError) || retry >= 3) throw error
      }
    }
  } catch (error) {
    console.error('Game taps could not be saved', error.name)
  } finally {
    if (pending) setTimeout(flushTaps, 250).unref()
    else flushing = false
  }
}
function tap(live, team) {
  const round = live.game.id,
    start = live.clock?.start
  if (!pending || pending.round !== round || pending.start !== start || pending.runId !== live.runId)
    pending = { round, start, runId: live.runId, counts: [0, 0] }
  pending.counts[team]++
  if (!cloud) {
    if (applyTaps(pending)) notify()
    pending = null
  } else if (!flushing) {
    flushing = true
    setTimeout(flushTaps, 250).unref()
  }
}
export function realtime(server, sessionToken, origin) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 })
  server.on('upgrade', async (req, socket, head) => {
    if (!origin(req) || !['/events', '/api/server'].includes(req.url.split('?')[0])) return socket.destroy()
    let s
    try {
      s = await locked(() => user(sessionToken(req)), cloud)
    } catch {}
    if (!s) return socket.destroy()
    wss.handleUpgrade(req, socket, head, (ws) => {
      sockets.set(ws, s)
      notify()
      let tokens = 16,
        then = Date.now()
      ws.on('close', () => {
        sockets.delete(ws)
        notify()
      })
      ws.on('message', (data) => {
        try {
          let now = Date.now()
          tokens = Math.min(16, tokens + (now - then) * 0.012)
          then = now
          if (tokens < 1 || s.expires < now) return
          tokens--
          const msg = JSON.parse(data),
            l = get('live')
          syncRun(l)
          if (msg.runId !== l.runId) return
          if (msg.loaded && s.tv) {
            if (msg.loaded !== l.deck?.id || s.loaded === msg.loaded) return
            s.loaded = msg.loaded
            notify()
            return
          }
          if (!['participant', 'audience'].includes(s.role)) return
          if (
            Number.isInteger(msg.tap) &&
            msg.tap >= 0 &&
            msg.tap < 13 &&
            !['Off', 'Paused'].includes(l.reactions)
          )
            counts[msg.tap] = (counts[msg.tap] || 0) + 1
          if (
            msg.game &&
            l.scene === 'Game' &&
            l.game?.open &&
            msg.round === l.game.id &&
            !l.game.options.length
          ) {
            const g = l.game
            if (g.name === 'Tap Battle' && (!l.clock.start || now - l.clock.start + l.clock.elapsed >= 15000))
              return
            tap(l, g.name === 'Tap Battle' ? parseInt(s.token[0], 16) % 2 : 0)
          }
        } catch {}
      })
    })
  })
  setInterval(() => {
    if (hype || Object.keys(counts).length) syncRun(get('live'))
    let now = Date.now(),
      n = Object.values(counts).reduce((a, b) => a + b, 0)
    if (!n && !hype) return
    let cfg = get('settings'),
      l = get('live')
    history.push({ now, counts })
    history = history.filter((e) => now - e.now < cfg.window * 1000)
    let totals = {}
    for (let e of history) for (let [k, v] of Object.entries(e.counts)) totals[k] = (totals[k] || 0) + v
    const prev = hype
    hype = Math.min(100, Math.max(0, hype - 2) + (n * 100) / Math.max(20, presence().audience.length * 5))
    const thresholds = cfg.combos.split(',').map(Number)
    const bursts = Object.entries(counts).map(([k, v]) => {
      sum[k] = (sum[k] || 0) + v
      let level = thresholds.filter((t) => totals[k] >= t).length
      if (level === 4) {
        if (now - last < 16000) level = 3
        else last = now
      }
      return { k: +k, n: v, total: totals[k], level }
    })
    if (!['Off', 'Paused'].includes(l.reactions))
      broadcast({ bursts, hype, peak: prev < 100 && hype === 100 })
    counts = {}
  }, 250).unref()
  setInterval(() => {
    if (!cloud && Object.keys(sum).length) syncRun(get('live'))
    if (!cloud && Object.keys(sum).length)
      run('INSERT INTO taps VALUES(?,?)', Date.now(), JSON.stringify(sum))
    sum = {}
    for (const [ws, s] of sockets) {
      if (!user(s.token)) ws.close(4001)
      else ws.ping()
    }
  }, 10000).unref()
}
