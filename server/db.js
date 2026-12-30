import { DatabaseSync } from 'node:sqlite'
import { scryptSync, scrypt, randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import { names, topics, judges, hostName, settings, initialLive } from './seed.js'
import os from 'node:os'
export const cloud = process.env.VERCEL === '1' || process.env.TMB_CLOUD === '1'
export const root = cloud
  ? fs.mkdtempSync(path.join(os.tmpdir(), 'tmb-'))
  : path.resolve(process.env.DATA_DIR || '.private')
fs.mkdirSync(root, { recursive: true, mode: 0o700 })
export const dbFile = path.join(root, 'event.sqlite')
export let db = new DatabaseSync(dbFile)
export function loadCopy(bytes) {
  if (!cloud) throw Error('Not a cloud instance')
  db.close()
  fs.writeFileSync(dbFile, bytes)
  db = new DatabaseSync(dbFile)
  db.exec('PRAGMA journal_mode=DELETE; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;')
}
db.exec(
  'PRAGMA journal_mode=' + (cloud ? 'DELETE' : 'WAL') + '; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;',
)
if (!db.prepare('PRAGMA user_version').get().user_version)
  db.exec(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
if (db.prepare('PRAGMA user_version').get().user_version < 2)
  db.exec(fs.readFileSync(new URL('./clips.sql', import.meta.url), 'utf8'))
export const run = (sql, ...args) => db.prepare(sql).run(...args)
export const one = (sql, ...args) => db.prepare(sql).get(...args)
export const all = (sql, ...args) => db.prepare(sql).all(...args)
export const get = (k) => JSON.parse(one('SELECT value FROM kv WHERE key=?', k)?.value ?? 'null')
export const set = (k, v) => run('REPLACE INTO kv VALUES(?,?)', k, JSON.stringify(v))
export const log = (id, a, target = '') =>
  run(
    'INSERT INTO audit(time,actor,action,target) VALUES(?,?,?,?)',
    Date.now(),
    id,
    a,
    String(target || '').slice(0, 160),
  )
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}
export function check(ok, message = 'Access denied', status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
export const random = (n = 16) => randomBytes(n).toString('base64url')
export const digest = (x) => createHash('sha256').update(x).digest('hex')
const opts = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
export function hash(value) {
  const salt = random()
  return salt + '.' + scryptSync(value, salt, 32, opts).toString('hex')
}
export async function password(value) {
  const salt = random()
  return salt + '.' + (await promisify(scrypt)(value, salt, 32, opts)).toString('hex')
}
export async function verify(value, secret) {
  let [salt, key] = secret.split('.')
  return timingSafeEqual(await promisify(scrypt)(value, salt, 32, opts), Buffer.from(key, 'hex'))
}
export const rows = (sql) =>
  all(sql)
    .map(({ data, ...rest }) => ({ ...JSON.parse(data), ...rest }))
    .sort((a, b) => (a.order || 0) - (b.order || 0))
export const people = () => rows('SELECT * FROM people ORDER BY id')
export const topicList = () => rows('SELECT * FROM topics')
export const who = (id) => one('SELECT * FROM people WHERE id=?', id)
export function provision(role, id, data, topic = null) {
  run('INSERT INTO people VALUES (?,?,?,?)', id, role, topic, JSON.stringify(data))
  run('INSERT INTO accounts(id,person) VALUES(?,?)', id, id)
}
export function credentials(reset = false) {
  let report = []
  for (const [id, key] of [
    ['OWNER', 'OWNER_PASSWORD'],
    ['FAMILY', 'FAMILY_CODE'],
  ]) {
    const secret = (!reset && process.env[key]) || random(id === 'OWNER' ? 20 : 9)
    check(secret.length >= 12, 'Initial passwords must be 12 characters or longer')
    run(
      'INSERT INTO accounts(id,secret) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET secret=excluded.secret',
      id,
      hash(secret),
    )
    run('DELETE FROM sessions WHERE account=?', id)
    if (reset || !process.env[key]) report.push(id + '   ' + secret)
  }
  if (report.length)
    fs.writeFileSync(
      path.join(root, 'FIRST-ACCESS.txt'),
      [
        'Private organiser copy · Trust Me, Bro!',
        'Use OWNER at /admin/login. Only share the FAMILY code for the invitation form.',
        'Store securely and delete this file. Changes in the dashboard do not update it.',
        ...report,
      ].join('\n'),
      { mode: 0o600 },
    )
}
if (!cloud && !get('settings'))
  tx(() => {
    set('settings', settings)
    set('live', initialLive())
    set('config', {
      surprise: '',
      awards: [],
      disabled: [],
      breakdown: false,
      tieWinner: '',
      manualChoice: '',
      showRatings: false,
    })
    credentials()
    topics.forEach(([title, mission, question, department], i) => {
      const n = i + 1
      run(
        'INSERT INTO topics(data) VALUES (?)',
        JSON.stringify({
          title,
          mission,
          question,
          department,
          icon: n,
          color: ['mint', 'pink', 'yellow', 'lavender', 'orange'][i % 5],
          order: n,
        }),
      )
      provision(
        'participant',
        'TMB-' + String(n).padStart(3, '0'),
        { name: names[i], title: 'Professor of ' + department, status: 'Topic Assigned', order: n },
        n,
      )
    })
    judges.forEach(([name, title, category, quote, criteria], i) =>
      provision('judge', 'JDG-00' + (i + 1), { name, title, category, quote, criteria, order: i + 1 }),
    )
    provision('host', 'HOST-001', { name: hostName, title: 'Host' })
  })
export function user(token) {
  if (!token) return null
  let s = one(
    `SELECT token,account AS id,expires,tv,voter,nick,avatar,role FROM sessions JOIN accounts ON account=accounts.id LEFT JOIN people ON person=people.id WHERE token=? AND disabled=0 AND expires>?`,
    token,
    Date.now(),
  )
  if (!s) return null
  s.role = s.tv ? 'tv' : s.role || (s.id === 'OWNER' ? 'admin' : 'audience')
  if (s.role === 'participant') s.voter = s.id
  return s
}
