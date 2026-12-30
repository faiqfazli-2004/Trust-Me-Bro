import React, { useState, useEffect, useContext, createContext, useRef } from 'react'
import { X, Search, Play, ChevronRight, Download, ArrowRight, Clock3 } from 'lucide-react'
import confetti from 'canvas-confetti'
export const Context = createContext({})
export const useApp = () => useContext(Context)
export const roleHome = {
  admin: '/admin',
  participant: '/dashboard',
  judge: '/judge',
  host: '/host',
  audience: '/live',
  tv: '/tv',
}
export function go(to, replace = false) {
  history[replace ? 'replaceState' : 'pushState']({}, '', to)
  dispatchEvent(new Event('popstate'))
}
export const assets = (k) => '/api/asset/' + k
export const icon = (n) => '/icon' + n + '.webp'
export const pic = (t) => (t?.photo ? assets(t.photo) : icon(t?.icon || 11))
export const file = (id, n) => '/api/file/' + id + '/' + n
export const brief = (t) => '/topics/' + t.id + '-' + t.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
export const pad = (n) => String(n).padStart(2, '0')
export const time = (sec) =>
  (sec < 0 ? '−' : '') + pad(Math.floor(Math.abs(sec) / 60)) + ':' + pad(Math.abs(sec) % 60)
