import React, { useRef, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Maximize, ChevronLeft, ChevronRight, Pause, Play, Star, Radio } from 'lucide-react'
import TVSound from './TVSound'
import NewGame from './NewGame'
import { remaining } from './tvAudio'
import {
  useApp,
  Btn,
  Field,
  Page,
  Link,
  Art,
  Avatar,
  Bro,
  Countdown,
  Empty,
  full,
  nowTick,
  pad,
  time,
  celebrate,
  file,
} from './ui'
import './live.css'
const reactions = [
  '😂 HAHAHA',
  '🔥 Let him cook',
  '👏 Applause',
  '💀 I’m dead',
  '🤯 Mind blown',
  '🤨 Sus',
  '🧢 Cap',
  '🧠 Big brain',
  '🗿 Bro…',
  '📈 Stonks',
  '🥚 Emergency egg',
  '👽 Alien confirmed',
  '🇲🇾 Boleh lah',
]
const ultimates = [
  'The family has lost control!',
  'Let them cook!',
  'Standing ovation!',
  'RIP research',
  'Mind blown!',
  'Very suspicious…',
  'The research is under investigation!',
  'Nobel Prize incoming!',
  'Bro…',
  'To the moon!',
  'Emergency egg protocol activated!',
  'Extraterrestrial activity detected!',
  'Malaysia boleh!',
]
const games = ['Trust or Cap', 'Most Likely', 'Tap Battle', 'Emergency Egg', 'Guess the Researcher']
const prompts = [
  'The moon can read your WhatsApp messages.',
  'Who is most likely to survive a zombie apocalypse?',
  'Team Egg vs Team Chicken',
  'Crack the egg together!',
  'Whose research is this?',
]
const colors = [
  '#ff99c8',
  '#63e6be',
  '#ffd43b',
  '#ff922b',
  '#b8a1ff',
  '#ff7871',
  '#89d4ff',
  '#ffd43b',
  '#63e6be',
  '#b8a1ff',
]
const ratings = [
  'I have several concerns.',
  'Questionable, even by our standards.',
  'Okay lah, boleh tahan.',
  'Actually convincing.',
  'Give this person a PhD immediately.',
]
function send(socket, data) {
  if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(data))
}
function Pair() {
  const { request, refresh } = useApp(),
    [pair, P] = useState(),
    [err, E] = useState('')
  useEffect(() => {
    let timer,
      cancel = false
    request('pair', {})
      .then((p) => {
        if (cancel) return
        P(p)
        async function watch() {
          if (cancel) return
          try {
            let r = await request('watch', p)
            if (cancel) return
            if (r.ready) {
              await refresh()
            } else timer = setTimeout(watch, 1700)
          } catch (e) {
            if (!cancel) E(e.message)
          }
        }
        timer = setTimeout(watch, 1700)
      })
      .catch((e) => E(e.message))
    return () => {
      cancel = true
      clearTimeout(timer)
    }
  }, [])
  return (
    <main className="tv center">
      <Bro n={1} />
      <h1>Pair this TV</h1>
      <p>Enter this code on the host’s remote within 3 minutes.</p>
      {err ? (
        <>
          <p>{err}</p>
          <Btn onClick={() => location.reload()}>New code</Btn>
        </>
      ) : (
        <h1 className="pairCode">{pair?.code || '…'}</h1>
      )}
      <Link to="/">Back to website</Link>
    </main>
  )
}
export function Wheel({ names, winner, end }) {
  const { offset } = useApp(),
    n = names.length,
    angle = 360 / n,
    rotation = 360 * 7 - (names.indexOf(winner) + 0.5) * angle
  const ref = useRef(),
    now = Date.now() + offset
  useEffect(() => {
    if (!ref.current || !end || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const a = ref.current.animate(
      [{ transform: 'rotate(0deg)' }, { transform: 'rotate(' + rotation + 'deg)' }],
      { duration: 8000, easing: 'cubic-bezier(.18,.6,.14,1)', fill: 'forwards' },
    )
    a.currentTime = Math.max(0, 8000 - (end - Date.now() - offset))
    return () => a.cancel()
  }, [end])
  return (
    <div className="wheelHolder">
      <div
        className="wheel"
        ref={ref}
        style={{
          transform: 'rotate(' + rotation + 'deg)',
          background:
            'conic-gradient(' +
            names
              .map((_, i) => colors[i % 10] + ' ' + i * angle + 'deg ' + (i + 1) * angle + 'deg')
              .join(',') +
            ')',
        }}
      >
        {names.map((name, i) => (
          <span key={i} style={{ transform: 'rotate(' + ((i + 0.5) * angle - 90) + 'deg)' }}>
            {name}
          </span>
        ))}
        <b>★</b>
      </div>
    </div>
  )
}
function Clock({ clock }) {
  const { offset } = useApp(),
    now = nowTick(offset)
  if (!clock) return null
  const sec = remaining(clock, now)
  return (
    <div className={'liveClock ' + (sec <= 0 ? 'pink' : sec <= 60 ? 'yellow' : 'white')}>
      {time(sec)}
      <small>
        {!clock.start
          ? 'Paused'
          : sec <= 0
            ? 'Time’s up'
            : sec <= 60
              ? 'Final minute'
              : clock.seconds === 300 && sec <= 120
                ? '3 min reached'
                : ''}
      </small>
    </div>
  )
}
function Activity({ tv = false }) {
  const { live, status } = useApp(),
    [power, H] = useState(status.hype),
    [effects, F] = useState([]),
    [special, S] = useState(''),
    id = useRef(1),
    last = useRef(0)
  useEffect(() => {
    let timer
    function receive({ detail: m }) {
      H(m.hype)
      if (!tv || live.reactions === 'Paused' || live.reactions === 'Off') return
      const top = m.bursts.sort((a, b) => b.total - a.total)[0]
      if (!top) return
      const now = Date.now()
      let list = m.bursts
        .slice(0, live.reactions === 'Reduced' ? 1 : 5)
        .map((b) => ({ ...b, id: id.current++, pos: Math.random() * 80 + 8, now }))
      F((a) => [...a.filter((b) => now - b.now < 1850), ...list].slice(-18))
      if (top.level === 4 || (m.peak && now - last.current > 12000)) {
        last.current = now
        S({ text: top.level === 4 ? ultimates[top.k] : 'Peak nonsense!', k: top.k })
        if (live.scene !== 'Presentation') celebrate()
        clearTimeout(timer)
        timer = setTimeout(() => S(''), 2600)
      }
    }
    addEventListener('burst', receive)
    return () => {
      removeEventListener('burst', receive)
      clearTimeout(timer)
    }
  }, [tv, live.reactions, live.scene])
  if (live.reactions === 'Off') return null
  const label =
    power >= 100
      ? 'Peak nonsense'
      : power > 80
        ? 'Absolute cinema'
        : power > 60
          ? 'Let them cook'
          : power > 40
            ? 'Interesting research'
            : power > 20
              ? 'Mildly suspicious'
              : 'Awkward silence'
  return (
    <>
      <div className="meter">
        <b>The Nonsense Meter</b> · {Math.floor(power)}%<progress value={power} max="100" />
        <small>{label}</small>
      </div>
      {tv && (
        <div className="effects">
          {special && (
            <div className={'ultimate combo' + special.k}>
              <b>{special.text}</b>
              {live.scene !== 'Presentation' && (
                <>
                  {[0, 11].includes(special.k) && <Bro n={special.k === 11 ? 1 : 3} />}
                  <strong>
                    {
                      ['😂', '🔥', '👏', '💀', '💥', '👀', '🧢', '🧠', '🗿', '📈', '🥚', '👽', '🇲🇾'][
                        special.k
                      ]
                    }
                  </strong>
                </>
              )}
            </div>
          )}
          {effects.map((e) => (
            <span
              className={'burst burst' + e.k}
              key={e.id}
              style={{
                left: (live.scene === 'Presentation' ? (e.pos < 50 ? 4 : 92) : e.pos) + '%',
                fontSize: 2 + Math.min(e.level, 3) + 'vw',
              }}
            >
              {e.level >= 2 ? reactions[e.k] : reactions[e.k].split(' ')[0]}
              {e.level > 0 && ' ×' + e.total}
            </span>
          ))}
        </div>
      )}
    </>
  )
}
function Game({ tv = false }) {
  const { live, me, socket, voted, act, person, people } = useApp(),
    g = live.game,
    team = me.team
  let total = Object.values(g.totals || {}).reduce((a, b) => a + b, 0),
    sum = g.counts[0] + g.counts[1],
    taps = g.name === games[2]
  let name = (id) => person(id)?.name || id
  return (
    <div className="stack center game">
      <h2>{g.name}</h2>
      <h3>{g.prompt}</h3>
      {g.options.length ? (
        g.open ? (
          tv ? (
            <div className="row center">
              {g.options.map((k) => (
                <b key={k}>{name(k)}</b>
              ))}
            </div>
          ) : voted.game ? (
            'Response recorded!'
          ) : (
            <div className="row center">
              {g.options.map((k) => (
                <Btn key={k} onClick={() => act('vote', { type: 'game', round: g.id, value: k })}>
                  {name(k)}
                </Btn>
              ))}
            </div>
          )
        ) : (
          <div className="row center">
            {g.options.map((k) => (
              <span key={k}>
                {name(k)} · {Math.round(((g.totals?.[k] || 0) / Math.max(total, 1)) * 100)}%
              </span>
            ))}
            {g.answer && <b>Answer · {name(g.answer)}</b>}
          </div>
        )
      ) : (
        <>
          <div className="row center">
            <Art n={10} />
            <h2>{taps ? g.counts.join(' – ') : sum + ' / 100'}</h2>
            {taps && <Art n={5} />}
          </div>
          {taps && <progress value={sum ? g.counts[0] / sum : 0.5} max="1" />}
          {!g.open ? (
            <b>
              {taps
                ? g.counts[0] === g.counts[1]
                  ? 'An honourable draw!'
                  : (g.counts[0] > g.counts[1] ? 'Team Egg' : 'Team Chicken') +
                    ' · Champions of pointless tapping!'
                : g.prize}
            </b>
          ) : (
            !tv && (
              <Btn onClick={() => send(socket, { game: true, round: g.id, runId: live.runId })}>
                {taps ? (team ? 'Tap for Chicken!' : 'Tap for Egg!') : 'Crack it!'}
              </Btn>
            )
          )}
        </>
      )}
      <Clock clock={live.clock} />
    </div>
  )
}
function Voting() {
  const { act, voted, live, me, people, person, topic, ratings: count, offset } = useApp(),
    now = nowTick(offset)
  const [stars, T] = useState(0),
    [code, C] = useState(''),
    [choice, P] = useState(null)
  let rating = live.scene === 'Ratings',
    p = person(live.current),
    can = live.ratingUntil > now
  if ((!rating && !live.voting) || !['audience', 'participant'].includes(me.role)) return null
  return (
    <section className="paper stack center">
      <h2>{rating ? 'How was the research?' : 'The people have the power!'}</h2>
      {rating && (
        <>
          <p>
            {p?.name} · {topic(p?.topic)?.title}
          </p>
          <b>
            {count} ratings · {Math.max(0, Math.ceil((live.ratingUntil - now) / 1000))}s left
          </b>
        </>
      )}
      {rating && !can ? (
        'Ratings closed.'
      ) : rating && me.id === live.current ? (
        'You cannot rate your own talk.'
      ) : !me.eligible ? (
        <>
          <Field label="Personal voting pass" value={code} onChange={C} />
          <Btn onClick={() => act('redeem', { code: code.trim() }, 'Voting unlocked')}>Redeem pass</Btn>
          <p>Ask the organiser for a single-use pass for this device.</p>
        </>
      ) : voted[rating ? 'rating' : 'choice'] ? (
        <strong>✓ Submitted. Thank you!</strong>
      ) : rating ? (
        <>
          <div className="stars">
            {ratings.map((r, i) => (
              <button key={i} aria-label={i + 1 + ' stars'} onClick={() => T(i + 1)}>
                <Star fill={stars > i ? 'gold' : 'white'} />
              </button>
            ))}
          </div>
          <b>{ratings[stars - 1]}</b>
          <Btn disabled={!stars} onClick={() => act('vote', { type: 'rating', person: p.id, value: stars })}>
            Send rating
          </Btn>
        </>
      ) : choice ? (
        <>
          <h3>{person(choice)?.name}</h3>Are you sure you want to support this questionable research?
          <Btn onClick={() => act('vote', { type: 'choice', round: live.choice, value: choice })}>
            Confirm vote
          </Btn>
          <Btn color="white" onClick={() => P(null)}>
            Choose again
          </Btn>
        </>
      ) : (
        live.options
          .filter((x) => x !== me.id)
          .map((id) => (
            <button className="paper row" key={id} onClick={() => P(id)}>
              <Avatar p={person(id)} />
              <b>{person(id)?.name}</b>
              {topic(person(id)?.topic)?.title}
            </button>
          ))
      )}
    </section>
  )
}
function Audience() {
  const { me, live, person, topic, socket, averages, toast } = useApp(),
    p = person(live.current)
  const [count, C] = useState(0)
  return (
    <Page
      n={3}
      eyebrow="Live audience"
      title={live.scene}
      sub={
        p
          ? p.name + ' · ' + (topic(p.topic)?.title || '')
          : 'Welcome, ' + (me.nick || person(me.id)?.name || 'distinguished guest') + '!'
      }
    >
      <div className="stack">
        <Clock clock={live.clock} />
        {live.scene === 'Game' && (
          <div className="paper mint">
            <Game />
          </div>
        )}
        <Voting key={live.current + '-' + live.choice} />
        {live.scene === 'Awards' && (
          <div className="paper yellow">
            <Award />
          </div>
        )}
        <div className="paper stack">
          <Activity />
          {['On', 'Reduced'].includes(live.reactions) ? (
            <>
              <b>Send a reaction · {count} taps</b>
              <div className="reactionTray">
                {reactions.map((r, i) => (
                  <button
                    className="btn"
                    style={{ background: colors[i % 10] }}
                    key={r}
                    onClick={() => {
                      if (socket.current?.readyState !== 1) return toast('Reconnecting…')
                      send(socket, { tap: i, runId: live.runId })
                      C((x) => x + 1)
                    }}
                  >
                    <span>{r.split(' ')[0]}</span>
                    {r.slice(r.indexOf(' ') + 1)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p>Reactions {live.reactions.toLowerCase()}</p>
          )}
        </div>
        {averages?.map((r) => (
          <b key={r.id}>
            {person(r.id)?.name} · {r.n ? r.avg.toFixed(2) + ' stars' : 'No ratings yet'}
          </b>
        ))}
      </div>
    </Page>
  )
}
function Judging() {
  const { panel, submitted } = useApp()
  return (
    <div className="stack center">
      <h2>{submitted.length === panel.length ? 'All marks received!' : 'The council is deliberating…'}</h2>
      <div className="row center">
        {panel.map((j, i) => (
          <div className="tvJudge" key={j.id}>
            <Avatar p={j} n={13 + i} />
            <b>{j.name}</b>
            <p>
              {submitted.includes(j.id) ? '✓ Submitted' : ['Thinking…', 'Investigating…', 'Calculating…'][i]}
            </p>
          </div>
        ))}
      </div>
      <b>
        {submitted.length} / {panel.length} judges submitted
      </b>
    </div>
  )
}
function Award({ screenTime }) {
  const { live, person, topic, offset } = useApp(),
    a = live.revealed.at(-1),
    tick = nowTick(offset),
    now = screenTime ?? tick
  const left = Math.ceil(((a?.time || 0) + 3000 - now) / 1000)
  useEffect(() => {
    if (left === 0) celebrate()
  }, [left])
  if (!a) return <h2>Awaiting award approval</h2>
  return (
    <div className="center">
      <h2>{a.name}</h2>
      {left > 0 ? (
        <h1>{left}</h1>
      ) : (
        <div className="enter">
          {a.score != null && <h3>Master of Nonsense · {a.score} / 100</h3>}
          <div className="row center">
            <Bro n={4} />
            {a.ids.map((id) => (
              <div key={id}>
                <Avatar p={person(id)} />
                <h1>{person(id)?.name}</h1>
                {topic(person(id)?.topic)?.title}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
function ScreenVideo({ l }) {
  const ref = useRef(),
    { offset } = useApp()
  useEffect(() => {
    const v = ref.current
    function sync() {
      const c = l.clock
      const goal = Math.max(0, c.elapsed + (c.start ? Date.now() + offset - c.start : 0)) / 1000
      if (v.readyState && Math.abs(v.currentTime - goal) > 0.7) v.currentTime = Math.min(v.duration, goal)
      if (!c.start) v.pause()
      else if (v.paused && !v.ended) v.play().catch(() => {})
    }
    v.addEventListener('loadedmetadata', sync)
    sync()
    const timer = setInterval(sync, 2500)
    return () => {
      clearInterval(timer)
      v.removeEventListener('loadedmetadata', sync)
    }
  }, [l.video, l.clock.start, l.clock.elapsed])
  return <video ref={ref} src={'/api/clip/' + l.video} muted playsInline className="screen" controls />
}
function TVDisplay() {
  const { me, live, offset } = useApp()
  const paired = me?.role === 'tv'
  const [cursor, showCursor] = useState(true)
  const [, refresh] = useState(0)
  const now = Date.now() + offset
  const end =
    paired && live.scene === 'Wheel'
      ? live.spinEnd
      : paired && live.scene === 'Awards'
        ? live.revealed.at(-1)?.time + 3000
        : 0
  // Render the reveal and its cue together, even if the TV joined halfway through.
  useEffect(() => {
    if (!paired) return
    const tick = () => refresh((n) => n + 1)
    const interval = setInterval(tick, 500)
    const delay = end - Date.now() - offset
    const reveal = delay > 0 ? setTimeout(tick, Math.ceil(delay) + 5) : null
    return () => {
      clearInterval(interval)
      clearTimeout(reveal)
    }
  }, [paired, end, offset])
  useEffect(() => {
    if (!paired) return
    let timer
    function show() {
      showCursor(true)
      clearTimeout(timer)
      timer = setTimeout(() => showCursor(false), 3000)
    }
    show()
    const events = ['mousemove', 'touchstart', 'keydown']
    events.forEach((event) => addEventListener(event, show))
    return () => {
      clearTimeout(timer)
      events.forEach((event) => removeEventListener(event, show))
    }
  }, [paired])
  return (
    <>
      {paired ? <Television key={live.runId} cursor={cursor} now={now} /> : <Pair />}
      <TVSound paired={paired} cursor={cursor} now={now} />
    </>
  )
}
function Television({ cursor, now }) {
  const {
    live: l,
    person,
    topic,
    people,
    panel,
    network,
    ratings: count,
    status,
    socket,
    results,
    cfg,
  } = useApp()
  const p = person(l.current),
    scene = l.scene,
    deck = l.deck
  const [offline, L] = useState(0),
    [cache, K] = useState({})
  const url = location.origin + '/live/join'
  const loaded = deck && cache.id === deck.id && cache[deck.pages] ? deck.id : null
  useEffect(() => {
    K({})
    L(0)
    if (!deck) return
    const controller = new AbortController()
    const urls = {}
    let pending
    async function load() {
      for (let i = 1; i <= deck.pages; i++) {
        for (let attempt = 0; ; attempt++) {
          try {
            const res = await fetch(file(deck.id, i), { signal: controller.signal })
            if (!res.ok) throw Error('Slide unavailable')
            const blob = await res.blob()
            if (controller.signal.aborted) return
            urls[i] = URL.createObjectURL(blob)
            K({ id: deck.id, ...urls })
            break
          } catch {
            if (controller.signal.aborted || attempt >= 4) return
            await new Promise((resolve) => (pending = setTimeout(resolve, 750 * 2 ** attempt)))
          }
        }
      }
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(pending)
      Object.values(urls).forEach(URL.revokeObjectURL)
    }
  }, [deck?.id])
  // Every snapshot creates a new deck object. Acknowledge only a finished deck or a reconnect.
  useEffect(() => {
    if (network === 'Connected' && loaded) send(socket, { loaded, runId: l.runId })
  }, [network, loaded, l.runId])
  useEffect(() => {
    if (network === 'Connected') {
      L(0)
      return
    }
    function change(e) {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key) && deck && e.target.tagName !== 'INPUT')
        L((n) => Math.min(deck.pages, Math.max(1, (n || l.slide) + (e.key === 'ArrowRight' ? 1 : -1))))
    }
    addEventListener('keydown', change)
    return () => removeEventListener('keydown', change)
  }, [network, deck?.id, deck?.pages, l.slide])
  const qr = (
    <div className="qr">
      <QRCodeSVG value={url} size={155} />
      <b>Join the audience</b>
      {l.join && l.joinExpiry > now && <strong>{l.join}</strong>}
    </div>
  )
  const presenter = (
    <>
      <Avatar p={p} />
      <h1>{p?.name}</h1>
      <h3>{topic(p?.topic)?.title}</h3>
    </>
  )
  const title = (
    <>
      <h1>
        {cfg.title} <em>{cfg.year}</em>
      </h1>
      <p>{cfg.subtitle}</p>
    </>
  )
  const complete = now >= l.spinEnd
  useEffect(() => {
    if (complete && scene === 'Wheel') celebrate()
  }, [complete, scene])
  const next = offline || l.slide
  function screen() {
    switch (scene) {
      case 'Welcome':
      case 'Lobby':
        return (
          <>
            {title}
            <div className="row center">
              <Bro n={0} />
              <div>
                <h2>
                  {scene === 'Lobby' ? 'Waiting for our researchers…' : '100% Confidence. 0% Evidence.'}
                </h2>
                <Countdown mini />
                <p>{status.audience.length} connected</p>
                {status.audience.slice(0, 8).map((s, i) => (
                  <Art key={i} n={s.avatar || 1} />
                ))}
              </div>
              {qr}
            </div>
          </>
        )
      case 'Opening':
        return (
          <>
            {title}
            <h2>Meet the council</h2>
            <div className="row center">
              {panel.map((p) => (
                <strong key={p.id}>
                  {p.name} · {p.criteria.length * 10}
                </strong>
              ))}
            </div>
            <p>3–5 minutes · 5–10 slides · 2–3 min Q&A</p>
            <h3>“I solemnly swear to defend my nonsense.”</h3>
            <p>{people.map((p) => p.name).join(' · ')}</p>
          </>
        )
      case 'Wheel':
        if (!complete)
          return (
            <>
              <h2>Who will defend their nonsense next?</h2>
              <Wheel names={l.wheel.map((id) => person(id)?.name)} winner={p?.name} end={l.spinEnd} />
            </>
          )
      case 'Presenter':
        return (
          <div className="enter">
            <h2>The wheel has spoken!</h2>
            {presenter}
            <p>Good luck. You’re going to need it.</p>
          </div>
        )
      case 'Presentation':
        if (l.video) return <ScreenVideo l={l} />
        return deck ? (
          <>
            <img
              className="screen"
              src={(cache.id === deck.id && cache[next]) || file(deck.id, next)}
              alt={'Slide ' + next}
            />
            <div className="slideLabel">
              {p.name} · {next} / {deck.pages}
            </div>
          </>
        ) : (
          <>
            {presenter}
            <p>Presenting without uploaded slides</p>
          </>
        )
      case 'Q&A':
        return (
          <>
            <h2>Question time!</h2>
            {presenter}
          </>
        )
      case 'Judging':
        return (
          <>
            <Bro n={2} />
            <Judging />
            <p>
              {
                [
                  'Contacting Harvard…',
                  'Reconsidering the meaning of education…',
                  'Checking the graph…',
                  'Consulting international experts…',
                ][Math.floor(now / 4000) % 4]
              }
            </p>
          </>
        )
      case 'Ratings':
        return (
          <>
            <h2>How was the research?</h2>
            <h3>
              {p.name} · {count} ratings
            </h3>
            <div className="row center">
              {qr}
              <h1>{Math.max(0, Math.ceil((l.ratingUntil - now) / 1000))}s</h1>
            </div>
            <Judging />
          </>
        )
      case 'People’s Choice':
        return (
          <>
            <h2>The people have the power!</h2>
            <p>Vote for your favourite researcher.</p>
            <div className="row center">
              {qr}
              <div className="candidates">
                {l.options.map((id) => (
                  <p key={id}>
                    <b>{person(id)?.name}</b> · {topic(person(id)?.topic)?.title}
                  </p>
                ))}
              </div>
            </div>
          </>
        )
      case 'Final Defence':
        return (
          <>
            <h2>The Final Defence</h2>
            <h1>{l.surprise}</h1>
            <p>{l.tied.map((id) => person(id)?.name).join(' · ')}</p>
          </>
        )
      case 'Awards':
        return <Award key={l.revealed.length} screenTime={now} />
      case 'Game':
        return <Game tv />
      case 'Thank you':
        return (
          <>
            {title}
            <h2>Group photo, everyone!</h2>
            <div className="tvPodium">
              {['Second Place', 'Grand Champion', 'Third Place'].map((rank, i) => {
                const award = l.revealed.find((a) => a.name === rank)
                return (
                  award && (
                    <div key={rank}>
                      <Avatar p={person(award.ids[0])} />
                      <h3>{person(award.ids[0])?.name}</h3>
                      <b style={{ background: colors[[0, 2, 1][i]] }}>{rank}</b>
                    </div>
                  )
                )
              })}
            </div>
            {!l.revealed.length && <Bro n={3} />}
            <div className="tvCredit">
              Website developed by <strong>Faiq Fazli</strong> · Uncle Roy
            </div>
          </>
        )
      default:
        return (
          <>
            <Bro n={5} />
            <h2>Research break</h2>
            <p>97% of our scientists need a snack.</p>
          </>
        )
    }
  }
  return (
    <main
      data-scene={scene}
      className={'tv center ' + (cursor ? '' : 'idle ') + (scene === 'Presentation' ? 'present' : '')}
    >
      {screen()}
      {scene !== 'Game' && <Clock clock={l.clock} />}
      <Activity tv />
      {network !== 'Connected' && <div className="offline">{network} · Use arrow keys for cached slides</div>}
      {cursor && (
        <button className="fullscreen" aria-label="Fullscreen" onClick={() => full(document.documentElement)}>
          <Maximize />
        </button>
      )}
    </main>
  )
}

function Host() {
  const {
    me,
    live: l,
    person,
    people,
    topic,
    control,
    act,
    approved,
    status,
    submitted,
    panel,
    offset,
    ratings: count,
    toast,
    report,
    refresh,
    hasClip,
  } = useApp()
  const [code, C] = useState(''),
    [id, I] = useState(''),
    [game, G] = useState(0),
    [prompt, P] = useState(prompts[0]),
    [answer, A] = useState(people[0]?.id)
  const mine = control === 'mine',
    admin = me.role === 'admin',
    p = person(l.current),
    busy = useRef(false),
    now = nowTick(offset),
    deck = l.deck,
    scene = l.scene
  const spin = scene === 'Wheel' && l.spinEnd > now,
    slide = scene === 'Presentation'
  async function cmd(cmd, extra = {}, confirmText) {
    if (busy.current || (confirmText && !confirm(confirmText))) return
    busy.current = true
    try {
      await act('control', { cmd, version: l.version, ...extra })
    } finally {
      busy.current = false
    }
  }
  const action = (command, label, color = 'white', disabled = false, check) => (
    <Btn color={color} disabled={disabled} onClick={() => cmd(command, {}, check)}>
      {label}
    </Btn>
  )
  useEffect(() => {
    if (!mine) return
    let timer = setInterval(() => act('control', { cmd: 'ping' }), 10000)
    return () => clearInterval(timer)
  }, [mine])
  useEffect(() => {
    if (!mine) return
    function key(e) {
      if (
        e.target.closest?.('dialog') ||
        e.repeat ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
        (e.key === ' ' && e.target.tagName === 'BUTTON')
      )
        return
      if (e.key === 'f') full(document.documentElement)
      if (e.key === 'p' && l.clock) cmd('pause')
      if (slide && deck && !l.video && ['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault()
        cmd('slide', { delta: e.key === 'ArrowLeft' ? -1 : 1 })
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  return (
    <Page
      title="Show controls"
      n={7}
      eyebrow="Host remote"
      sub={(status.tv ? 'TV connected' : 'TV not connected') + ' · ' + status.audience.length + ' watching'}
    >
      <div className="stack">
        <div className="paper stack">
          <div className="row between">
            <h3>
              {scene} · {l.done.length}/{people.length} complete
            </h3>
            {admin && <NewGame />}
            {!status.tv && (
              <p>
                Open <b>{location.host}/tv</b> on a separate display.
              </p>
            )}
          </div>
          {!status.tv && (
            <div className="row small">
              <input
                className="fill"
                placeholder="Six-digit TV code"
                aria-label="Pairing code"
                inputMode="numeric"
                value={code}
                onChange={(e) => C(e.target.value)}
              />
              <Btn onClick={() => act('pairTV', { code: code.trim() }, 'Display paired')}>Pair TV</Btn>
            </div>
          )}
          {!mine &&
            action(
              'claim',
              control === 'busy' ? (admin ? 'Reclaim control' : 'Another host has control') : 'Take control',
              'yellow',
              control === 'busy' && !admin,
            )}
        </div>
        {mine && (
          <>
            {p && (
              <div className="paper mint stack">
                <h2>
                  {spin ? 'Selecting a researcher…' : p.name + ' · ' + (topic(p.topic)?.title || 'No topic')}
                </h2>
                <p>
                  {deck
                    ? deck.pages + ' slides · ' + (status.loaded ? 'Preloaded' : 'Loading on TV')
                    : 'No uploaded slides'}{' '}
                  · {submitted.length} / {panel.length} judges submitted
                </p>
                {submitted.length === panel.length && <strong>All marks received!</strong>}
                {scene === 'Ratings' && (
                  <h3>
                    {count} ratings · {Math.max(0, Math.ceil((l.ratingUntil - now) / 1000))}s
                  </h3>
                )}
              </div>
            )}
            {spin ? (
              <div className="paper center">
                <h2>Spinning…</h2>
                {action('reveal', 'Skip animation')}
              </div>
            ) : (
              <>
                {slide && l.video && (
                  <>
                    <strong>Video playback · Use the timer to pause or resume.</strong>
                    {action('reveal', 'Reveal presenter')}
                  </>
                )}
                {slide && deck && !l.video && (
                  <div className="paper stack">
                    <div className="two previews">
                      {[l.slide, l.slide + 1]
                        .filter((n) => n <= deck.pages)
                        .map((n) => (
                          <div key={n}>
                            <b>
                              {n === l.slide ? 'Now' : 'Next'} · {n}/{deck.pages}
                            </b>
                            <img className="slidePic" src={file(deck.id, n)} alt={'Slide ' + n} />
                          </div>
                        ))}
                    </div>
                    <div className="two previews">
                      <Btn disabled={l.slide <= 1} color="white" onClick={() => cmd('slide', { delta: -1 })}>
                        <ChevronLeft /> Previous
                      </Btn>
                      <Btn disabled={l.slide >= deck.pages} onClick={() => cmd('slide', { delta: 1 })}>
                        Next <ChevronRight />
                      </Btn>
                    </div>
                  </div>
                )}
                {l.clock && (
                  <div className="row">
                    <Clock clock={l.clock} />
                    {action('pause', l.clock.start ? 'Pause' : 'Resume')}
                  </div>
                )}
                <div className="hostActions">
                  {!p && !l.voting && (
                    <>
                      {action('lobby', 'Open lobby', 'mint')}
                      {action('intro', 'Introduce judges')}
                      {action(
                        'spin',
                        'Spin the wheel',
                        'yellow',
                        !people.some((p) => !l.done.includes(p.id) && !l.skipped.includes(p.id)),
                      )}
                    </>
                  )}
                  {p && (
                    <>
                      {!slide && (
                        <>
                          {action('reveal', 'Reveal presenter')}
                          {action(
                            'start',
                            'Start presentation',
                            'yellow',
                            false,
                            deck ? null : 'No deck is ready. Start without slides?',
                          )}
                          {hasClip && (
                            <Btn color="mint" onClick={() => cmd('start', { video: true })}>
                              Start MP4
                            </Btn>
                          )}
                        </>
                      )}
                      {action(
                        'qa',
                        'Start Q&A',
                        slide ? 'yellow' : 'white',
                        false,
                        slide && remaining(l.clock, now) > 120 ? 'End the talk before 3 minutes?' : null,
                      )}
                      {l.qa && (
                        <>
                          {action('judge', scene === 'Ratings' ? 'Close ratings' : 'Open judging', 'yellow')}
                          {action('rate', 'Open audience rating', 'mint', scene === 'Ratings')}
                          {action(
                            'finish',
                            'End presentation',
                            'pink',
                            false,
                            submitted.length === panel.length
                              ? 'Complete this presentation?'
                              : 'Missing marks. Override and leave incomplete?',
                          )}
                        </>
                      )}
                      {action(
                        'skip',
                        'Skip presenter',
                        'white',
                        false,
                        'Temporarily remove this presenter from the wheel?',
                      )}
                    </>
                  )}
                  {!l.voting &&
                    (scene === 'Break' || l.resume
                      ? action('resume', 'End break', 'mint')
                      : action('break', 'Start break'))}
                  {l.voting
                    ? action('closeVote', 'Close voting', 'pink', false, 'Close People’s Choice?')
                    : l.done.length === people.length && (
                        <>
                          {!l.choice
                            ? action('vote', 'Open People’s Choice', 'yellow')
                            : action('runoff', 'Runoff for tie')}
                          {action('tie', 'Start tiebreaker')}
                          {scene === 'Final Defence' && action('minute', 'Restart 60 seconds')}
                        </>
                      )}
                  {approved > l.revealed.length &&
                    action(
                      'award',
                      'Reveal award ' + (l.revealed.length + 1) + ' of ' + approved,
                      'yellow',
                      false,
                      'Reveal the next approved award?',
                    )}
                </div>
                <div className="paper stack">
                  <Field
                    label="Reactions"
                    options={['On', 'Reduced', 'Paused', 'Off']}
                    value={l.reactions}
                    onChange={(value) => cmd('reactions', { value })}
                  />
                  <details>
                    <summary>Break games</summary>
                    <div className="stack">
                      <Field
                        label="Mini-game"
                        value={game}
                        options={games.map((s, i) => [i, s])}
                        onChange={(v) => {
                          G(+v)
                          P(prompts[v])
                        }}
                      />
                      <Field label="Prompt" value={prompt} onChange={P} />
                      {game === 4 && (
                        <Field
                          label="Answer"
                          value={answer}
                          onChange={A}
                          options={people.map((p) => [p.id, p.name])}
                        />
                      )}
                      <Btn onClick={() => cmd('game', { name: games[game], prompt, answer })}>
                        Launch game
                      </Btn>
                      {scene === 'Game' && action('closeGame', 'Close & reveal')}
                    </div>
                  </details>
                  <details>
                    <summary>Presenter history and availability</summary>
                    <div className="stack">
                      {l.history.map((h, i) => (
                        <p key={i}>
                          {i + 1}. {person(h.id)?.name} · {h.method} ·{' '}
                          {l.done.includes(h.id)
                            ? 'Complete'
                            : l.skipped.includes(h.id)
                              ? 'Skipped'
                              : 'Selected'}
                        </p>
                      ))}
                      {l.skipped.map((id) => (
                        <Btn key={id} onClick={() => cmd('restore', { id })}>
                          Restore {person(id)?.name}
                        </Btn>
                      ))}
                      {admin && (
                        <>
                          <Field
                            label="Manual override"
                            value={id}
                            options={[
                              ['', 'Select presenter'],
                              ...people.filter((p) => !l.done.includes(p.id)).map((p) => [p.id, p.name]),
                            ]}
                            onChange={I}
                          />
                          <Btn
                            disabled={!id}
                            onClick={() =>
                              cmd('override', { id }, 'Override the wheel selection? This will be logged.')
                            }
                          >
                            Select presenter
                          </Btn>
                        </>
                      )}
                    </div>
                  </details>
                  <div className="row small">
                    {action('end', 'End event', 'pink', false, 'End the live event?')}
                    {action('release', 'Release control')}
                    {admin && <Btn to="/admin/results">Score review</Btn>}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Page>
  )
}
export default function Live() {
  const { path, live } = useApp()
  if (path === '/tv') return <TVDisplay />
  if (path === '/host' || path === '/admin/live') return <Host key={live.runId} />
  return <Audience key={live.runId} />
}
