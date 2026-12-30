// In-process fixture for cloud.test.js only. No credentials or remote resources.
import assert from 'node:assert/strict'
export class BlobPreconditionFailedError extends Error {}
export const store = { version: 1, rejects: 0, writes: 0, reads: 0, files: new Map() }
export async function get(key, { ifNoneMatch }) {
  if (key.startsWith('rehearsal/')) {
    const file = store.files.get(key)
    return file ? { stream: new Blob([file]).stream() } : null
  }
  assert.equal(key, 'fixture')
  store.reads++
  const etag = String(store.version)
  if (ifNoneMatch === etag) return { statusCode: 304 }
  return { statusCode: 200, blob: { etag }, stream: new Blob([store.bytes]).stream() }
}
export async function put(key, bytes, { ifMatch }) {
  if (key.startsWith('rehearsal/files/')) return store.files.set(key, bytes)
  assert.equal(key, 'fixture')
  assert.equal(ifMatch, String(store.version))
  if (store.block) await store.block()
  if (store.rejects > 0) {
    store.rejects--
    store.version++
    throw new BlobPreconditionFailedError()
  }
  store.writes++
  store.bytes = bytes
  return { etag: String(++store.version) }
}
export async function del(keys) {
  for (const k of [keys].flat()) store.files.delete(k)
}
export function issueSignedToken({ pathname }) {
  assert.ok(pathname.startsWith('rehearsal/incoming/'))
  return pathname
}
export function presignUrl(pathname) {
  return { presignedUrl: pathname }
}
