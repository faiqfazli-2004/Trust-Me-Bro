import React, { useState, useEffect, useRef } from 'react'
import { rememberedResearcher, rememberResearcher } from './device'
import {
  ArrowRight,
  Search,
  Download,
  Pin,
  Lock,
  Star,
  CalendarPlus,
  MapPin,
  Maximize,
  RefreshCcw,
  Clock3,
} from 'lucide-react'
import {
  useApp,
  go,
  Link,
  Btn,
  Field,
  Modal,
  Bro,
  Art,
  Avatar,
  Find,
  Page,
  Empty,
  Accordion,
  Countdown,
  faq,
  when,
  icon,
  assets,
  pic,
  brief,
  lines,
  celebrate,
  whatsapp,
  download,
  pad,
  time,
  full,
  nowTick,
} from './ui'
import { ScoreCalc, Timer, Checklist, kit, penalties, Tools } from './Tools'
const waiting = 'Your research assignment is still being processed by our extremely unreliable department.'
const order = (p, l) =>
  l.done.includes(p.id)
    ? 'Presented #' + (l.done.indexOf(p.id) + 1)
    : l.current === p.id
      ? 'You’re up next!'
      : p.speaking
        ? 'Presentation ' + p.speaking
        : 'The wheel has not decided your fate.'
