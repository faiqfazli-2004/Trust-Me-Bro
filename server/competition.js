import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { cloud, get, set, run, all, one, people, who, rows, log, check, random } from './db.js'
export const requireOk = (v, msg) => check(v, msg, 400)
export const participants = () => people().filter((p) => p.role === 'participant')
export const judges = () => people().filter((p) => p.role === 'judge')
const marks = () => all('SELECT * FROM marks').map((m) => ({ ...m, scores: JSON.parse(m.scores) }))
export const confirmed = (id) =>
  all('SELECT judge FROM marks WHERE person=? AND confirmed=1', id).map((m) => m.judge)
export function clearResults() {
  set('approved', null)
  set('published', null)
  let l = get('live')
  l.revealed = []
  if (l.scene === 'Awards') l.scene = 'Break'
  set('live', l)
}
export function record(user, b) {
  let admin = user.role === 'admin',
    l = get('live')
  let {
    person,
    judge,
    scores,
    comment,
    confirmed: final,
  } = z
    .object({
      person: z.string(),
      judge: z.string(),
      scores: z.array(z.number().int().min(0).max(10).nullable()),
      comment: z.string().max(1200).default(''),
      confirmed: z.boolean(),
    })
    .parse(b)
  const j = judges().find((p) => p.id === judge)
  requireOk(
    j && who(person)?.role === 'participant' && scores.length === j.criteria.length,
    'Check the presenter and score sheet.',
  )
  if (!admin) {
    check(user.id === judge && person === l.current && l.scene !== 'Wheel')
    check(
      !one('SELECT 1 FROM marks WHERE person=? AND judge=? AND confirmed=1', person, judge),
      'Marks already submitted. Ask the organiser to reopen.',
    )
    if (judge === 'JDG-003' && !l.qa) requireOk(scores.at(-1) === null, 'Q&A is still pending.')
    if (final) requireOk(l.qa && ['Judging', 'Ratings'].includes(l.scene), 'Wait for final judging.')
  }
  requireOk(!final || !scores.includes(null), 'Fill in all marks, including zeroes.')
  run(
    'REPLACE INTO marks VALUES(?,?,?,?,?,?)',
    person,
    judge,
    JSON.stringify(scores),
    comment,
    +final,
    Date.now(),
  )
  clearResults()
  log(user.id, final ? 'Confirmed marks' : 'Saved draft', person + ' / ' + judge)
}
export const penaltySchema = z.object({
  person: z.string(),
  points: z.number().int().min(0).max(999),
  dq: z.boolean(),
  reason: z.string().max(2000),
})
export const tally = (round) =>
  Object.fromEntries(
    all('SELECT choice,count(*) AS n FROM votes WHERE round=? GROUP BY choice', round).map((r) => [
      r.choice,
      r.n,
    ]),
  )
