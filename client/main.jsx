import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Context, roleHome, go, Modal, Bro, Btn, Page, Link } from './ui'
import { Header, Home, Footer, Login } from './Home'
import { Pages } from './Pages'
import './style.css'
const Admin = lazy(() => import('./Admin'))
const Live = lazy(() => import('./Live'))
const Dashboard = lazy(() => import('./Dashboard'))
const Judge = lazy(() => import('./Judge'))
let freshRead = true
async function request(path, body, attempt = 0, force = false) {
  const res = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Bro': '1' },
          body: JSON.stringify(body),
        }
      : { cache: 'no-store', headers: force || freshRead ? { 'X-Bro-Refresh': '1' } : {} },
  )
  let data
  try {
    data = await res.json()
  } catch {
    throw Error('Could not reach the event. Check your connection and try again.')
  }
  if (res.status === 409 && data.retry && attempt < 5) {
    await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 400 * (1 + attempt)))
    return request(path, body, attempt + 1)
  }
  if (!res.ok) throw Error(data.error || 'Request failed.')
  if (body && body.cmd !== 'ping' && (path !== 'watch' || data.ready)) freshRead = true
  return data
}
function App() {
  const [url, setUrl] = useState(location.href),
    [data, set] = useState(null),
    [notice, show] = useState(''),
    [network, net] = useState('Synchronising')
  const revision = useRef(0),
    timeout = useRef(),
    socket = useRef()
  const path = new URL(url).pathname.replace(/\/$/, '') || '/'
  const toast = useCallback((text) => {
    show(text)
    clearTimeout(timeout.current)
    timeout.current = setTimeout(() => show(''), 3900)
  }, [])
  const refresh = useCallback(async (force = false) => {
    let n = ++revision.current,
      start = Date.now()
    try {
      let state = await request('state', null, 0, force)
      window.eventCloud = !!state.cloud
      state.offset = state.now - (start + Date.now()) / 2
      if (n === revision.current) {
        freshRead = false
        set(state)
        if (socket.current?.readyState === 1) net('Connected')
      }
      return state
    } catch (e) {
      if (n === revision.current) net('Offline')
      throw e
    }
  }, [])
  const me = data?.me
  // A burst of socket updates should not keep invalidating slower phone requests.
  const backgroundRead = useRef({ running: false, again: false, force: false })
  const sync = useCallback(
    async (force = false) => {
      const task = backgroundRead.current
      task.force ||= force
      if (task.running) {
        task.again = true
        return
      }
      task.running = true
      do {
        const fresh = task.force
        task.force = task.again = false
        await refresh(fresh).catch(() => {})
      } while (task.again)
      task.running = false
    },
    [refresh],
  )
  useEffect(() => {
    const load = () => sync(true)
    const visible = () => {
      if (!document.hidden) load()
    }
    const move = () => setUrl(location.href)
    function offline() {
      net('Offline')
    }
    addEventListener('offline', offline)
    addEventListener('popstate', move)
    addEventListener('online', load)
    document.addEventListener('visibilitychange', visible)
    load()
    return () => {
      document.removeEventListener('visibilitychange', visible)
      removeEventListener('offline', offline)
      removeEventListener('popstate', move)
      removeEventListener('online', load)
    }
  }, [sync])
  const presenting = data?.cloud && me && data.live.started && !data.live.ended
  const processing = data?.cloud && data.files?.some((f) => f.status === 'Processing')
  const display = data?.cloud && me?.role === 'tv'
  useEffect(() => {
    if (data?.cloud && !me) return
    const timer = setInterval(
      () => {
        if (!document.hidden) sync(!!processing || display)
      },
      display ? 2500 : processing ? 3000 : presenting ? 5000 : 15000,
    )
    return () => clearInterval(timer)
  }, [!!me, data?.cloud, !!presenting, !!processing, display, sync])
  useEffect(() => {
    if (!me) return
    let closed = false,
      retries = 0,
      t
    function open() {
      const ws = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') +
          location.host +
          (data.cloud ? '/api/server' : '/events'),
      )
      socket.current = ws
      ws.onopen = () => {
        if (closed) return
        net('Connected')
        sync(true)
      }
      ws.onmessage = (e) => {
        if (closed) return
        retries = 0
        let m = JSON.parse(e.data)
        if (m.refresh) sync(display)
        else dispatchEvent(new CustomEvent('burst', { detail: m }))
      }
      ws.onclose = () => {
        if (!closed) {
          net(navigator.onLine ? 'Reconnecting' : 'Offline')
          sync(true)
          t = setTimeout(open, Math.min(30000, 1800 * 2 ** retries++))
        }
      }
    }
    open()
    return () => {
      closed = true
      clearTimeout(t)
      socket.current?.close()
    }
  }, [me?.role, me?.id, me?.eligible, display, sync])
  useEffect(() => {
    const id = location.hash.slice(1)
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView(), 90)
    else scrollTo({ top: 0, behavior: 'instant' })
  }, [url, !!data])
  function gameRequest(action, body) {
    const runId = data?.live?.runId
    return request(action, runId && body ? { ...body, runId } : body)
  }
  async function act(action, body, msg) {
    try {
      let out = await gameRequest(action, body)
      if (body.cmd !== 'ping') {
        try {
          await refresh()
        } catch {
          // A saved password or pass is only returned once, even if the next read fails.
          toast('Saved. Reconnect to refresh this page.')
          return out
        }
      }
      if (msg) toast(msg)
      return out
    } catch (e) {
      toast(e.message)
      return null
    }
  }
  async function login(values) {
    await request('login', values)
    const next = await refresh(true)
    if (!next.me) throw Error('Sign-in could not be saved. Allow cookies and try again in your browser.')
    const role = next.me.role
    go(
      role === 'audience'
        ? ['/access', '/login', '/admin/login'].includes(path)
          ? '/'
          : path.startsWith('/live')
            ? '/live'
            : path
        : roleHome[role],
      true,
    )
  }
  async function logout() {
    try {
      await request('logout', {})
      location.replace('/')
    } catch {
      toast('Still signed in. Reconnect and log out again.')
    }
  }
  if (!data)
    return (
      <div className="center wait">
        <Bro n={2} />
        <h2>{network === 'Offline' ? 'Trying to reconnect…' : 'Checking credentials…'}</h2>
      </div>
    )
  let list = data.list || [],
    topics = data.topics || [],
    people = list.filter((p) => p.role === 'participant'),
    panel = list.filter((p) => p.role === 'judge')
  let ctx = {
    ...data,
    people,
    panel,
    topics,
    path,
    refresh,
    login,
    logout,
    act,
    toast,
    network,
    request: gameRequest,
    socket,
    person: (id) => list.find((p) => p.id === id),
    topic: (id) => topics.find((t) => t.id === id),
    me,
  }
  const tv = path === '/tv',
    staff = ['/login', '/admin/login'].includes(path)
  const wrong = (role) => role && !role.includes(me?.role)
  const required = path.startsWith('/admin')
    ? ['admin']
    : path.startsWith('/host')
      ? ['admin', 'host']
      : path === '/judge' || path.startsWith('/judge/')
        ? ['judge']
        : path.startsWith('/dashboard')
          ? ['participant']
          : null
  function screen() {
    if (tv) return <Live />
    if (staff || (wrong(required) && !me))
      return (
        <main className="wrap portal">
          <div className="paper">
            <Login key={path} />
          </div>
        </main>
      )
    if (!me && (path !== '/' || data.cfg.privateSite)) {
      const form = <Login family key={path} />
      if (path === '/' || path.startsWith('/live'))
        return (
          <main className="wrap portal">
            <div className="paper">{form}</div>
          </main>
        )
      return (
        <>
          <Home />
          <Modal close={() => go('/')}>{form}</Modal>
        </>
      )
    }
    if (me?.role === 'tv') return <Btn to="/tv">Return to TV</Btn>
    if (wrong(required))
      return (
        <Page title="Staff access required" sub="Sign in with the correct ID for this role.">
          <Btn to="/login">Switch account</Btn>
        </Page>
      )
    if (path === '/' || path === '/access') return <Home />
    if (path.startsWith('/host') || path === '/admin/live' || path.startsWith('/live')) return <Live />
    if (path.startsWith('/admin')) return <Admin />
    if (path.startsWith('/dashboard')) return <Dashboard />
    if (path === '/judge' || path.startsWith('/judge/')) return <Judge key={data.live.runId} />
    return <Pages />
  }
  return (
    <Context.Provider value={ctx}>
      {!tv && <Header />}
      {me && !tv && (
        <div className="status">
          <Link to={roleHome[me.role]}>
            {me.nick || me.id} · {me.role}
          </Link>
          <span>{network}</span>
          <button onClick={logout}>Log out</button>
        </div>
      )}
      <Suspense fallback={<div className="wait">Opening the lab…</div>}>{screen()}</Suspense>
      {!tv && <Footer />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