export function ParticipantCard({ p }) {
  const { topic, live } = useApp(),
    t = topic(p.topic)
  return (
    <article className={'paper badge stack ' + (t?.color || 'white')}>
      <div className="row between">
        <span className="tag">{p.id}</span>
        <small>{p.status || 'Awaiting assignment'}</small>
      </div>
      <div className="row">
        <Avatar p={p} />
        <div>
          <h3>{p.name}</h3>
          {p.nickname}
        </div>
      </div>
      <p>{p.title}</p>
      <div className="tear">
        <strong>{t ? '#' + pad(t.id) + ' · ' + t.title : waiting}</strong>
        <small>{order(p, live)}</small>
      </div>
      <Btn to={'/participants/' + p.id} color="white">
        View research <ArrowRight />
      </Btn>
    </article>
  )
}
function Directory({ find = false }) {
  let { people, topic, toast } = useApp(),
    [q, Q] = useState(''),
    [filter, F] = useState('All participants'),
    [save, S] = useState(false),
    [selected, P] = useState(),
    [step, next] = useState(0)
  let remembered = rememberedResearcher(),
    group = people.filter(
      (p) =>
        (p.name + ' ' + (p.nickname || '') + ' ' + p.id).toLowerCase().includes(q.toLowerCase()) &&
        (filter === 'All participants' ||
          (filter === 'Presentation Ready'
            ? p.status === filter
            : filter === 'Topic Assigned'
              ? !!p.topic
              : !p.topic)),
    )
  if (find) group.sort((a, b) => Number(b.id === remembered) - Number(a.id === remembered))
  function reveal() {
    if (save && !rememberResearcher(selected.id)) toast('This browser cannot remember your choice.')
    go('/participants/' + selected.id)
  }
  useEffect(() => {
    if (selected) {
      let t = setTimeout(() => (step === 3 ? reveal() : next(step + 1)), 310)
      return () => clearTimeout(t)
    }
  }, [selected, step])
  return (
    <Page
      wide={!find}
      n={find ? 1 : 0}
      title={find ? 'Find Your Research Assignment' : 'Meet Our Highly Qualified Researchers'}
      sub={
        find
          ? 'Please identify yourself, distinguished scientist.'
          : 'Qualifications have not been independently verified.'
      }
    >
      {selected ? (
        <div className="paper center stack">
          <h2>
            {
              [
                'Scanning brain capacity…',
                'Contacting NASA…',
                'Verifying credentials…',
                'Research assignment located!',
              ][step]
            }
          </h2>
          <Btn onClick={reveal}>Skip</Btn>
        </div>
      ) : (
        <div className="stack">
          <div className="tools row">
            <input
              type="search"
              aria-label="Search by name"
              value={q}
              placeholder="Search by name or ID…"
              onChange={(e) => Q(e.target.value)}
            />
            {find ? (
              <Field type="checkbox" label="Remember my selection here" value={save} onChange={S} />
            ) : (
              <Field
                aria-label="Filter"
                value={filter}
                onChange={F}
                options={['All participants', 'Topic Assigned', 'Awaiting Assignment', 'Presentation Ready']}
              />
            )}
          </div>
          {!group.length ? (
            <Empty>No researchers found.</Empty>
          ) : (
            <div className={find ? 'two' : 'grid'}>
              {group.map((p) =>
                find ? (
                  <button key={p.id} className="row person paper" onClick={() => P(p)}>
                    <Avatar p={p} />
                    <strong>
                      {p.name}{' '}
                      <small>
                        {remembered === p.id ? '★ ' : ''}
                        {p.id}
                      </small>
                    </strong>
                    <ArrowRight />
                  </button>
                ) : (
                  <ParticipantCard key={p.id} p={p} />
                ),
              )}
            </div>
          )}
        </div>
      )}
    </Page>
  )
}
async function saveCard(p, t, cfg, idOnly) {
  await document.fonts.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1000
  canvas.height = idOnly ? 660 : 1350
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff8e7'
  c.fillRect(0, 0, 1000, canvas.height)
  c.strokeStyle = '#182040'
  c.lineWidth = 14
  c.strokeRect(10, 10, 980, canvas.height - 20)
  c.fillStyle = '#ffd43b'
  c.fillRect(17, 17, 966, 100)
  c.fillStyle = '#182040'
  function line(str, y, size = 38, bold = true, width = 880) {
    c.font = bold ? size + 'px "Lilita One"' : '600 ' + size + 'px "DM Sans Variable"'
    let s = ''
    for (const word of str.split(' ')) {
      if (c.measureText(s + word).width > width && s) {
        c.fillText(s, 55, y, width)
        y += size * 1.2
        s = ''
      }
      s += word + ' '
    }
    c.fillText(s, 55, y, width)
    return y + size * 1.3
  }
  line(cfg.title + ' ' + cfg.year, 83, 52)
  let img = new Image()
  img.src = p.photo ? assets(p.photo) : pic(t)
  await img.decode()
  c.drawImage(img, 694, 150, 230, 230)
  line(p.id, 186)
  line(p.name, 278, 78, true, 620)
  line(p.title, 346, 30, false, 600)
  line('TOPIC ' + pad(t.id), 445)
  line(t.title, 510, 48)
  if (!idOnly) {
    let y = line('Mission', 678)
    y = line(t.mission, y, 31, false)
    y = line('Practice question', y + 35)
    y = line(t.question, y, 31, false)
    line('3–5 minutes  •  5–10 slides  •  2–3 min Q&A', y + 50, 35)
    line('100% Confidence. 0% Evidence.', 1270, 46)
  }
  canvas.toBlob((blob) => download(p.id + (idOnly ? '-ID' : '-assignment') + '.png', blob))
}
export function Assignment({ p, t, profile = false }) {
  const { cfg, live, toast } = useApp(),
    [question, Q] = useState(0)
  const questions = [
    t?.question,
    'What would convince your harshest critic about “' + t?.title + '”?',
    'How would you test this theory with just RM5?',
    'Which family habit best explains your findings?',
  ]
  return (
    <div className="stack enter">
      <div className={'paper document ' + (t?.color || 'white')}>
        <div className="stack">
          <span className="stamp">Peer review pending</span>
          {p && (
            <>
              <div className="row">
                <Avatar p={p} />
                <div>
                  <h3>
                    {p.name} {p.nickname}
                  </h3>
                  <strong>{p.id}</strong>
                </div>
              </div>
              <p>{p.title}</p>
              {p.bio && <p>{p.bio}</p>}
              {p.quote && <q>{p.quote}</q>}
            </>
          )}
          {t ? (
            <>
              <strong>RESEARCH FILE · {pad(t.id)}</strong>
              <h2>{t.title}</h2>
              {t.description && <p>{t.description}</p>}
            </>
          ) : (
            <p>{waiting}</p>
          )}
          {p && (
            <p>
              {order(p, live)} · {p.status}
            </p>
          )}
          <Countdown mini />
        </div>
        <Art t={t} />
      </div>
      {t && (
        <>
          <div className="two">
            <div className="paper stack">
              <h3>Your mission</h3>
              <p>{t.mission}</p>
              <b>Areas to investigate</b>
              <p>Who benefits? What could go wrong? What visual clue would change the judges’ minds?</p>
            </div>
            <div className="paper yellow stack">
              <h3>Practice question</h3>
              <p>{questions[question]}</p>
              <Btn color="white" onClick={() => Q((question + 1 + Math.floor(Math.random() * 3)) % 4)}>
                Another question
              </Btn>
            </div>
          </div>
          <div className="row small">
            {profile && <Btn to={brief(t)}>View full topic</Btn>}
            <Btn to="#checklist" color="mint">
              Presentation checklist
            </Btn>
            <Btn to="/rules" color="white">
              Read competition rules
            </Btn>
            {p && (
              <>
                {[false, true].map((id) => (
                  <Btn
                    color="white"
                    key={String(id)}
                    onClick={() =>
                      saveCard(p, t, cfg, id).catch(() =>
                        toast('Unable to download. Retry after the image loads.'),
                      )
                    }
                  >
                    <Download />
                    Download {id ? 'researcher ID' : 'my assignment'}
                  </Btn>
                ))}
                <Btn
                  href={whatsapp(
                    p.name +
                      ' · ' +
                      cfg.title +
                      ' ' +
                      cfg.year +
                      '\n' +
                      t.title +
                      '\n' +
                      location.origin +
                      brief(t),
                  )}
                  color="mint"
                >
                  Share on WhatsApp
                </Btn>
              </>
            )}
          </div>
          <Checklist id={p?.id} />
        </>
      )}
    </div>
  )
}
function Topics() {
  const { people, topics, toast } = useApp(),
    [surprise, S] = useState('')
  return (
    <Page
      wide
      n={8}
      title="Official Research Department"
      sub={topics.length + ' groundbreaking studies that absolutely nobody asked for.'}
    >
      <div className="grid">
        {topics.map((t) => {
          const p = people.find((p) => p.topic === t.id)
          return (
            <article key={t.id} className={'paper stack topicCard ' + t.color}>
              <div className="row between">
                <strong>TOPIC {pad(t.id)}</strong>
                <span className="tag">{p?.name || 'Unassigned'}</span>
              </div>
              <button
                aria-label={'Inspect topic ' + t.id}
                onClick={() => {
                  S(t.id)
                  if (t.id === 5) toast('🦖 The ancestors are listening.')
                  else if (t.id === 10) toast('Crack! Breakfast is served.')
                  else toast(t.question)
                  setTimeout(() => S(''), 2400)
                }}
                className={surprise === t.id ? 'wobble' : ''}
              >
                <Art t={t} />
              </button>
              <h3>{t.title}</h3>
              <Btn to={brief(t)} color="white">
                View research brief <ArrowRight />
              </Btn>
            </article>
          )
        })}
      </div>
    </Page>
  )
}
export function Judges() {
  const { panel, list } = useApp(),
    host = list.find((p) => p.role === 'host')
  return (
    <div className="stack">
      <div className="three">
        {panel.map((j, i) => (
          <article key={j.id} className={'paper stack ' + ['yellow', 'pink', 'lavender'][i]}>
            <div className="row between">
              <b>JUDGE {pad(i + 1)}</b>
              <span className="tag">{j.criteria.length * 10} marks</span>
            </div>
            <Avatar p={j} n={[13, 14, 15][i]} />
            <h3>{j.name}</h3>
            <b>{j.title}</b>
            <h4>{j.category}</h4>
            {j.hidden ? (
              'Identity classified until further notice.'
            ) : (
              <>
                {j.bio && <p>{j.bio}</p>}
                <q>{j.quote}</q>
              </>
            )}
            <details>
              <summary>Marking criteria</summary>
              {j.criteria.map((c) => (
                <p key={c}>{c} · 10</p>
              ))}
            </details>
          </article>
        ))}
      </div>
      {host && (
        <div className="paper row">
          <Avatar p={host} n={14} />
          <h3>Hosted by {host.name}</h3>
          {host.bio}
        </div>
      )}
    </div>
  )
}
export function Notices() {
  const { posts, cfg } = useApp()
  return !posts.length ? (
    <Empty>Suspiciously quiet around here.</Empty>
  ) : (
    <div className="grid">
      {posts.map((a) => (
        <article key={a.id} className={'paper stack ' + a.color}>
          {a.pinned && (
            <strong>
              <Pin /> Pinned
            </strong>
          )}
          <h3>{a.title}</h3>
          <p className="preserve">{a.body}</p>
        </article>
      ))}
    </div>
  )
}
export function EventInfo() {
  const { cfg: c } = useApp()
  return (
    <div className="four">
      {[
        ['Event date', when(c.startAt, c.zone), 15, 'yellow'],
        ['Event time', when(c.startAt, c.zone, 'time'), 7, 'pink'],
        ['Venue', c.venue || 'Location classified', 16, 'mint'],
        ['Dress code', c.dress, 4, 'lavender'],
      ].map(([name, v, n, color], i) => (
        <Link key={name} to={i < 2 ? '/schedule' : '/venue'} className={'paper stack ' + color}>
          <Art n={n} />
          <h3>{name}</h3>
          <b>{v}</b>
          {i === 3 && <small>Dress like you have a PhD. Nobody will check.</small>}
        </Link>
      ))}
    </div>
  )
}
function Venue() {
  const { cfg: c, toast } = useApp(),
    place = encodeURIComponent(c.address || c.venue)
  function calendar() {
    const date = (n) =>
      new Date(n)
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d+Z/, 'Z')
    const clean = (s) => s.replace(/[\r\n]/g, ' ').replace(/([,;\\])/g, '\\$1')
    download(
      'trust-me-bro.ics',
      new Blob(
        [
          [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//TMB//Family//EN',
            'BEGIN:VEVENT',
            'UID:tmb' + c.year + '@family',
            'DTSTAMP:' + date(Date.now()),
            'DTSTART:' + date(c.startAt),
            ...(c.endAt ? ['DTEND:' + date(c.endAt)] : []),
            'SUMMARY:' + clean(c.title),
            'LOCATION:' + clean(c.address || c.venue),
            'END:VEVENT',
            'END:VCALENDAR',
          ].join('\r\n'),
        ],
        { type: 'text/calendar' },
      ),
    )
  }
  return (
    <Page
      wide
      title="Where the Nonsense Happens"
      n={1}
      sub={c.venue || 'Location currently classified by the organising committee.'}
    >
      <div className="stack">
        <EventInfo />
        <div className="paper stack">
          {c.photo && <img src={assets(c.photo)} alt="Venue" />}
          <h3>{c.address || 'Exact address pending'}</h3>
          <p>
            {c.zone} {c.endAt && ' · Estimated finish ' + when(c.endAt, c.zone, 'time')}
          </p>
          <p>{c.parking}</p>
          <p>{c.arrival}</p>
          <div className="row">
            {c.startAt && (
              <Btn onClick={calendar}>
                <CalendarPlus />
                Add to calendar
              </Btn>
            )}
            {place && (
              <>
                <Btn color="mint" href={c.maps || 'https://www.google.com/maps/search/?api=1&query=' + place}>
                  Google Maps
                </Btn>
                <Btn color="white" href={c.waze || 'https://www.waze.com/ul?q=' + place}>
                  Waze
                </Btn>
                <Btn
                  color="white"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(c.address || c.venue)
                      toast('Copied')
                    } catch {
                      prompt('Copy address', c.address || c.venue)
                    }
                  }}
                >
                  Copy address
                </Btn>
              </>
            )}
          </div>
        </div>
      </div>
    </Page>
  )
}
function Schedule() {
  const { cfg, live, people, person, topic } = useApp(),
    p = person(live.current)
  return (
    <Page title="Conference schedule" sub={when(cfg.startAt, cfg.zone) + ' · ' + cfg.zone}>
      <div className="stack">
        <div className="paper mint stack">
          <h3>
            {live.scene} {p && ' · ' + p.name}
          </h3>
          {p && topic(p.topic)?.title}
          <p>Completed · {live.done.map((x) => person(x)?.name).join(', ') || 'None yet'}</p>
          <p>
            Awaiting the wheel ·{' '}
            {people
              .filter((p) => !live.done.includes(p.id) && p.id !== live.current)
              .map((p) => p.name)
              .join(', ') || 'Nobody'}
          </p>
          <Btn to="/live">Join live</Btn>
        </div>
        {lines(cfg.schedule).map((x, i) => (
          <div key={i} className="row paper">
            <span className="tag">{pad(i + 1)}</span>
            <b>{x}</b>
          </div>
        ))}
        <Btn to="/venue">View event details</Btn>
      </div>
    </Page>
  )
}
export function Results({ boardOnly = false }) {
  const { results, person, topic } = useApp()
  useEffect(() => {
    if (results && !boardOnly) celebrate()
  }, [!!results])
  if (!results)
    return (
      <Page
        title="Results Are Highly Classified"
        sub="Our judges are currently pretending to calculate everything."
        n={5}
      >
        <div className="paper yellow center stack">
          <button onClick={celebrate} aria-label="Celebrate">
            <Art n={12} />
          </button>
          <h2>
            <Lock /> Sealed by the council
          </h2>
          <Countdown mini />
        </div>
      </Page>
    )
  const board = (
    <div className="stack">
      {results.board.map((r, i) => {
        const p = person(r.id)
        return (
          <div key={r.id} className={'paper row between ' + (['yellow', 'mint', 'pink'][i] || 'white')}>
            <Avatar p={p} />
            <div>
              <h3>
                {!r.dq && i + 1 + '. '}
                {p?.name}
              </h3>
              <p>{topic(p?.topic)?.title}</p>
              {r.points && (
                <p>
                  {r.points.join(' + ')} − {r.deduction}
                </p>
              )}
            </div>
            <h3>{r.dq ? 'Unranked' : r.score + ' / 100'}</h3>
          </div>
        )
      })}
    </div>
  )
  if (boardOnly) return board
  return (
    <Page title="Master of Nonsense" n={4}>
      <div className="stack">
        <div className="podium">
          {[1, 0, 2].map((i) => {
            let result = results.board[i],
              p = person(result?.id)
            return p && !result.dq ? (
              <div key={i}>
                <Avatar p={p} />
                <h3>{p.name}</h3>
                <b>{result.score} / 100</b>
                <strong className={['yellow', 'mint', 'pink'][i]}>{i + 1}</strong>
              </div>
            ) : null
          })}
        </div>
        <h2>Final leaderboard</h2>
        {board}
        <h2>Awards</h2>
        {results.awards.map((a, i) => (
          <div key={i} className="paper row">
            <Star fill="gold" />
            <b>{a.name}</b>
            {a.ids.map((x) => person(x)?.name).join(', ')}
          </div>
        ))}
      </div>
    </Page>
  )
}
export function Pages() {
  const { path, person, topic, cfg, people, me } = useApp()
  const [, section, id] = path.split('/'),
    p = section === 'participants' ? person(id) : people.find((p) => p.topic === parseInt(id)),
    t = topic(section === 'participants' ? p?.topic : parseInt(id))
  if (section === 'find') return <Directory key="find" find />
  if (section === 'participants' && !id) return <Directory key="directory" />
  if (section === 'topics' && !id) return <Topics />
  if ((section === 'participants' && p) || (section === 'topics' && t))
    return (
      <Page title={section === 'topics' ? 'Classified research brief' : 'Research assignment'} n={8}>
        <Assignment p={p} t={t} profile={section === 'participants'} />
      </Page>
    )
  if (section === 'judges')
    return (
      <Page
        wide
        title="The Supreme Council of Questionable Intelligence"
        n={2}
        sub="Three judges. One hundred marks. Absolutely no mercy."
      >
        <Judges />
      </Page>
    )
  if (section === 'announcements')
    return (
      <Page title="Official announcements" n={7}>
        <Notices />
      </Page>
    )
  if (section === 'schedule') return <Schedule />
  if (section === 'venue') return <Venue />
  if (section === 'resources') return <Tools />
  if (section === 'results') return <Results />
  if (section === 'faq')
    return (
      <Page title="Frequently asked questions" n={2}>
        <Accordion items={faq} />
      </Page>
    )
  if (section === 'rules')
    return (
      <Page title="Official rulebook" sub="3–5 minutes to present. 2–3 minutes for Q&A." n={6}>
        <div className="stack">
          <div className="paper yellow">
            <span>THE GOLDEN RULE</span>
            <h2>Never admit that your argument is nonsense.</h2>
          </div>
          <Accordion items={lines(cfg.rules).map((r) => r.split('|'))} />
          <Checklist />
          <Btn to="/scoring">Marking and penalties</Btn>
        </div>
      </Page>
    )
  if (section === 'scoring')
    return (
      <Page
        wide
        title="How the judges score"
        n={8}
        sub="Three categories. 100 marks. Zero scientific credibility."
      >
        <div className="stack">
          <div className="chart">
            <b className="yellow">Creativity 30%</b>
            <b className="pink">Humour 30%</b>
            <b className="lavender">Persuasion 40%</b>
          </div>
          <Judges />
          <div className="paper stack">
            <h3>Marking scale</h3>
            <p>0 Absent · 1–4 Weak · 5–6 Fair · 7–8 Strong · 9–10 Outstanding</p>
            <h3>Penalties</h3>
            {penalties.map(([k, n]) => (
              <p key={k}>
                {k} · −{n}
              </p>
            ))}
            <b>Unauthorised topic changes or serious misconduct mean disqualification.</b>
          </div>
          <ScoreCalc />
          <div className="paper mint">
            <h2>The Final Defence</h2>
            <p>
              First-place tie? One surprise topic. 60 seconds to prepare and 60 seconds each to defend. No
              slides, phones or help. Waiting presenters stay out of earshot. Each judge chooses one
              presenter. Most votes wins. Still tied? Repeat with a fresh topic.
            </p>
          </div>
        </div>
      </Page>
    )
  return (
    <Page title="Research not found" n={2}>
      <Find />
    </Page>
  )
}