export function winners(stats) {
  let max = Math.max(...Object.values(stats))
  return Object.keys(stats).filter((k) => stats[k] === max)
}
export function report() {
  const roster = participants(),
    panel = judges(),
    sheets = marks(),
    penalties = rows('SELECT * FROM penalties'),
    config = get('config'),
    l = get('live')
  const board = roster
    .map((p) => {
      const points = panel.map(
        (j) =>
          sheets
            .find((m) => m.person === p.id && m.judge === j.id && m.confirmed)
            ?.scores.reduce((a, b) => a + b, 0) ?? null,
      )
      const pen = penalties.find((m) => m.person === p.id) || { points: 0, dq: false, reason: '' }
      const score =
        points.includes(null) || pen.dq ? null : Math.max(0, points.reduce((a, b) => a + b, 0) - pen.points)
      return { id: p.id, points, pen, score }
    })
    .sort(
      (a, b) =>
        (b.score ?? -1) - (a.score ?? -1) ||
        Number(b.id === config.tieWinner) - Number(a.id === config.tieWinner),
    )
  const eligible = board.filter((p) => p.score != null),
    tied = eligible.filter((p) => p.score === eligible[0].score).map((p) => p.id)
  const voters =
    one('SELECT count(*) AS n FROM passes WHERE used IS NOT NULL').n +
    one(
      "SELECT count(*) AS n FROM people JOIN accounts ON person=people.id WHERE role='participant' AND disabled=0 AND secret IS NOT NULL",
    ).n
  const ratings = roster
    .map((p) => {
      const counts = tally('ratings' + p.id),
        n = Object.values(counts).reduce((a, b) => a + b, 0)
      return {
        id: p.id,
        counts,
        n,
        participation: Math.min(100, Math.round((n / Math.max(1, voters - 1)) * 100)),
        avg: n ? Object.entries(counts).reduce((a, [k, v]) => a + Number(k) * v, 0) / n : 0,
      }
    })
    .sort((a, b) => b.avg - a.avg)
  const choice = tally('choice' + l.choice),
    awards = []
  const award = (name, ids) => {
    if (ids.length && !config.disabled.includes(name)) awards.push({ name, ids })
  }
  panel.forEach((j, i) =>
    award(
      ['Certified Genius', 'Family Clown', 'Future Politician'][i] || j.category,
      winners(Object.fromEntries(eligible.map((p) => [p.id, p.points[i]]))),
    ),
  )
  for (const a of config.awards) if (roster.some((p) => p.id === a.id)) award(a.name, [a.id])
  award(
    'Audience Favourite Performance',
    winners(
      Object.fromEntries(
        ratings.filter((r) => r.n >= get('settings').minimumVotes).map((r) => [r.id, r.avg]),
      ),
    ),
  )
  if (!l.voting) award('People’s Choice', config.manualChoice ? [config.manualChoice] : winners(choice))
  for (let i = 2; i >= 0; i--)
    if (eligible[i]) award(['Grand Champion', 'Second Place', 'Third Place'][i], [eligible[i].id])
  return {
    sheets,
    board,
    ratings,
    choice,
    tied,
    tieVotes: tally('tie' + l.tie),
    awards,
    complete:
      eligible.length > 0 &&
      board.every((p) => p.score !== null || p.pen.dq) &&
      !l.voting &&
      (tied.length < 2 || tied.includes(config.tieWinner)),
  }
}
export function publish(what) {
  if (what === 'unpublish') {
    set('published', null)
    return
  }
  let r = report(),
    c = get('config')
  requireOk(r.complete, 'Finish scoring, close voting and resolve any first-place tie.')
  if (what === 'approve') {
    set('approved', r.awards)
    let l = get('live')
    l.revealed = []
    if (l.scene === 'Awards') l.scene = 'Break'
    set('live', l)
  } else {
    requireOk(get('approved') && get('live').ended, 'Approve awards and end the event before publishing.')
    set('published', {
      board: r.board.map((p) => ({
        id: p.id,
        dq: p.pen.dq,
        score: p.score,
        ...(c.breakdown ? { points: p.points, deduction: p.pen.points } : {}),
      })),
      awards: r.awards,
    })
  }
}
export function cast(user, b) {
  let l = get('live'),
    id = user.voter,
    round,
    choice
  if (b.type === 'game') {
    check(
      ['participant', 'audience'].includes(user.role) &&
        l.scene === 'Game' &&
        l.game?.open &&
        b.round === l.game.id &&
        l.game.options.includes(b.value),
    )
    round = 'game' + l.game.id
    id = 'game-' + (id || user.token)
    choice = b.value
  } else if (b.type === 'tie') {
    check(
      user.role === 'judge' && l.scene === 'Final Defence' && b.round === l.tie && l.tied.includes(b.value),
    )
    round = 'tie' + l.tie
    id = user.id
    choice = b.value
  } else {
    check(id, 'Redeem your personal voting pass first.')
    check(id !== l.current || b.type !== 'rating', 'You cannot rate your own presentation.')
    if (b.type === 'rating') {
      check(
        l.scene === 'Ratings' && b.person === l.current && l.ratingUntil > Date.now(),
        'Ratings have closed.',
      )
      round = 'ratings' + l.current
      choice = String(z.number().int().min(1).max(5).parse(b.value))
    } else {
      check(
        b.type === 'choice' &&
          l.voting &&
          b.round === l.choice &&
          l.options.includes(b.value) &&
          b.value !== id,
        'Invalid vote or self-vote.',
      )
      round = 'choice' + l.choice
      choice = b.value
    }
  }
  requireOk(
    run('INSERT OR IGNORE INTO votes VALUES(?,?,?)', round, id, choice).changes === 1,
    'Already submitted.',
  )
}

