import path from 'node:path'
import fs from 'node:fs'
import { gzipSync } from 'node:zlib'
const office = 'node_modules/@matbee/libreoffice-converter/wasm'
fs.mkdirSync('packed-office', { recursive: true })
for (const f of fs.readdirSync(office)) {
  const raw = fs.readFileSync(path.join(office, f))
  fs.writeFileSync('packed-office/' + f + '.gz', gzipSync(raw, { level: 6 }))
}
fs.copyFileSync(
  'node_modules/@matbee/libreoffice-converter/dist/subprocess.worker.cjs',
  'packed-office/subprocess.worker.cjs',
)
