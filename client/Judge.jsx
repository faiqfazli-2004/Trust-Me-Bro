import './live.css'
import React, { useState, useEffect, useRef } from 'react'
import { useApp, Page, Field, Btn, Empty, Avatar } from './ui'
import { readLocal, writeLocal } from './device'
export function Sheet({ p, j, existing, admin = false }) {
  const { live, act, request, toast, refresh } = useApp()
  const key = 'draft-' + p.id + '-' + j.id + (live.runId ? '-' + live.runId : '')
  const saved = !admin && readLocal(key)
  const draft =
    Array.isArray(saved?.scores) &&
    saved.scores.length === j.criteria.length &&
    saved.scores.every((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 10)) &&
    typeof saved.comment === 'string'
      ? saved
      : null
  const [scores, S] = useState(existing?.scores || j.criteria.map(() => null)),
    [comment, C] = useState(existing?.comment || ''),
    [dirty, D] = useState(false),
    [status, E] = useState(''),
    [busy, B] = useState(false)
  const locked = existing?.confirmed === 1
  const total = scores.reduce((a, b) => a + (b ?? 0), 0),
    pending = scores.includes(null)
  const saving = useRef(false)
  async function save(confirmed = false) {
    if (saving.current || (confirmed && !confirm('Submit ' + total + ' marks for ' + p.name + '?'))) return
    let data = { person: p.id, judge: j.id, scores, comment, confirmed }
    saving.current = true
    B(true)
    try {
      await request('score', data)
      if (!admin) writeLocal(key, null)
      D(false)
      try {
        await refresh()
        E(confirmed ? 'Submitted' : 'Draft saved')
      } catch {
        E('Saved on the server. Reconnect to see the updated sheet.')
      }
    } catch (e) {
      E(e.message)
      toast(e.message)
    } finally {
      saving.current = false
      B(false)
    }
  }
  useEffect(() => {
    if (!dirty || admin || locked) return
    writeLocal(key, { scores, comment, changed: Date.now() })
    let timer = setTimeout(() => save(), 800)
    return () => clearTimeout(timer)
  }, [dirty, scores, comment, locked])
  return (
    <div className="paper stack">
      <div className="row between">
        <h3>{j.category}</h3>
        <span className="tag">
          {total} / {j.criteria.length * 10}
        </span>
      </div>
      {draft && !dirty && !locked && draft.changed > (existing?.changed || 0) && (
        <Btn
          onClick={() => {
            S(draft.scores)
            C(draft.comment)
            D(true)
          }}
        >
          Restore local draft
        </Btn>
      )}
      {j.criteria.map((c, i) => {
        const qa = j.id === 'JDG-003' && i === 3 && !admin && !live.qa
        return (
          <div key={i} className="stack">
            <b>
              {c} · {scores[i] ?? '—'}/10 {qa && '· Pending Q&A'}
            </b>
            {!locked && !qa && (
              <div className="scale">
                {Array.from({ length: 11 }, (_, v) => (
                  <button
                    key={v}
                    aria-pressed={scores[i] === v}
                    disabled={busy}
                    className={scores[i] === v ? 'yellow' : 'white'}
                    onClick={() => {
                      S(scores.map((n, k) => (k === i ? v : n)))
                      D(true)
                      E('')
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
      <p>0 Absent · 1–4 Weak · 5–6 Fair · 7–8 Strong · 9–10 Outstanding</p>
      {locked ? (
        <>
          <b>✓ Submitted</b>
          {comment}
          {admin && (
            <Btn
              disabled={busy}
              onClick={() => {
                if (confirm('Reopen and clear result approval?')) save(false)
              }}
            >
              Reopen sheet
            </Btn>
          )}
        </>
      ) : (
        <>
          <Field
            label="Optional comment"
            type="textarea"
            maxLength={1200}
            disabled={busy}
            value={comment}
            onChange={(v) => {
              C(v)
              D(true)
            }}
          />
          {pending && <p>Select a mark for each criterion.</p>}
          <div className="row">
            <Btn disabled={busy} color="white" onClick={() => save()}>
              Save draft
            </Btn>
            <Btn
              disabled={busy || pending || (!admin && !['Ratings', 'Judging'].includes(live.scene))}
              onClick={() => save(true)}
            >
              Submit marks
            </Btn>
          </div>
          <small role="status">
            {busy ? 'Saving…' : status || (!admin ? 'Final submission opens during judging.' : '')}
          </small>
        </>
      )}
    </div>
  )
}
export default function Judge() {
  const { person, topic, sheets, me, live, people, voted, act } = useApp(),
    j = person(me.id),
    p = person(live.current),
    sheet = sheets.find((s) => s.person === p?.id)
  return (
    <Page title={'Judge ' + j.name} sub={j.category + ' · ' + j.criteria.length * 10 + ' marks'} n={8}>
      <div className="stack">
        {live.scene === 'Final Defence' ? (
          <div className="paper stack">
            <h2>{live.surprise}</h2>
            {voted.tie
              ? 'Vote recorded.'
              : live.tied.map((id) => (
                  <Btn
                    key={id}
                    onClick={() =>
                      confirm('Vote for ' + person(id).name + '?') &&
                      act('vote', { type: 'tie', round: live.tie, value: id })
                    }
                  >
                    {person(id).name}
                  </Btn>
                ))}
          </div>
        ) : p ? (
          <>
            <div className="paper mint stack">
              <b>
                NOW EVALUATING · {live.done.length + 1} / {people.length} · {live.scene}
              </b>
              <div className="row">
                <Avatar p={p} />
                <h2>{p.name}</h2>
              </div>
              {topic(p.topic)?.title}
            </div>
            <Sheet key={p.id + '-' + (sheet?.confirmed || 0)} p={p} j={j} existing={sheet} />
          </>
        ) : (
          <Empty>Waiting for a researcher…</Empty>
        )}
        <h3>My previous submissions</h3>
        {sheets
          .filter((m) => m.person !== p?.id)
          .map((m) => (
            <div className="paper" key={m.person}>
              {person(m.person)?.name} · {m.confirmed ? 'Submitted' : 'Draft'} ·{' '}
              {m.scores.map((v) => v ?? '—').join(' + ')}
              <p>{m.comment}</p>
            </div>
          ))}
      </div>
    </Page>
  )
}
