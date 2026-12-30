import React, { useState, useEffect, useRef } from 'react'
import {
  useApp,
  Page,
  Btn,
  Link,
  Modal,
  Avatar,
  Field,
  Empty,
  Countdown,
  download,
  full,
  when,
  assets,
  upload,
  whatsapp,
  brief,
} from './ui'
import { Presentations } from './Dashboard'
import { Sheet } from './Judge'
import { Wheel } from './Live'
import NewGame from './NewGame'
import { Download, ClipboardCopy, ArrowRight, Plus, Lock } from 'lucide-react'
const tabs = [
  ['Overview', ''],
  ['People', 'people'],
  ['Topics', 'topics'],
  ['Accounts', 'accounts'],
  ['Presentations', 'presentations'],
  ['Host & TV', 'live'],
  ['Scores & awards', 'results'],
  ['Notices', 'announcements'],
  ['Settings', 'settings'],
  ['Files & backup', 'files'],
]
const palette = ['yellow', 'pink', 'mint', 'orange', 'lavender', 'white']
const lookup = (items) => items.map((p) => [p.id, p.name || p.title])
function Actions({ children }) {
  return <div className="row small">{children}</div>
}
function Form({ item, fields, cmd, close, after }) {
  const { act, toast } = useApp(),
    [data, D] = useState({ ...item }),
    [busy, B] = useState(false)
  const change = (k, v) => D((d) => ({ ...d, [k]: v }))
  async function photo(f) {
    if (!f) return
    B(true)
    try {
      let r = await upload('photo', 'new', f)
      change('photo', r.key)
    } catch (e) {
      toast(e.message)
    } finally {
      B(false)
    }
  }
  async function submit(e) {
    e.preventDefault()
    B(true)
    try {
      let v = { ...data }
      if (typeof v.criteria === 'string')
        v.criteria = v.criteria
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      if (await act('admin', { cmd, id: item.id, data: v }, 'Saved')) {
        close?.()
        after?.()
      }
    } finally {
      B(false)
    }
  }
  return (
    <form className="form" onSubmit={submit}>
      {fields.map((f) => {
        const [k, label, kind = 'text'] =
          typeof f === 'string' ? [f, f.charAt(0).toUpperCase() + f.slice(1)] : f
        if (k === 'photo')
          return (
            <div key={k}>
              <label>
                {label || 'Photograph'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => photo(e.target.files[0])}
                />
              </label>
              {data.photo && (
                <div className="row small">
                  <img className="art" src={assets(data.photo)} alt="Selected" />
                  <Btn color="white" onClick={() => change(k, '')}>
                    Clear image
                  </Btn>
                </div>
              )}
            </div>
          )
        return (
          <Field
            key={k}
            type={Array.isArray(kind) ? 'text' : kind}
            options={Array.isArray(kind) ? kind : undefined}
            label={label}
            value={k === 'criteria' && Array.isArray(data[k]) ? data[k].join('\n') : data[k]}
            onChange={(v) => change(k, v)}
            required={['name', 'title', 'question', 'mission', 'body', 'zone', 'year'].includes(k)}
          />
        )
      })}
      <Actions>
        <Btn type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </Btn>
        {close && (
          <Btn onClick={close} color="white">
            Cancel
          </Btn>
        )}
      </Actions>
    </form>
  )
}
function Manage({ kind }) {
  const { list, topics, act, posts, cfg, person, topic, people } = useApp()
  const rows = kind === 'person' ? list : kind === 'topic' ? topics : posts
  const [item, edit] = useState(),
    [id, select] = useState(''),
    [to, T] = useState(''),
    [draw, R] = useState(null),
    [options, O] = useState([]),
    box = useRef()
  const create = () =>
    edit(
      kind === 'person'
        ? { name: '', title: 'Researcher', status: 'Awaiting assignment', order: people.length + 1 }
        : kind === 'topic'
          ? {
              title: '',
              mission: '',
              question: '',
              department: '',
              icon: 11,
              color: 'mint',
              order: rows.length + 1,
            }
          : { title: '', body: '', color: 'yellow', pinned: false, from: '', until: '' },
    )
  const fields =
    kind === 'person'
      ? [
          'name',
          'title',
          'photo',
          ['bio', 'Biography', 'textarea'],
          'quote',
          ...(item?.role === 'judge'
            ? [
                'category',
                ['criteria', 'Marking criteria, one per line', 'textarea'],
                ['hidden', 'Hide identity', 'checkbox'],
              ]
            : item?.role === 'host'
              ? []
              : [
                  'nickname',
                  ['order', 'Directory order', 'number'],
                  ['speaking', 'Optional speaking position', 'number'],
                  [
                    'status',
                    'Preparation status',
                    ['Awaiting assignment', 'Topic Assigned', 'Preparing', 'Presentation Ready'],
                  ],
                ]),
        ]
      : kind === 'topic'
        ? [
            'title',
            'department',
            ['description', 'Description', 'textarea'],
            ['mission', 'Mission', 'textarea'],
            ['question', 'Practice question', 'textarea'],
            ['color', 'Colour', palette],
            ['icon', 'Illustration number (1–16)', 'number'],
            ['photo', 'Custom illustration'],
            ['order', 'Order', 'number'],
            ['hidden', 'Hide this topic', 'checkbox'],
          ]
        : [
            'title',
            ['body', 'Message', 'textarea'],
            ['color', 'Colour', palette],
            ['pinned', 'Pin announcement', 'checkbox'],
            ['from', 'Publish at', 'datetime-local'],
            ['until', 'Expire at', 'datetime-local'],
          ]
  function remove(item) {
    if (confirm('Remove ' + (item.name || item.title) + '?'))
      act(
        'admin',
        {
          cmd: kind === 'person' ? 'removePerson' : kind === 'topic' ? 'removeTopic' : 'removePost',
          id: item.id,
        },
        'Removed',
      )
  }
  const free = topics.filter((t) => !people.some((p) => p.topic === t.id) && !t.hidden)
  return (
    <div className="stack">
      <Actions>
        <Btn onClick={create}>
          <Plus />
          Add {kind === 'person' ? 'participant' : kind}
        </Btn>
      </Actions>
      {kind === 'topic' && (
        <div className="paper mint stack">
          <h3>{cfg.locked ? 'Assignments locked' : 'Manage assignments'}</h3>
          {cfg.locked ? (
            <>
              <p>Confirmed assignments are protected. Unlock in settings to make a correction.</p>
              <Btn to="/admin/settings">Settings</Btn>
            </>
          ) : (
            <>
              <Field
                label="Researcher"
                value={id}
                options={[['', 'Choose a researcher'], ...lookup(people)]}
                onChange={select}
              />
              <Field label="Topic" value={to} options={[['', 'Unassign'], ...lookup(topics)]} onChange={T} />
              <Btn
                disabled={!id}
                onClick={() =>
                  confirm('Change assignment? If taken, the two assignments will be swapped.') &&
                  act('admin', { cmd: 'assign', id, topic: +to || null }, 'Assignment saved')
                }
              >
                Confirm change
              </Btn>
              <details>
                <summary>Random draw for unassigned researchers</summary>
                {free.map((t) => (
                  <Field
                    key={t.id}
                    label={t.title}
                    type="checkbox"
                    value={options.includes(t.id)}
                    onChange={(v) => O(v ? [...options, t.id] : options.filter((x) => x !== t.id))}
                  />
                ))}
                <p>Leave all unchecked to include every available topic.</p>
                <Actions>
                  {['Draw for selected', 'Draw for everyone'].map((txt, i) => (
                    <Btn
                      key={i}
                      disabled={!i && !id}
                      onClick={async () => {
                        let r = await act('admin', { cmd: 'draw', id: i ? '' : id, options })
                        if (r) R({ ...r, time: Date.now() })
                      }}
                    >
                      {txt}
                    </Btn>
                  ))}
                  <Btn
                    color="white"
                    onClick={() =>
                      confirm('Undo the most recent draw?') && act('admin', { cmd: 'undo' }, 'Draw reversed')
                    }
                  >
                    Undo latest draw
                  </Btn>
                </Actions>
                {draw && (
                  <div ref={box} className="draw paper stack">
                    <Wheel
                      names={free.map((t) => String(t.id))}
                      winner={String(draw.preview[0].to)}
                      end={draw.time + 8000}
                    />
                    {draw.preview.map((x) => (
                      <b key={x.id}>
                        {person(x.id)?.name} · {topic(x.to)?.title}
                      </b>
                    ))}
                    <Actions>
                      <Btn onClick={() => full(box.current)}>Fullscreen</Btn>
                      <Btn
                        onClick={async () => {
                          if (
                            await act(
                              'admin',
                              { cmd: 'confirmDraw', preview: draw.preview },
                              'Assignments saved',
                            )
                          )
                            R(null)
                        }}
                      >
                        Confirm draw
                      </Btn>
                      <Btn color="white" onClick={() => R(null)}>
                        Cancel
                      </Btn>
                    </Actions>
                  </div>
                )}
              </details>
            </>
          )}
        </div>
      )}
      {rows.map((r) => (
        <div key={r.id} className="paper row">
          {kind === 'person' && <Avatar p={r} />}
          <div className="fill">
            <small>
              {r.id} {r.role} {r.hidden ? '· Hidden' : ''} {r.pinned ? '· Pinned' : ''}
            </small>
            <h3>{r.name || r.title}</h3>
            {r.topic
              ? topic(r.topic)?.title
              : r.body || r.category || people.find((p) => p.topic === r.id)?.name}
          </div>
          <Actions>
            {r.role === 'participant' && (
              <Btn to={'/participants/' + r.id} color="white">
                View
              </Btn>
            )}
            <Btn onClick={() => edit(r)}>Edit</Btn>
            {(!r.role || r.role === 'participant') && (
              <Btn color="pink" onClick={() => remove(r)}>
                Remove
              </Btn>
            )}
          </Actions>
        </div>
      ))}
      {item && (
        <Modal title={'Edit ' + kind} close={() => edit(null)}>
          <h2>
            {item.id ? 'Edit' : 'New'} {kind}
          </h2>
          <Form item={item} fields={fields} cmd={kind} close={() => edit(null)} />
        </Modal>
      )}
    </div>
  )
}
function Accounts() {
  const { accounts, person, topic, act, toast, cfg, passes } = useApp(),
    [fresh, F] = useState(null),
    [issuing, setIssuing] = useState(false),
    [n, N] = useState(10),
    [secret, S] = useState('')
  async function generate(cmd, id) {
    if (issuing) return
    if (cmd === 'reset' && !confirm('Replace the existing password and revoke all sessions?')) return
    setIssuing(true)
    let r = await act('security', { cmd, id })
    setIssuing(false)
    if (r?.credentials.length) {
      F(
        r.credentials.map(({ id, secret }) => {
          const p = person(id)
          return (
            'Hello ' +
            p.name +
            '!\n' +
            cfg.title +
            ' ' +
            cfg.year +
            ' · ' +
            p.role +
            '\nID ' +
            id +
            '\nPassword ' +
            secret +
            '\n' +
            (topic(p.topic)?.title || p.category || p.title) +
            '\n' +
            location.origin +
            '/login' +
            (p.topic
              ? '\nUpload your PDF or PowerPoint before the deadline, then preview and confirm your slides.'
              : '')
          )
        }),
      )
      scrollTo(0, 0)
    }
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text)
      toast('Copied')
    } catch {
      prompt('Copy these details', text)
    }
  }
  return (
    <div className="stack">
      {fresh && (
        <div className="paper yellow stack">
          <h3>One-time credentials</h3>
          <p>Save these now. Send each person only their own invitation.</p>
          <Actions>
            <Btn onClick={() => copy(fresh.join('\n\n'))}>Copy all</Btn>
            <Btn onClick={() => print()}>Print cards</Btn>
            <Btn color="white" onClick={() => F(null)}>
              Dismiss
            </Btn>
          </Actions>
          {fresh.map((s, i) => (
            <div key={i} className="paper stack">
              <p className="preserve">{s}</p>
              <Actions>
                <Btn onClick={() => copy(s)}>Copy for WhatsApp</Btn>
                <Btn
                  color="white"
                  onClick={() => {
                    copy(s)
                    window.open('https://wa.me/', '_blank', 'noopener')
                  }}
                >
                  Open WhatsApp
                </Btn>
              </Actions>
            </div>
          ))}
        </div>
      )}
      <div className="stack noPrint">
        <div className="paper stack">
          <h3>Researcher and staff access</h3>
          <p>Roles follow each official researcher, judge or host record.</p>
          <Btn disabled={issuing || accounts.every((a) => a.active)} onClick={() => generate('batch')}>
            Generate all missing logins
          </Btn>
        </div>
        {accounts.map((a) => (
          <div key={a.id} className="paper stack">
            <div>
              <b>
                {person(a.id)?.name} · {a.id}
              </b>
              <p>
                {a.disabled
                  ? 'Disabled'
                  : a.active
                    ? a.last
                      ? 'Last login ' + new Date(a.last).toLocaleString()
                      : 'Issued · not yet used'
                    : 'Not issued'}
              </p>
            </div>
            <Actions>
              <Btn disabled={issuing} onClick={() => generate('reset', a.id)}>
                {a.active ? 'Reset password' : 'Generate'}
              </Btn>
              <Btn
                color="white"
                onClick={() => act('admin', { cmd: 'revoke', id: a.id }, 'Sessions revoked')}
              >
                Revoke sessions
              </Btn>
              <Btn
                color="pink"
                onClick={() =>
                  act('admin', { cmd: a.disabled ? 'enable' : 'disable', id: a.id }, 'Account updated')
                }
              >
                {a.disabled ? 'Enable' : 'Disable'}
              </Btn>
            </Actions>
          </div>
        ))}
        <div className="paper stack">
          <h3>Audience voting passes · {passes} issued</h3>
          <p>
            Issue one per eligible guest. Researchers vote through their own accounts. Only distribute to
            verified guests.
          </p>
          <Field label="Pass count" type="number" value={n} onChange={N} />
          <Btn
            disabled={issuing}
            onClick={async () => {
              setIssuing(true)
              let r = await act('admin', { cmd: 'passes', n })
              setIssuing(false)
              if (r) {
                F(r.codes.map((c) => 'Personal voting pass · ' + c))
                scrollTo(0, 0)
              }
            }}
          >
            Generate voting passes
          </Btn>
        </div>
        <div className="paper stack">
          <Field label="New family invitation code (8+ characters)" value={secret} onChange={S} />
          <Btn
            onClick={async () => {
              if (
                confirm('Change the invitation and sign out all guests and TVs?') &&
                (await act('security', { cmd: 'family', value: secret }, 'Code changed'))
              )
                S('')
            }}
          >
            Change family code
          </Btn>
          <Btn
            color="pink"
            onClick={() =>
              confirm('Revoke family and TV sessions?') &&
              act('admin', { cmd: 'revoke', id: 'FAMILY' }, 'Revoked')
            }
          >
            Revoke family sessions
          </Btn>
        </div>
      </div>
    </div>
  )
}
function Scores() {
  const { people, person, panel, config, report, act, results, approved, live } = useApp()
  const [id, S] = useState(people[0]?.id),
    [c, C] = useState(config),
    [award, A] = useState(''),
    [winner, W] = useState('')
  const p = person(id),
    row = report.board.find((r) => r.id === id)
  const awards = [
    'Certified Genius',
    'Family Clown',
    'Future Politician',
    'Audience Favourite Performance',
    'People’s Choice',
    'Third Place',
    'Second Place',
    'Grand Champion',
  ]
  function csv() {
    const rows = [
      ['ID', 'Name', 'Creative', 'Comedy', 'Persuasion', 'Deductions', 'Total'],
      ...report.board.map((r) => [
        r.id,
        person(r.id)?.name,
        ...r.points,
        r.pen.points,
        r.pen.dq ? 'DQ' : (r.score ?? 'Pending'),
      ]),
    ]
    download(
      'results.csv',
      new Blob(
        [
          rows
            .map((r) =>
              r
                .map(
                  (x) =>
                    '"' +
                    String(x ?? '')
                      .replace(/^[=+@-]/, (m) => "'" + m)
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(','),
            )
            .join('\r\n'),
        ],
        { type: 'text/csv' },
      ),
    )
  }
  return (
    <div className="stack">
      <h2>Official scoreboard</h2>
      <p>
        Correcting scores or award settings clears approval and publication. Review again before revealing.
      </p>
      {report.board.map((r) => (
        <div className="paper row between" key={r.id}>
          <b>{person(r.id)?.name}</b>
          {r.points.map((v) => v ?? '—').join(' + ')} − {r.pen.points}
          <h3>{r.pen.dq ? 'DQ' : (r.score ?? 'Pending')}</h3>
        </div>
      ))}
      <Actions>
        <Btn onClick={csv}>Export CSV</Btn>
        <Btn color="white" onClick={() => print()}>
          Print scoreboard
        </Btn>
      </Actions>
      <div className="stack noPrint">
        <Field label="Inspect scores" value={id} options={lookup(people)} onChange={S} />
        {p && row && (
          <div key={id} className="stack">
            {panel.map((j) => (
              <details key={j.id} className="paper">
                <summary>
                  {j.name} · {j.category}
                </summary>
                <Sheet
                  key={report.sheets.find((m) => m.judge === j.id && m.person === id)?.changed}
                  admin
                  p={p}
                  j={j}
                  existing={report.sheets.find((m) => m.judge === j.id && m.person === id)}
                />
              </details>
            ))}
            <div className="paper stack">
              <h3>Penalties</h3>
              <Link className="textLink" to="/scoring">
                Review deduction rules
              </Link>
              <Form
                key={JSON.stringify(row.pen)}
                cmd="penalty"
                item={{ ...row.pen, person: id }}
                fields={[
                  ['points', 'Total marks to deduct', 'number'],
                  ['reason', 'Reason', 'textarea'],
                  ['dq', 'Disqualify', 'checkbox'],
                ]}
              />
            </div>
          </div>
        )}
        <div className="paper stack">
          <h3>Audience ratings</h3>
          {report.ratings.map((r) => (
            <p key={r.id}>
              {person(r.id)?.name} · {r.avg.toFixed(2)} / 5 · {r.n} ratings · {r.participation}%<br />1 to 5
              stars · {[1, 2, 3, 4, 5].map((v) => r.counts[v] || 0).join(' / ')}
            </p>
          ))}
          <h3>People’s Choice · Round {live.choice}</h3>
          {Object.entries(report.choice).map(([id, n]) => (
            <b key={id}>
              {person(id)?.name} · {n}
            </b>
          ))}
          <Field
            label="Manual winner after paper vote"
            options={[['', 'Use online result'], ...lookup(people)]}
            value={c.manualChoice}
            onChange={(manualChoice) => C({ ...c, manualChoice })}
          />
          <p>Tied online leaders share the award unless you run a runoff from Host & TV.</p>
          <h3>The Final Defence</h3>
          {report.tied.length > 1 && (
            <p>
              Tied ·{' '}
              {report.tied
                .map((x) => person(x)?.name + ' (' + (report.tieVotes[x] || 0) + ' votes)')
                .join(', ')}
            </p>
          )}
          <Field
            label="Private surprise topic"
            value={c.surprise}
            onChange={(surprise) => C({ ...c, surprise })}
          />
          <Field
            label="Tiebreaker winner"
            options={[['', 'Pending'], ...lookup(report.tied.map(person))]}
            value={c.tieWinner}
            onChange={(tieWinner) => C({ ...c, tieWinner })}
          />
          <h3>Award settings</h3>
          {awards.map((a) => (
            <Field
              type="checkbox"
              key={a}
              label={a}
              value={!c.disabled.includes(a)}
              onChange={(v) =>
                C({ ...c, disabled: v ? c.disabled.filter((x) => x !== a) : [...c.disabled, a] })
              }
            />
          ))}
          {c.awards.map((a, i) => (
            <div className="row" key={i}>
              {a.name} · {person(a.id)?.name}
              <Btn color="pink" onClick={() => C({ ...c, awards: c.awards.filter((x, j) => j !== i) })}>
                Remove
              </Btn>
            </div>
          ))}
          <Field label="Extra award" placeholder="Best Comeback" value={award} onChange={A} />
          <Field
            label="Recipient"
            value={winner}
            options={[['', 'Select'], ...lookup(people)]}
            onChange={W}
          />
          <Btn
            disabled={!award.trim() || !winner}
            color="white"
            onClick={() => {
              C({ ...c, awards: [...c.awards, { name: award, id: winner }] })
              A('')
            }}
          >
            Add to list
          </Btn>
          <Field
            label="Show score breakdowns on publication"
            value={c.breakdown}
            type="checkbox"
            onChange={(breakdown) => C({ ...c, breakdown })}
          />
          <Field
            label="Reveal audience averages"
            value={c.showRatings}
            type="checkbox"
            onChange={(showRatings) => C({ ...c, showRatings })}
          />
          <Btn onClick={() => act('admin', { cmd: 'config', data: c }, 'Award settings saved')}>
            Save award settings
          </Btn>
        </div>
        <div className="paper mint stack">
          <h3>Review ceremony</h3>
          {report.awards.map((a, i) => (
            <p key={i}>
              {a.name} · {a.ids.map((id) => person(id)?.name).join(', ')}
            </p>
          ))}
          <b>
            {approved
              ? 'Approved'
              : report.complete
                ? 'Ready for approval'
                : 'Finish scoring and resolve first-place ties before approval.'}
          </b>
          <Btn
            disabled={!report.complete}
            onClick={() =>
              confirm('Approve the listed results for manual reveal?') &&
              act('admin', { cmd: 'approve' }, 'Approved')
            }
          >
            Approve ceremony
          </Btn>
          <Btn
            color="white"
            disabled={!results && (!live.ended || !approved)}
            onClick={() =>
              confirm(results ? 'Hide the leaderboard?' : 'Publish all official results to the family?') &&
              act('admin', { cmd: results ? 'unpublish' : 'publish' }, 'Results updated')
            }
          >
            {results ? 'Unpublish' : 'Publish after event ends'}
          </Btn>
        </div>
      </div>
    </div>
  )
}
function Files() {
  const { resources, refresh, toast, act, logs } = useApp()
  return (
    <div className="stack">
      <div className="paper stack">
        <h3>Private resources</h3>
        <label>
          Upload a rulebook, template or marking sheet
          <input
            type="file"
            accept=".pptx,.pdf"
            onChange={async (e) => {
              try {
                if (e.target.files[0]) {
                  await upload('resource', 'new', e.target.files[0])
                  await refresh(true)
                  toast('Uploaded')
                }
              } catch (error) {
                toast(error.message)
              }
            }}
          />
        </label>
        {resources.map((f) => (
          <Actions key={f.id}>
            <Btn href={assets(f.id)}>{f.name}</Btn>
            <Btn
              color="pink"
              onClick={() => confirm('Remove this file?') && act('admin', { cmd: 'removeAsset', id: f.id })}
            >
              Remove
            </Btn>
          </Actions>
        ))}
      </div>
      <div className="paper stack">
        <h3>Emergency kit</h3>
        <p>
          Includes private database, original files, converted slides, rules, roster, blank judging sheets and
          scoreboard. Keep this archive offline and confidential.
        </p>
        <Btn href="/api/backup">Download backup</Btn>
      </div>
      <div className="paper stack">
        <h3>Activity log</h3>
        {logs.map((l) => (
          <p key={l.id}>
            {new Date(l.time).toLocaleString()} · {l.actor} · {l.action} {l.target}
          </p>
        ))}
      </div>
    </div>
  )
}
function Overview() {
  const { people, panel, topics, cfg, live, files, accounts, results, posts, status, backup, passes } =
    useApp()
  const ready = [
    ['Uploaded', people.every((p) => files.some((f) => f.owner === p.id))],
    ['Converted', files.filter((f) => f.active).length === people.length],
    [
      'Previews confirmed',
      files.filter((f) => f.active && f.status === 'Ready for presentation').length === people.length,
    ],
    ['Judges registered', panel.length === 3],
    ['All accounts activated', accounts.every((a) => a.last && !a.disabled)],
    ['TV connected', status.tv],
    ['Host in control', status.host],
    ['Current deck preloaded', status.loaded],
    ['Date announced', cfg.start],
    ['Voting passes issued', passes],
    ['Backup requested', backup],
  ]
  let n = people.filter((p) => p.topic).length
  return (
    <div className="stack">
      <div className="paper yellow stack">
        <h2>
          {live.scene} · {live.done.length}/{people.length} presented
        </h2>
        <Countdown mini />
        <p>
          {people.length} researchers · {panel.length} judges · {n} assignments · {topics.length - n} free
          topics · {people.length - n} waiting
        </p>
        <p>
          {results ? 'Results published' : 'Results private'} · {posts[0]?.title || 'No announcements'}
        </p>
        <Actions>
          <Btn to="/admin/live" color="white">
            Open controls
          </Btn>
          <Btn to="/">View site</Btn>
          <NewGame />
        </Actions>
      </div>
      <div className="paper stack">
        <h3>Event readiness check</h3>
        {ready.map(([s, v]) => (
          <b key={s}>
            {v ? '✓' : '○'} {s}
          </b>
        ))}
        <Btn to="/admin/files">Emergency backup</Btn>
      </div>
    </div>
  )
}
export default function Admin() {
  const { path, cfg, live } = useApp(),
    tab = path.split('/')[2] || ''
  const fields = [
    'title',
    'year',
    'subtitle',
    ['intro', 'Hero message', 'textarea'],
    ['ticker', 'Public ticker, one line each', 'textarea'],
    ['locked', 'Lock assignments', 'checkbox'],
    ['privateSite', 'Require invitation on home page', 'checkbox'],
    ['start', 'Event start', 'datetime-local'],
    ['end', 'Estimated finish', 'datetime-local'],
    ['deadline', 'Submission deadline', 'datetime-local'],
    ['zone', 'Time zone'],
    'venue',
    'address',
    ['photo', 'Venue image'],
    'maps',
    'waze',
    'dress',
    'arrival',
    'parking',
    ['limit', 'Upload limit in MB (1–150)', 'number'],
    ['ratingSeconds', 'Rating window in seconds', 'number'],
    ['minimumVotes', 'Minimum ratings for award', 'number'],
    ['window', 'Combo window (seconds)', 'number'],
    ['combos', 'Four combo thresholds'],
    ['rules', 'Rules, one per line · title | details', 'textarea'],
    ['schedule', 'Schedule, one per line including times', 'textarea'],
  ]
  return (
    <Page title="Organiser’s desk" n={8} eyebrow="Owner access">
      <div className="tags noPrint">
        {tabs.map(([t, u]) => (
          <Link key={u} className={tab === u ? 'active' : ''} to={'/admin' + (u ? '/' + u : '')}>
            {t}
          </Link>
        ))}
      </div>
      <div key={tab}>
        {tab === 'settings' ? (
          <div className="paper">
            <Form item={cfg} cmd="settings" fields={fields} />
          </div>
        ) : tab === 'files' ? (
          <Files />
        ) : tab === 'accounts' ? (
          <Accounts />
        ) : tab === 'presentations' ? (
          <Presentations />
        ) : tab === 'results' ? (
          <Scores key={live.runId} />
        ) : tab === 'people' ? (
          <Manage kind="person" />
        ) : tab === 'topics' ? (
          <Manage kind="topic" />
        ) : tab === 'announcements' ? (
          <Manage kind="post" />
        ) : (
          <Overview />
        )}
      </div>
    </Page>
  )
}
