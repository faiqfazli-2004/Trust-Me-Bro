import { get as read, put, BlobPreconditionFailedError } from '@vercel/blob'
import { gzipSync, gunzipSync } from 'node:zlib'
import fs from 'node:fs'
import { cloud, loadCopy, dbFile, one, get, run } from './db.js'
const key = process.env.TMB_STATE_KEY || 'event/live.sqlite.gz'
let tag = null,
  checked = 0,
  queue = Promise.resolve()
export const changes = () => one('SELECT total_changes() n').n
async function acquire() {
  const ahead = queue
  let release
  queue = new Promise((resolve) => {
    release = resolve
  })
  await ahead
  return release
}
async function refresh(force = false) {
  const cacheTime = tag && get('live')?.started && !get('live')?.ended ? 4000 : 12000
  if (!force && tag && Date.now() - checked < cacheTime) return
  const obj = await read(key, {
    access: 'private',
    useCache: false,
    ...(tag ? { ifNoneMatch: tag } : {}),
  })
  if (!obj) throw Error('Missing private snapshot')
  if (obj.statusCode !== 304 && obj.blob.etag.replace(/^W\//, '') !== tag) {
    const bytes = gunzipSync(Buffer.from(await new Response(obj.stream).arrayBuffer()))
    loadCopy(bytes)
    tag = obj.blob.etag.replace(/^W\//, '')
  } else if (obj.stream) await obj.stream.cancel()
  checked = Date.now()
}
async function commit() {
  if (!tag) throw Error('No base version')
  // The upload requires the store's strong validator, not a response compression prefix.
  const result = await put(key, gzipSync(fs.readFileSync(dbFile)), {
    access: 'private',
    contentType: 'application/octet-stream',
    addRandomSuffix: false,
    ifMatch: tag,
  })
  tag = result.etag
  checked = Date.now()
}
// Serialize within an instance, then compare object versions across instances.
// Never acknowledge an update before its conditional write has succeeded.
export async function locked(work, force = false) {
  if (!cloud) return work()
  const release = await acquire()
  try {
    await refresh(force)
    const before = changes()
    const out = await work()
    if (changes() !== before) await commit()
    return out
  } catch (e) {
    tag = null
    throw e
  } finally {
    release()
  }
}
export async function synchronize(req, res, next) {
  if (!cloud) return next()
  const release = await acquire()
  let done = false,
    before
  function end() {
    if (done) return
    done = true
    release()
  }
  try {
    if (res.destroyed) return end()
    const writing = req.method === 'POST'
    await refresh(writing || req.headers['x-bro-refresh'] === '1')
    if (res.destroyed) return end()
    before = changes()
    const original = res.json.bind(res)
    res.json = function (value) {
      if (done) return original(value)
      const reply = async () => {
        try {
          if (res.destroyed) {
            if (changes() !== before) tag = null
            return
          }
          if (changes() !== before) {
            if (res.statusCode >= 400) tag = null
            else await commit()
          }
          if (!res.destroyed) original(value)
        } catch (e) {
          tag = null
          if (res.destroyed) return
          res.removeHeader('Set-Cookie')
          const conflict = e instanceof BlobPreconditionFailedError
          if (!conflict) console.error('Storage update failed', e.name)
          res.status(conflict ? 409 : 503)
          original({
            error: conflict ? 'Another update arrived. Please try again.' : 'Could not save. Please refresh.',
            retry: conflict,
          })
        } finally {
          end()
        }
      }
      reply()
      return res
    }
    res.once('finish', end)
    res.once('close', () => {
      // An interrupted POST can still be running an async handler or a conditional
      // save. Its JSON reply releases the writer, even if the client has gone away.
      if (!writing) end()
    })
    next()
  } catch (e) {
    tag = null
    end()
    console.error('Private event load failed', e.name)
    res.status(503).json({ error: 'The event is reconnecting. Retry in a moment.' })
  }
}
export function expire() {
  run('DELETE FROM sessions WHERE expires<=?', Date.now())
  run("DELETE FROM kv WHERE key LIKE 'pair-%' AND json_extract(value,'$.until')<=?", Date.now())
}
