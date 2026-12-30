import { z } from 'zod'
import {
  get,
  set,
  run,
  all,
  one,
  people,
  topicList,
  who,
  provision,
  check,
  log,
  tx,
  random,
  password,
  digest,
  user,
} from './db.js'
import { requireOk, participants, penaltySchema, clearResults, publish } from './competition.js'
import { DateTime } from 'luxon'
import { settings, initialLive } from './seed.js'
import { randomInt } from 'node:crypto'
const str = z.string().trim().max(2000),
  name = str.min(1).max(150),
  num = z.number().int().min(0).max(9999),
  flag = z.boolean(),
  photo = z.string().regex(/^([\w-]{16,64})?$/)
const theme = z.enum(['yellow', 'mint', 'pink', 'lavender', 'orange', 'white'])
const person = z.object({
  name,
  title: str,
  bio: str.optional(),
  quote: str.optional(),
  status: str.optional(),
  order: num.optional(),
  photo: photo.optional(),
  hidden: flag.optional(),
  category: str.optional(),
  criteria: z.array(name).optional(),
  nickname: str.optional(),
  speaking: num.optional(),
})
const topic = z.object({
  title: name,
  mission: str.min(1),
  question: str.min(1),
  department: str,
  icon: num.max(16),
  color: theme,
  order: num,
  hidden: flag.optional(),
  photo: photo.optional(),
  description: str.optional(),
})
const post = z.object({
  title: name,
  body: str.min(1),
  pinned: flag,
  color: theme,
  from: str,
  until: str,
})
const options = z.object({
  surprise: str,
  awards: z.array(z.object({ name, id: name })).max(30),
  disabled: z.array(name),
  breakdown: flag,
  tieWinner: str,
  manualChoice: str,
  showRatings: flag,
})
const cfg = z.object({
  ...Object.fromEntries(Object.keys(settings).map((k) => [k, str])),
  title: name,
  year: name,
  locked: flag,
  privateSite: flag,
  limit: num.min(1).max(150),
  minimumVotes: num.min(1),
  ratingSeconds: num.min(5).max(300),
  rules: z.string().max(16000),
  window: num.min(2).max(30),
})
export const stamp = (date, zone) => (date ? DateTime.fromISO(date, { zone }).toMillis() : null)
function assign(id, to) {
  requireOk(who(id)?.role === 'participant', 'Choose a participant.')
  requireOk(!to || one('SELECT id FROM topics WHERE id=?', to), 'Select an existing topic.')
  run(
    "UPDATE people SET topic=?, data=json_set(data,'$.status',?) WHERE id=?",
    to,
    to ? 'Topic Assigned' : 'Awaiting Assignment',
    id,
  )
}
function draw(b) {
  requireOk(!get('settings').locked, 'Unlock assignments in Settings first.')
  if (b.cmd === 'undo') {
    let prev = get('undo')
    requireOk(prev, 'No draw to undo.')
    for (let { id, to } of prev) {
      requireOk(who(id)?.topic === to, 'Assignments have changed.')
      assign(id, null)
    }
    set('undo', null)
    return
  }
  if (b.cmd === 'draw') {
    let left = participants().filter((p) => !p.topic && (!b.id || b.id === p.id))
    let free = topicList().filter(
      (t) =>
        !t.hidden &&
        !participants().some((p) => p.topic === t.id) &&
        (!b.options?.length || b.options.includes(t.id)),
    )
    let preview = left
      .slice(0, free.length)
      .map((p) => ({ id: p.id, to: free.splice(randomInt(free.length), 1)[0].id }))
    requireOk(preview.length, 'There are no eligible matches.')
    set('preview', preview)
    return { preview }
  }
  if (b.cmd === 'confirmDraw') {
    const list = get('preview')
    requireOk(list && JSON.stringify(b.preview) === JSON.stringify(list), 'Draw changed.')
    for (let { id, to } of list) {
      requireOk(who(id)?.topic === null, 'Already assigned.')
      assign(id, to)
    }
    set('preview', null)
    set('undo', list)
    return
  }
  const to = b.topic === null ? null : num.min(1).parse(b.topic),
    other = participants().find((p) => to && p.topic === to)
  const old = who(b.id)?.topic
  if (other && other.id !== b.id) {
    assign(b.id, null)
    assign(other.id, old)
  }
  assign(b.id, to)
}
export async function security(s, b) {
  check(s.role === 'admin')
  check(['batch', 'reset', 'family'].includes(b.cmd), 'Unknown credential action.', 400)
  let ids =
    b.cmd === 'batch'
      ? all('SELECT id FROM accounts WHERE person IS NOT NULL AND secret IS NULL').map((a) => a.id)
      : b.cmd === 'family'
        ? ['FAMILY']
        : [name.parse(b.id)]
  const prepared = []
  for (let id of ids) {
    let secret = id === 'FAMILY' ? z.string().min(8).max(100).parse(b.value) : random(15)
    check(id === 'FAMILY' ? b.cmd === 'family' : !!who(id))
    prepared.push({ id, secret, value: await password(secret) })
  }
  return tx(() => {
    const result = []
    check(user(s.token)?.role === 'admin')
    for (const { id, secret, value } of prepared) {
      if (b.cmd === 'batch' && one('SELECT secret FROM accounts WHERE id=?', id)?.secret) continue
      requireOk(one('SELECT 1 FROM accounts WHERE id=?', id), 'Unknown account.')
      run('UPDATE accounts SET secret=?, disabled=0,last=NULL WHERE id=?', value, id)
      run('DELETE FROM sessions WHERE account=?', id)
      log(s.id, 'Reset credentials', id)
      if (id !== 'FAMILY') result.push({ id, secret })
    }
    return { credentials: result }
  })
}
export function manage(s, b) {
  check(s.role === 'admin')
  const id = b.id ?? null,
    data = b.data
  log(s.id, b.cmd, id)
  switch (b.cmd) {
    case 'newGame': {
      const live = get('live')
      requireOk(b.confirm === 'RESET', 'Type RESET to start a new game.')
      requireOk(b.version === live.version, 'The show changed. Check the current game and try again.')
      // manage runs in one transaction. Keep the roster, uploads, credentials and TV sessions.
      run('DELETE FROM marks')
      run('DELETE FROM penalties')
      run('DELETE FROM votes')
      run('DELETE FROM taps')
      run('UPDATE passes SET used=NULL WHERE used IS NOT NULL')
      run('UPDATE sessions SET voter=NULL WHERE voter IS NOT NULL')
      set('config', { ...get('config'), awards: [], manualChoice: '', tieWinner: '' })
      set('approved', null)
      set('published', null)
      set('lease', null)
      set('live', {
        ...initialLive(),
        runId: random(),
        version: live.version + 1,
        changed: Date.now(),
      })
      break
    }
    case 'settings': {
      let v = cfg.parse(data)
      requireOk(DateTime.now().setZone(v.zone).isValid, 'Invalid timezone.')
      for (let k of ['start', 'deadline', 'end']) requireOk(!v[k] || stamp(v[k], v.zone), 'Invalid date.')
      requireOk(!v.end || (v.start && stamp(v.start, v.zone) < stamp(v.end, v.zone)), 'Check event end time.')
      requireOk(
        [v.maps, v.waze].every((url) => !url || /^https:\/\//i.test(url)),
        'Use https links.',
      )
      let limits = v.combos.split(',').map(Number)
      requireOk(
        limits.length === 4 && limits.every((n, i) => Number.isInteger(n) && n > (limits[i - 1] || 0)),
        'Use four increasing thresholds.',
      )
      set('settings', v)
      break
    }
    case 'config':
      set('config', options.parse(data))
      clearResults()
      break
    case 'person': {
      let p = person.parse(data)
      if (id) {
        let row = who(id)
        requireOk(row, 'Unknown person.')
        const before = JSON.parse(row.data)
        if (row.role === 'judge')
          requireOk(
            p.category && p.criteria?.length === before.criteria.length,
            'Keep the original number of criteria.',
          )
        else {
          delete p.criteria
          delete p.category
        }
        run('UPDATE people SET data=? WHERE id=?', JSON.stringify({ ...before, ...p }), id)
      } else {
        const n = (get('lastID') || 10) + 1
        set('lastID', n)
        provision('participant', 'TMB-' + String(n).padStart(3, '0'), p)
      }
      break
    }
    case 'removePerson': {
      const l = get('live')
      requireOk(
        who(id)?.role === 'participant' &&
          !l.history.some((h) => h.id === id) &&
          !one('SELECT 1 FROM files WHERE owner=?', id),
        'Preserving event history. Remove files first or disable this account.',
      )
      run('DELETE FROM people WHERE id=?', id)
      break
    }
    case 'topic':
    case 'post': {
      let table = b.cmd === 'post' ? 'posts' : 'topics',
        value = JSON.stringify((table === 'posts' ? post : topic).parse(data))
      if (id) run('UPDATE ' + table + ' SET data=? WHERE id=?', value, id)
      else run('INSERT INTO ' + table + '(data) VALUES(?)', value)
      break
    }
    case 'removePost':
      run('DELETE FROM posts WHERE id=?', id)
      break
    case 'removeTopic':
      requireOk(!people().some((p) => p.topic === id), 'Unassign the topic first.')
      run('DELETE FROM topics WHERE id=?', id)
      break
    case 'draw':
    case 'undo':
    case 'confirmDraw':
    case 'assign':
      return draw(b)
    case 'penalty': {
      const v = penaltySchema.parse(data)
      requireOk(who(v.person)?.role === 'participant', 'Unknown presenter.')
      run('REPLACE INTO penalties VALUES(?,?)', v.person, JSON.stringify(v))
      clearResults()
      break
    }
    case 'approve':
    case 'publish':
    case 'unpublish':
      publish(b.cmd)
      break
    case 'passes': {
      const codes = Array.from({ length: num.min(1).max(100).parse(b.n) }, () => random(9))
      for (const code of codes) run('INSERT INTO passes(hash) VALUES(?)', digest(code))
      return { codes }
    }
    case 'disable':
    case 'enable':
    case 'revoke':
      check(id !== 'OWNER')
      if (b.cmd !== 'revoke') {
        check(who(id))
        run('UPDATE accounts SET disabled=? WHERE id=?', +(b.cmd === 'disable'), id)
      }
      run('DELETE FROM sessions WHERE account=?', id)
      break
    case 'removeAsset':
      run('DELETE FROM assets WHERE id=?', id)
      break
    default:
      requireOk(false, 'Unknown action.')
  }
}
