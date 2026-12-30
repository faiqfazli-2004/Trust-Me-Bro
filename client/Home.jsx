import React, { useState, useEffect, useRef } from 'react'
import {
  ChevronDown,
  Search,
  Play,
  Pause,
  Megaphone,
  Menu,
  X,
  ArrowRight,
  CirclePlay,
  UserRound,
  LogOut,
  Radio,
  Star,
  LockKeyhole,
  Eye,
  EyeOff,
} from 'lucide-react'
import {
  useApp,
  Link,
  Btn,
  Find,
  Bro,
  Art,
  Countdown,
  roleHome,
  lines,
  icon,
  celebrate,
  go,
  Modal,
  Field,
} from './ui'
import { ParticipantCard, Judges, Notices, EventInfo } from './Pages'
import DeveloperCredit from './DeveloperCredit'
const menu = [
  ['Home', '/'],
  ['Participants', '/participants'],
  ['Topics', '/topics'],
  ['Judges', '/judges'],
  ['Rules', '/rules'],
  [
    'Event Info',
    [
      ['Schedule', '/schedule'],
      ['Venue', '/venue'],
      ['Announcements', '/announcements'],
      ['Results', '/results'],
    ],
  ],
  [
    'More',
    [
      ['Scoring', '/scoring'],
      ['Resources', '/resources'],
      ['FAQ', '/faq'],
      ['Live audience', '/live'],
      ['TV display', '/tv'],
      ['Staff & researcher login', '/login'],
    ],
  ],
]
export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Trust Me, Bro! home">
      <img src="/icon11.webp" alt="" />
      <span>
        TRUST ME,<strong>BRO!</strong>
      </span>
    </Link>
  )
}
export function Header() {
  let { path, me, logout } = useApp(),
    [menuOpen, open] = useState(false),
    [drop, set] = useState('')
  useEffect(() => {
    open(false)
    set('')
  }, [path])
  useEffect(() => {
    function close(e) {
      if (
        e.key === 'Escape' ||
        (e.type === 'click' && (!e.target.closest('header') || e.target.closest('a')))
      ) {
        open(false)
        set('')
      }
    }
    window.addEventListener('keydown', close)
    window.addEventListener('click', close)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('keydown', close)
    }
  }, [])
  return (
    <header>
      <div className="wrap bar">
        <Logo />
        <nav className={menuOpen ? 'open' : ''}>
          {menu.map(([title, to]) =>
            typeof to === 'string' ? (
              <Link key={title} to={to} className={path === to ? 'active' : ''}>
                {title}
              </Link>
            ) : (
              <div key={title} className="menuDrop">
                <button aria-expanded={drop === title} onClick={() => set(drop === title ? '' : title)}>
                  {title}
                  <ChevronDown size={16} strokeWidth={3} />
                </button>
                {drop === title && (
                  <div className="submenu">
                    {to.map(([t, u]) => (
                      <Link to={u} key={u}>
                        {t}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
          {me && (
            <>
              <Link to={roleHome[me.role]} className="mobileOnly">
                My dashboard
              </Link>
              <button className="mobileOnly" onClick={logout}>
                Log out
              </button>
            </>
          )}
        </nav>
        <div className="barActions">
          <Find small />
          {me && (
            <Link className="account" aria-label="My dashboard" to={roleHome[me.role]}>
              <UserRound />
            </Link>
          )}
          <button
            className="burger"
            aria-label="Navigation"
            aria-expanded={menuOpen}
            onClick={() => open(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  )
}
function Ticker() {
  const { cfg } = useApp(),
    [pause, toggle] = useState(false)
  const items = lines(cfg.ticker)
  if (!items.length) return null
  return (
    <div className={'ticker ' + (pause ? 'paused' : '')}>
      <div className="ribbon">
        {[0, 1, 2, 3].map((k) => (
          <div key={k} aria-hidden={!!k}>
            {items.map((x, i) => (
              <span key={i}>
                {i === 0 && <Megaphone size={19} strokeWidth={2.6} />} {x} <i>✦</i>
              </span>
            ))}
          </div>
        ))}
      </div>
      <button
        aria-label={pause ? 'Play announcements' : 'Pause announcements'}
        onClick={() => toggle(!pause)}
      >
        {pause ? <Play size={16} fill="currentColor" /> : <Pause size={16} fill="currentColor" />}
      </button>
    </div>
  )
}
const jokes = [
  'That sounds completely wrong. Excellent.',
  'Trust me. I have a PhD in something.',
  'Your confidence is statistically concerning.',
  'Scientists are still trying to understand this family.',
  'Harvard has declined to comment.',
]
function Doodles() {
  return (
    <svg
      viewBox="0 0 600 540"
      className="doodles"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3.5"
    >
      <path d="M92 114Q123 104 124 122Q124 141 111 138Q99 134 111 118Q131 91 161 99" strokeDasharray="6 7" />
      <path fill="#ffd43b" d="m522 113 8 18 21 1-16 14 4 20-18-11-17 10 5-19-16-15 21 1z" />
      <path fill="#ff99c8" d="M66 347q4 23 21 25-18 2-21 24-3-21-20-24 18-2 20-25Z" />
      <path
        fill="#ffd43b"
        d="M288 17q4 20 18 23-16 1-19 20-3-19-17-21 14-2 18-22ZM561 354q5 25 23 26-16 4-23 26-4-22-19-26 17-5 19-26Z"
      />
      <path d="m555 220 18-10m-12 23 23-3m-24 16 16 4M70 204l-20-7m25-7-10-15M56 445l-16 14m27-10-13 24" />
      <path stroke="#4263eb" strokeWidth="5" d="m361 90 14-22 5 22 16-21 4 21" />
    </svg>
  )
}
function Stage() {
  let { toast } = useApp(),
    [n, tap] = useState(0),
    [egg, crack] = useState(false)
  return (
    <div className={'stage ' + (n >= 3 ? 'ufo' : '')}>
      <div className="blob" />
      <Doodles />
      <button
        className="sticker alien"
        aria-label="Investigate the alien"
        onClick={() => {
          tap(n + 1)
          toast(n === 2 ? 'UFO mode activated!' : 'Suspicious activity detected…')
        }}
      >
        <Art n={1} />
      </button>
      <button
        className="sticker egg"
        aria-label="Emergency egg"
        onClick={() => {
          crack(!egg)
          toast('Emergency egg protocol activated!')
        }}
      >
        {egg ? '💥' : <Art n={10} />}
      </button>
      <button
        className="scientist"
        aria-label="Ask Professor Bro"
        onClick={() => toast(jokes[Math.floor(Math.random() * jokes.length)])}
      >
        <img
          fetchPriority="high"
          src="/professor.webp"
          alt="Professor Bro presenting a scientific graph about fried eggs"
        />
      </button>
      <button
        className="sticker cat"
        aria-label="Investigate the cat"
        onClick={() => toast('This interaction has been reported to the government.')}
      >
        <Art n={3} />
      </button>
      <div className="signature">
        <svg
          width="74"
          viewBox="0 0 90 52"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        >
          <path d="M87 43Q28 55 11 5M5 24Q6 10 10 4L29 14" />
        </svg>
        Professor Bro
      </div>
    </div>
  )
}
function Year({ year }) {
  let pts = Array.from({ length: 32 }, (_, i) => {
    let a = (i * Math.PI) / 16,
      r = i % 2 ? 46 : 58
    return 68 + Math.cos(a) * r * 1.12 + ',' + (61 + Math.sin(a) * r)
  }).join(' ')
  return (
    <span className="year">
      <svg viewBox="0 0 136 122">
        <polygon points={pts} fill="#182040" transform="translate(2,4)" stroke="#182040" strokeWidth="3" />
        <polygon points={pts} fill="#ffd43b" stroke="#182040" strokeLinejoin="round" strokeWidth="3.4" />
      </svg>
      <span>{year}</span>
    </span>
  )
}
export function Home() {
  let { cfg, me, people, panel, topics, results } = useApp()
  return (
    <main>
      <Ticker />
      <section className="hero">
        <div className="wrap poster">
          <div className="copy">
            <div className="motto">
              <span>100% Confidence. 0% Evidence.</span>
            </div>
            <h1 className="brand" aria-label={cfg.title + ' ' + cfg.year}>
              {cfg.title === 'TRUST ME, BRO!' ? (
                <>
                  <span>TRUST ME,</span>
                  <span className="second">
                    BRO!
                    <Year year={cfg.year} />
                  </span>
                </>
              ) : (
                <span className="custom">
                  {cfg.title} {cfg.year}
                </span>
              )}
            </h1>
            <h2>{cfg.subtitle}</h2>
            <p>{cfg.intro}</p>
            <div className="heroButtons">
              <Find />
              <Btn color="white" to="/#how">
                <CirclePlay strokeWidth={2.6} />
                How to play
              </Btn>
            </div>
            <DeveloperCredit id="developer" />
          </div>
          <Stage />
        </div>
      </section>
      <section className="countBand">
        <div className="wrap">
          <Countdown />
          {results && <Btn to="/results">View results</Btn>}
        </div>
      </section>
      {me && (
        <section className="wrap section">
          <EventInfo />
        </section>
      )}
      <section id="how" className="wrap section">
        <div className="center">
          <span className="label">How to play</span>
          <h2>What is this?</h2>
          <p>A family presentation competition with a very loose definition of science.</p>
        </div>
        <div className="steps">
          {[
            ['Receive your topic', 'Get assigned a completely ridiculous research topic.', 1],
            ['Prepare your evidence', 'Build 5–10 slides of highly questionable research.', 8],
            ['Convince everyone', 'Defend your argument for 3–5 minutes. Survive a 2–3 minute Q&A.', 7],
          ].map(([t, d, n], i) => (
            <article key={t}>
              <Bro n={n} />
              <h3>
                {i + 1}. {t}
              </h3>
              <p>{d}</p>
            </article>
          ))}
        </div>
        <div className="row center">
          <Btn to="/rules">
            Read the rules
            <ArrowRight />
          </Btn>
          <Btn color="white" to="/scoring">
            How scoring works
          </Btn>
        </div>
      </section>
      {me ? (
        <>
          <div className="stats">
            {[
              [people.length, 'Researchers'],
              [panel.length, 'Judges'],
              [topics.length, 'Topics'],
              [100, 'Marks'],
              ['0%', 'Credibility'],
            ].map(([n, t]) => (
              <div key={t}>
                <b>{n}</b>
                {t}
              </div>
            ))}
          </div>
          <section className="wrap section">
            <h2>Meet the researchers</h2>
            <div className="rail">
              {people.map((p) => (
                <ParticipantCard key={p.id} p={p} />
              ))}
            </div>
            <Btn to="/participants">
              All participants <ArrowRight />
            </Btn>
          </section>
          <section className="wrap section">
            <h2>Meet the judges</h2>
            <Judges />
          </section>
          <section className="wrap section">
            <h2>Latest announcements</h2>
            <Notices />
          </section>
        </>
      ) : (
        <section className="wrap join paper mint">
          <Art n={1} />
          <div>
            <h2>Family access</h2>
            <p>Enter the invitation code to see the line-up, assignments and event details.</p>
          </div>
          <Btn to="/access">
            Enter code <ArrowRight />
          </Btn>
        </section>
      )}
      <section className="last">
        <div className="wrap">
          <Bro n={7} />
          <div>
            <h2>Ready to defend the indefensible?</h2>
            <div className="row">
              <Find />
              <Btn color="white" to="/rules">
                Read the rules
              </Btn>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
export function Footer() {
  const { cfg, me, logout } = useApp()
  return (
    <footer>
      <div className="wrap">
        <div className="row">
          <Logo />
          <b>
            {cfg.subtitle} · {cfg.year}
          </b>
        </div>
        <p>Organised by The International Association of Unqualified Experts</p>
        <div className="row">
          {['Participants', 'Topics', 'Judges', 'Rules', 'Schedule', 'Venue', 'Resources', 'FAQ'].map((t) => (
            <Link key={t} to={'/' + t.toLowerCase()}>
              {t}
            </Link>
          ))}
          <Link to="/admin/login">Admin Login</Link>
          {me ? <button onClick={logout}>Log out</button> : <Link to="/login">Researcher Login</Link>}
        </div>
        <p>
          All research, scientific discoveries, statistics and expert opinions presented during this
          competition are intended for entertainment purposes only. Any resemblance to legitimate academic
          research is purely accidental.
        </p>
        <div>
          <strong>Made with 100% confidence and 0% evidence.</strong>
        </div>
        <DeveloperCredit />
      </div>
    </footer>
  )
}
export function Login({ family = false }) {
  const { login, path } = useApp()
  const [id, I] = useState(path === '/admin/login' ? 'OWNER' : ''),
    [secret, S] = useState(''),
    [remember, R] = useState(false),
    [show, T] = useState(false),
    [nick, N] = useState(''),
    [avatar, A] = useState(1),
    [busy, B] = useState(false),
    [err, E] = useState('')
  const join = path.startsWith('/live')
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    B(true)
    E('')
    try {
      await login({ id: family ? 'FAMILY' : id, secret, remember, nick, avatar })
    } catch (e) {
      E(e.message)
    } finally {
      B(false)
    }
  }
  return (
    <form className="login stack" onSubmit={submit}>
      <Bro n={family ? 1 : 2} />
      <h1>{family ? (join ? 'Join the audience' : 'Family access') : 'Researcher Access Portal'}</h1>
      <p>
        {family
          ? 'Enter the code from your organiser to unlock the family event.'
          : 'Authorised questionable individuals only.'}
      </p>
      {!family && (
        <Field
          label="Researcher / Staff ID"
          required
          value={id}
          onChange={I}
          placeholder="TMB-001"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
        />
      )}
      {family && join && (
        <>
          <Field label="Display name" value={nick} maxLength={28} onChange={N} required />
          <div className="row center">
            {[1, 3, 5, 7, 10, 13].map((i) => (
              <button
                key={i}
                type="button"
                aria-label={'Avatar ' + i}
                className={'avatar ' + (avatar === i ? 'yellow' : '')}
                onClick={() => A(i)}
              >
                <Art n={i} />
              </button>
            ))}
          </div>
        </>
      )}
      <label>
        {family ? 'Family invitation code' : 'Password'}
        <span className="password">
          <input
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            type={show ? 'text' : 'password'}
            required
            value={secret}
            onChange={(e) => S(e.target.value)}
          />
          <button
            type="button"
            aria-label={show ? 'Hide password' : 'Show password'}
            onClick={() => T(!show)}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        </span>
      </label>
      <Field label="Remember this device" type="checkbox" value={remember} onChange={R} />
      {err && <strong role="alert">{err}</strong>}
      <Btn type="submit" disabled={busy}>
        <LockKeyhole size={18} />
        {busy ? 'Checking credentials…' : family ? 'Unlock event' : 'Enter Laboratory'}
      </Btn>
      {family ? (
        <Link to="/login">Researcher or staff? Sign in</Link>
      ) : (
        <>
          <small>Forgot your password? Contact the Head of Questionable Research.</small>
          <Link to="/live/join">Join as audience</Link>
        </>
      )}
    </form>
  )
}
