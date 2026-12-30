import fs from 'node:fs'
import { createFile } from 'mp4box'
const bytes = fs.readFileSync(process.argv[2])
const raw = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
raw.fileStart = 0
const mp4 = createFile()
let video = false
mp4.onReady = (info) => {
  video = info.videoTracks.some(
    (t) => t.video?.width > 0 && t.video?.height > 0 && /^avc[13]/.test(t.codec),
  )
}
mp4.onError = () => process.exit(1)
mp4.appendBuffer(raw)
mp4.flush()
process.exit(video && mp4.mdats?.length ? 0 : 1)