export function controlStatus(s) {
  const lease = get('lease')
  return !lease || lease.until < Date.now() ? 'free' : s.token === lease.id ? 'mine' : 'busy'
}
export function control(user, b) {
  check(['host', 'admin'].includes(user.role))
  const admin = user.role === 'admin',
    mine = controlStatus(user) === 'mine'
  if (b.cmd === 'claim' || b.cmd === 'ping') {
    check(
      mine || (b.cmd === 'claim' && (admin || controlStatus(user) === 'free')),
      'Another device is in control.',
    )
    if (b.cmd === 'claim' || get('lease').until - Date.now() < 18000)
      set('lease', { id: user.token, until: Date.now() + (cloud ? 60000 : 30000) })
    return
  }
  check(mine, 'Take control first.')
  if (b.cmd === 'release') {
    set('lease', null)
    return
  }
  set('lease', { id: user.token, until: Date.now() + (cloud ? 60000 : 30000) })
  let l = get('live'),
    now = Date.now(),
    cfg = get('settings'),
    p = participants(),
    ids = p.map((q) => q.id)
  requireOk(l.version === b.version, 'Controls changed. Please try again.')
  const scene = (name) => {
    if (name !== 'Break' && name !== 'Game') l.resume = null
    l.scene = name
    l.video = null
    l.clock = null
    l.ratingUntil = 0
  }
  const clock = (seconds) => {
    l.clock = { seconds, start: now, elapsed: 0 }
  }
  const current = () => requireOk(l.current && ids.includes(l.current), 'Select a presenter first.')
  function pick(id) {
    requireOk(ids.includes(id) && !l.done.includes(id), 'Presenter not eligible.')
    l.current = id
    l.qa = false
    l.resume = null
    l.slide = 1
    l.skipped = l.skipped.filter((x) => x !== id)
    l.deck = one('SELECT id,pages FROM files WHERE owner=? AND active=1', id) || null
    l.history.push({ id, time: now, method: b.cmd })
  }
  requireOk(!l.voting || b.cmd === 'closeVote' || b.cmd === 'reactions', 'Close voting first.')
  if (l.scene === 'Wheel' && l.spinEnd > now)
    requireOk(['reactions', 'reveal'].includes(b.cmd), 'Wheel still spinning.')
  switch (b.cmd) {
    case 'lobby':
      scene('Lobby')
      l.started = true
      l.ended = false
      l.join = random(5).toUpperCase()
      l.joinExpiry = now + 3 * 3600000
      break
    case 'intro':
      scene('Opening')
      break
    case 'spin': {
      requireOk(!l.current, 'Finish or skip the current presenter first.')
      let options = ids.filter((id) => !l.done.includes(id) && !l.skipped.includes(id))
      requireOk(options.length, 'No eligible presenters. Restore a skipped presenter if needed.')
      l.wheel = options
      pick(options[randomInt(options.length)])
      l.spinEnd = now + 8000
      scene('Wheel')
      l.started = true
      break
    }
    case 'override':
      check(admin)
      pick(b.id)
      scene('Presenter')
      break
    case 'reveal':
      current()
      scene('Presenter')
      break
    case 'skip':
      current()
      l.skipped.push(l.current)
      l.current = null
      l.resume = null
      l.deck = null
      scene('Lobby')
      break
    case 'restore':
      l.skipped = l.skipped.filter((x) => x !== b.id)
      break
    case 'start':
      current()
      scene('Presentation')
      clock(300)
      if (b.video) {
        l.video = one('SELECT id FROM clips WHERE owner=?', l.current)?.id
        requireOk(l.video, 'No MP4 found.')
      }
      l.slide = 1
      l.slideTime = 0
      l.deck = one('SELECT id,pages FROM files WHERE owner=? AND active=1', l.current) || null
      break
    case 'slide':
      requireOk(l.scene === 'Presentation' && l.deck && now - (l.slideTime || 0) > 220, 'Slide unavailable.')
      l.slide = Math.min(l.deck.pages, Math.max(1, l.slide + z.literal([1, -1]).parse(b.delta)))
      l.slideTime = now
      break
    case 'pause': {
      let c = l.clock
      requireOk(c, 'No active clock.')
      if (c.start) {
        c.elapsed += now - c.start
        c.start = null
      } else c.start = now
      break
    }
    case 'qa':
      current()
      scene('Q&A')
      l.qa = true
      clock(180)
      break
    case 'judge':
      current()
      requireOk(l.qa, 'Start Q&A first.')
      scene('Judging')
      break
    case 'rate':
      current()
      requireOk(l.qa, 'Start Q&A first.')
      scene('Ratings')
      l.ratingUntil = now + cfg.ratingSeconds * 1000
      break
    case 'finish':
      current()
      requireOk(admin || confirmed(l.current).length === judges().length, 'Wait for all judges.')
      l.done.push(l.current)
      l.resume = null
      l.current = null
      l.deck = null
      scene('Lobby')
      break
    case 'break':
      if (!l.resume)
        l.resume = {
          scene: l.scene,
          clock: l.clock,
          video: l.video,
          ratingMs: Math.max(0, l.ratingUntil - now),
          ...(l.scene === 'Game' ? { game: l.game } : {}),
        }
      if (l.clock?.start) {
        l.clock.elapsed += now - l.clock.start
        l.clock.start = null
      }
      scene('Break')
      clock(300)
      break
    case 'resume': {
      const saved = l.resume
      scene(saved?.scene || 'Lobby')
      l.clock = saved?.clock || null
      l.video = saved?.video || null
      if (saved?.game) l.game = saved.game
      if (saved?.ratingMs) l.ratingUntil = now + saved.ratingMs
      l.resume = null
      break
    }
    case 'reactions':
      l.reactions = z.enum(['On', 'Reduced', 'Paused', 'Off']).parse(b.value)
      break
    case 'vote':
    case 'runoff': {
      requireOk(ids.length && ids.every((x) => l.done.includes(x)), 'Complete all presentations first.')
      let options = b.cmd === 'runoff' ? winners(tally('choice' + l.choice)) : ids
      requireOk(options.length > 1 && (b.cmd === 'runoff' || !l.choice), 'Voting already held or no tie.')
      l.choice++
      l.options = options
      l.voting = true
      scene('People’s Choice')
      clearResults()
      l.revealed = []
      break
    }
    case 'closeVote':
      l.voting = false
      scene('Break')
      break
    case 'tie': {
      const r = report()
      requireOk(
        r.tied.length > 1 && get('config').surprise,
        'Set a private surprise topic and check tied marks.',
      )
      scene('Final Defence')
      l.surprise = get('config').surprise
      l.tie = random()
      l.tied = r.tied
      clock(60)
      break
    }
    case 'minute':
      requireOk(l.scene === 'Final Defence', 'Begin a tiebreaker first.')
      clock(60)
      break
    case 'award': {
      requireOk(
        !l.revealed.length || now - l.revealed.at(-1).time >= 3000,
        'Let the suspense countdown finish.',
      )
      const a = get('approved')?.[l.revealed.length]
      requireOk(a, 'No further approved awards.')
      scene('Awards')
      const r = { ...a, time: now }
      if (a.name === 'Grand Champion') r.score = report().board[0].score
      l.revealed.push(r)
      break
    }
    case 'end':
      scene('Thank you')
      l.ended = true
      l.join = null
      break
    case 'game': {
      const name = z
        .enum(['Trust or Cap', 'Most Likely', 'Tap Battle', 'Emergency Egg', 'Guess the Researcher'])
        .parse(b.name)
      const options =
        name === 'Trust or Cap'
          ? ['Trust', 'Cap']
          : ['Most Likely', 'Guess the Researcher'].includes(name)
            ? ids
            : []
      scene('Game')
      l.game = {
        name,
        id: random(),
        prompt: z.string().trim().min(1).max(250).parse(b.prompt),
        options,
        open: true,
        counts: [0, 0],
        answer: name === 'Guess the Researcher' ? ids.find((x) => x === b.answer) : null,
      }
      if (name === 'Tap Battle') clock(15)
      break
    }
    case 'closeGame':
      requireOk(l.scene === 'Game', 'No game running.')
      l.game.open = false
      l.game.totals = tally('game' + l.game.id)
      break
    default:
      requireOk(false, 'Unknown control.')
  }
  l.version++
  l.changed = now
  set('live', l)
  log(user.id, b.cmd, l.current || b.id)
}
