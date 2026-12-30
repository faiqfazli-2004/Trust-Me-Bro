// Run in a separate process with a restricted environment and a private working directory.
import fs from 'node:fs'
import path from 'node:path'
import yauzl from 'yauzl'
import { execFileSync } from 'node:child_process'
import { SubprocessConverter } from '@matbee/libreoffice-converter'
import { pathToFileURL } from 'node:url'
import { fileURLToPath } from 'node:url'
const [dir, format] = process.argv.slice(2)
const source = path.join(dir, 'source.' + format),
  pdf = path.join(dir, 'slides.pdf')
const poppler = (name, ...args) =>
  execFileSync(path.join(process.env.PDF_BIN || '', name), args, {
    timeout: 90000,
    windowsHide: true,
    encoding: 'utf8',
  })
function validate() {
  return new Promise((resolve, reject) =>
    yauzl.open(source, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err)
      let bytes = 0,
        n = 0,
        slides = 0,
        manifest = false,
        dynamic = false,
        main = false
      zip.on('error', reject)
      zip.on('entry', (e) => {
        let key = e.fileName
        bytes += e.uncompressedSize
        if (
          ++n > 6000 ||
          bytes > 450 * 1024 * 1024 ||
          e.isEncrypted() ||
          /vbaProject|activex|embeddings\/.+\.(bin|exe|ole)$/i.test(key)
        ) {
          zip.close()
          return reject(new Error('Unsafe archive'))
        }
        if (/^ppt\/slides\/slide\d+\.xml$/.test(key)) slides++
        if (key === '[Content_Types].xml') manifest = true
        if (key === 'ppt/presentation.xml') main = true
        if (/\.(mp4|mov|wav|mp3|avi|wmv|m4a)$/i.test(key)) dynamic = true
        if (/^ppt\/slides\/slide\d+\.xml$/.test(key) && e.uncompressedSize < 3000000) {
          zip.openReadStream(e, (err, stream) => {
            if (err) return reject(err)
            let xml = ''
            stream
              .on('error', reject)
              .on('data', (d) => (xml += d))
              .on('end', () => {
                if (/:timing|:transition/.test(xml)) dynamic = true
                zip.readEntry()
              })
          })
        } else zip.readEntry()
      })
      zip.on('end', () =>
        manifest && main && slides > 0 && slides <= 100
          ? resolve(dynamic)
          : reject(new Error('Invalid slides')),
      )
      zip.readEntry()
    }),
  )
}
try {
  let dynamic = false
  if (format === 'pptx') {
    dynamic = await validate()
    let data = new Uint8Array(fs.readFileSync(source))
    if (process.env.SOFFICE) {
      execFileSync(
        process.env.SOFFICE,
        [
          '-env:UserInstallation=' + pathToFileURL(path.join(dir, 'profile')).href,
          '--headless',
          '--convert-to',
          'pdf',
          '--outdir',
          dir,
          source,
        ],
        { timeout: 100000, windowsHide: true },
      )
      fs.renameSync(path.join(dir, 'source.pdf'), pdf)
    } else {
      // Give a stalled WASM process a bounded lifetime. Retry in a fresh subprocess.
      for (let attempt = 0; attempt < 3; attempt++) {
        const converter = new SubprocessConverter({
          maxInitRetries: 1,
          maxConversionRetries: 1,
          wasmPath:
            process.env.TMB_OFFICE ||
            fileURLToPath(
              new URL('../node_modules/@matbee/libreoffice-converter/wasm', import.meta.url),
            ),
        })
        if (process.env.TMB_OFFICE)
          converter.workerPath = path.resolve(
            process.env.TMB_OFFICE,
            '..',
            'dist',
            'subprocess.worker.cjs',
          )
        let timer
        try {
          const result = await Promise.race([
            (async () => {
              await converter.initialize()
              return converter.convert(data, { inputFormat: 'pptx', outputFormat: 'pdf' })
            })(),
            new Promise((_, reject) => {
              timer = setTimeout(
                () => reject(Error('Conversion timed out')),
                process.env.TMB_OFFICE ? 55000 : data.length > 10000000 ? 48000 : 18000,
              )
            }),
          ])
          fs.writeFileSync(pdf, result.data)
          break
        } catch (e) {
          if (attempt === 2) throw e
        } finally {
          clearTimeout(timer)
          converter.killWorker()
        }
      }
    }
  } else fs.copyFileSync(source, pdf)
  if (process.env.TMB_RENDER === 'pdfium') {
    const { PDFiumLibrary } = await import('@hyzyla/pdfium')
    const { default: sharp } = await import('sharp')
    const lib = await PDFiumLibrary.init()
    const doc = await lib.loadDocument(fs.readFileSync(pdf))
    const pages = doc.getPageCount()
    if (!pages || pages > 100) throw Error('Unsupported slide count')
    let width,
      height,
      n = 1
    for (const page of doc.pages()) {
      const { originalWidth: w, originalHeight: h } = page.getOriginalSize()
      if (!w || !h) throw Error('Invalid dimensions')
      width ??= w
      height ??= h
      const bitmap = await page.render({
        scale: 1800 / Math.max(w, h),
        render: async ({ data, width, height }) =>
          sharp(data, { raw: { width, height, channels: 4 } })
            .jpeg({ quality: 90 })
            .toBuffer(),
      })
      fs.writeFileSync(path.join(dir, n++ + '.jpg'), bitmap.data)
      page.close()
    }
    doc.destroy()
    lib.destroy()
    fs.writeFileSync(
      path.join(dir, 'ready.json'),
      JSON.stringify({
        pages,
        width,
        height,
        warning: dynamic ? 'Animations, transitions or media detected. Static slides only.' : '',
      }),
    )
    process.exit(0)
  }
  const info = poppler('pdfinfo', pdf)
  const pages = Number(info.match(/Pages:\s+(\d+)/)?.[1]),
    [, w, h] = info.match(/Page size:\s+([\d.]+) x ([\d.]+)/) || []
  if (!pages || pages > 100 || !w || !h || /Encrypted:\s+yes|JavaScript:\s+yes/.test(info))
    throw Error('Unsupported PDF')
  poppler(
    'pdftoppm',
    '-jpeg',
    '-jpegopt',
    'quality=92',
    '-scale-to',
    '2000',
    pdf,
    path.join(dir, 'page'),
  )
  for (let i = 1; i <= pages; i++) {
    const file = path.join(dir, 'page-' + String(i).padStart(String(pages).length, '0') + '.jpg')
    fs.renameSync(file, path.join(dir, i + '.jpg'))
  }
  fs.writeFileSync(
    path.join(dir, 'ready.json'),
    JSON.stringify({
      pages,
      width: +w,
      height: +h,
      warning: dynamic ? 'Animations, transitions or media detected. Static slides only.' : '',
    }),
  )
  process.exit(0)
} catch (e) {
  console.error(e.message)
  process.exit(1)
}