export function nowTick(offset = 0) {
  let [now, tick] = useState(Date.now)
  useEffect(() => {
    let t = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  return now + offset
}
export const when = (v, zone, kind = 'date') =>
  v
    ? new Date(v).toLocaleString('en-MY', {
        timeZone: zone,
        ...(kind === 'date'
          ? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
          : { hour: 'numeric', minute: '2-digit' }),
      })
    : 'To be announced'
export const full = (el) =>
  document.fullscreenElement ? document.exitFullscreen() : el?.requestFullscreen?.()
// The local site's content policy blocks blob workers.
const burst = confetti.create(null, { resize: true, useWorker: false, disableForReducedMotion: true })
export const celebrate = () => burst({ particleCount: 105, spread: 82, origin: { y: 0.7 } })
export const lines = (v) => v.split('\n').filter((x) => x.trim())
export const whatsapp = (text) => 'https://wa.me/?text=' + encodeURIComponent(text)
export function Link({ to, children, ...rest }) {
  return (
    <a
      {...rest}
      href={to}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
          e.preventDefault()
          go(to)
        }
      }}
    >
      {children}
    </a>
  )
}
export function Btn({ to, color = 'yellow', className = '', children, ...rest }) {
  let cl = 'btn ' + color + ' ' + className
  if (to)
    return (
      <Link className={cl} to={to} {...rest}>
        {children}
      </Link>
    )
  if (rest.href)
    return (
      <a className={cl} {...rest}>
        {children}
      </a>
    )
  return (
    <button type="button" className={cl} {...rest}>
      {children}
    </button>
  )
}
export const Find = ({ small = false }) => (
  <Btn className={small ? 'compact' : ''} to="/find">
    <Search strokeWidth={3} />
    Find My Topic
  </Btn>
)
export function Bro({ n = 0, className = '', ...rest }) {
  return <img className={'bro ' + className} alt="Professor Bro" src={'/bro' + n + '.webp'} {...rest} />
}
export function Art({ t, n, className = '' }) {
  return <img className={'art ' + className} src={n ? icon(n) : pic(t)} alt="" />
}
export function Avatar({ p, n }) {
  return p?.photo ? (
    <img className="avatar" alt="" src={assets(p.photo)} />
  ) : (
    <span className="avatar">
      <Art n={n || p?.topic || 11} />
    </span>
  )
}
export function Modal({ children, close, title = 'Family access' }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog">
        <button className="cross" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
export function Page({ title, sub, children, n = 0, eyebrow = 'TRUST ME, BRO!', wide = false }) {
  return (
    <main className={'wrap page enter ' + (wide ? '' : 'narrow')}>
      <div className="pageTitle">
        <div>
          <span className="label">{eyebrow}</span>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        <Bro n={n} />
      </div>
      {children}
    </main>
  )
}
export const Empty = ({ children }) => <div className="empty">{children}</div>
export function Field({ label, value, onChange, type = 'text', options, children, ...rest }) {
  let props = {
    ...rest,
    value: value ?? '',
    onChange: (e) => onChange(type === 'number' && e.target.value !== '' ? +e.target.value : e.target.value),
  }
  if (type === 'checkbox')
    return (
      <label className="check">
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} {...rest} />
        {label}
      </label>
    )
  return (
    <label>
      {label}
      {options ? (
        <select {...props}>
          {options.map((o) =>
            Array.isArray(o) ? (
              <option key={o[0]} value={o[0]}>
                {o[1]}
              </option>
            ) : (
              <option key={o}>{o}</option>
            ),
          )}
        </select>
      ) : type === 'textarea' ? (
        <textarea rows={4} {...props} />
      ) : (
        <input type={type} {...props} />
      )}{' '}
      {children}
    </label>
  )
}
export const faq = [
  ['Can we use Bahasa Melayu?', 'Yes. English, Bahasa Melayu or a mix of both. Yakin je.'],
  [
    'How long do I have?',
    'Speak for 3–5 minutes, followed by a combined 2–3 minutes of questions from the judges.',
  ],
  ['Can I switch topics?', 'No swaps. Only the organiser can correct an assignment.'],
  ['Do I really have to dress up?', 'Formal or smart casual. Dress like you have a PhD. Nobody will check.'],
  ['Can I use AI?', 'Yes, during preparation. You’ll have to answer the judges yourself.'],
  [
    'How do I upload?',
    'Sign in with your personal researcher ID. Open My Presentation and upload a PPTX or PDF. Confirm after checking every slide.',
  ],
  [
    'Do audience votes count towards my score?',
    'The official score comes from three judges and any penalties. Audience awards are separate.',
  ],
  [
    'Where do I get an invitation?',
    'Ask the organiser for your family code. Presenters, judges and the host also get individual login details.',
  ],
]
export function Accordion({ items }) {
  return (
    <div className="stack">
      {items.map(([q, a], i) => (
        <details key={i} className="paper">
          <summary>
            <b>{pad(i + 1)}</b>
            {q}
          </summary>
          <p>{a}</p>
        </details>
      ))}
    </div>
  )
}
export function Countdown({ mini = false, date }) {
  let { cfg, live, offset } = useApp(),
    now = nowTick(offset),
    start = date ?? cfg.startAt,
    seconds = Math.ceil((start - now) / 1000)
  let done = !date && (live?.ended || (cfg.endAt && cfg.endAt <= now))
  let text = done
    ? 'The research has concluded.'
    : !date && live?.started
      ? 'The nonsense has officially begun!'
      : !start
        ? 'Our scientists are still calculating the date.'
        : seconds <= 0
          ? date
            ? 'Deadline reached'
            : 'The nonsense has officially begun!'
          : ''
  let arr = [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
  if (mini)
    return (
      <strong>{text || arr[0] + 'd ' + pad(arr[1]) + 'h ' + pad(arr[2]) + 'm ' + pad(arr[3]) + 's'}</strong>
    )
  return (
    <div className="counter">
      <div>
        <h2>The nonsense begins in...</h2>
        {text && <p>{text}</p>}
      </div>
      <div className="digits">
        {['Days', 'Hours', 'Minutes', 'Seconds'].map((label, i) => (
          <div key={i}>
            <b className={['yellow', 'pink', 'mint', 'lavender'][i]}>
              <span key={arr[i]}>{text ? '– –' : pad(arr[i])}</span>
            </b>
            {label}
          </div>
        ))}
      </div>
    </div>
  )
}
export function download(name, blob) {
  let a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(blob)
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
const stagger = (attempt) =>
  new Promise((resolve) => setTimeout(resolve, 200 + Math.random() * 500 * (attempt + 1)))
export async function upload(kind, id, file, progress = () => {}, attempt = 0) {
  if (window.eventCloud && file.size > 3500000) {
    const post = async (url, body, tries = 0) => {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'x-bro': '1', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      let data = await r.json().catch(() => ({}))
      if (r.status === 409 && data.retry && tries < 5) {
        await stagger(tries)
        return post(url, body, tries + 1)
      }
      if (!r.ok) throw Error(data.error || 'Upload interrupted.')
      return data
    }
    const suffix = '/' + kind + '/' + id
    const { key, presignedUrl } = await post('/api/stage' + suffix, {})
    await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', presignedUrl)
      xhr.upload.onprogress = (e) => progress(Math.floor((e.loaded / e.total) * 98))
      xhr.onload = () =>
        xhr.status >= 200 && xhr.status < 300
          ? resolve()
          : reject(Error('Storage rejected the upload. Check the file size.'))
      xhr.onerror = () => reject(Error('Connection interrupted. Retry upload.'))
      xhr.send(file)
    })
    return post('/api/upload' + suffix, { name: file.name, key })
  }
  return new Promise((resolve, reject) => {
    let xhr = new XMLHttpRequest(),
      body = new FormData()
    body.append('file', file)
    xhr.open('POST', '/api/upload/' + kind + '/' + id)
    xhr.setRequestHeader('x-bro', '1')
    xhr.upload.onprogress = (e) => progress(Math.floor((e.loaded / e.total) * 100))
    xhr.responseType = 'json'
    xhr.onload = () => {
      if (xhr.status === 409 && xhr.response?.retry && attempt < 5) {
        resolve(stagger(attempt).then(() => upload(kind, id, file, progress, attempt + 1)))
      } else if (xhr.status === 200) resolve(xhr.response)
      else reject(Error(xhr.response?.error || 'Upload failed'))
    }
    xhr.onerror = () => reject(Error('Connection interrupted. Retry the upload.'))
    xhr.send(body)
  })
}
