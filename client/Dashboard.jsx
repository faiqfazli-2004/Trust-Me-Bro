import React, { useState, useEffect } from 'react'
import { Upload, Download, Lock, CheckCircle, ArrowRight } from 'lucide-react'
import {
  useApp,
  Btn,
  Page,
  Empty,
  Field,
  Avatar,
  Countdown,
  Modal,
  brief,
  when,
  file,
  upload,
  whatsapp,
  Link,
} from './ui'
import { Checklist, readChecklist, kit } from './Tools'
import { Assignment } from './Pages'
export const mb = (n) => (n / 1048576).toFixed(2) + ' MB'
function Clip({ p, locked }) {
  const { clips, refresh, act, toast } = useApp(),
    clip = clips.find((c) => c.owner === p.id)
  const [progress, P] = useState(null)
  async function save(f) {
    if (!f || progress !== null || (clip && !confirm('Replace the existing video?'))) return
    try {
      P(0)
      await upload('video', p.id, f, P)
      await refresh(true).then(
        () => toast('Video uploaded.'),
        () => toast('Video uploaded. Reconnect to see the preview.'),
      )
    } catch (e) {
      toast(e.message)
    } finally {
      P(null)
    }
  }
  return (
    <details>
      <summary>Optional MP4 · {clip ? clip.name : 'Animation backup'}</summary>
      <div className="stack">
        <p>
          Upload an H.264 MP4 export separately. The host can play this version using the talk timer. The TV
          starts muted.
        </p>
        {clip && (
          <>
            <video controls preload="metadata" className="slidePic" src={'/api/clip/' + clip.id} />
            <b>{mb(clip.size)}</b>
          </>
        )}
        {!locked && (
          <>
            <label>
              Upload video
              <input
                type="file"
                accept="video/mp4"
                disabled={progress !== null}
                onChange={(e) => {
                  save(e.target.files[0])
                  e.target.value = ''
                }}
              />
            </label>
            {progress !== null && <progress max={100} value={progress} />}
            {clip && (
              <Btn
                color="pink"
                onClick={() =>
                  confirm('Remove this video?') &&
                  act('file', { cmd: 'removeVideo', id: p.id }, 'Video removed')
                }
              >
                Remove video
              </Btn>
            )}
          </>
        )}
      </div>
    </details>
  )
}
export function Deck({ p }) {
  const { me, act, files, cfg, toast, refresh, topic, offset } = useApp()
  const admin = me.role === 'admin',
    a = files.filter((f) => f.owner === p.id),
    active = a.find((f) => f.active)
  const locked =
    p.lock === 'Locked' || (p.lock !== 'Open' && !!cfg.deadlineAt && cfg.deadlineAt <= Date.now() + offset)
  const [progress, P] = useState(null),
    [view, V] = useState(null),
    [chosen, F] = useState('')
  async function send(f) {
    if (!f || progress !== null) return
    if (f.size > cfg.limit * 1048576) return toast('File is over ' + cfg.limit + ' MB.')
    if (active && !confirm('Upload a new version? The existing deck stays active until conversion succeeds.'))
      return
    try {
      P(0)
      F(f.name + ' · ' + mb(f.size))
      await upload('deck', p.id, f, P)
      await refresh(true).then(
        () => toast('Processing your slides…'),
        () => toast('Slides received. Reconnect to check the preview.'),
      )
    } catch (e) {
      toast(e.message)
    } finally {
      P(null)
    }
  }
  function actOn(cmd, id, value) {
    if (
      ['remove', 'restore', 'confirm'].includes(cmd) &&
      !confirm(
        {
          remove: 'Permanently remove this version?',
          restore: 'Make this the active version?',
          confirm: 'I have checked all slides. Confirm this version for presentation?',
        }[cmd],
      )
    )
      return
    act('file', { cmd, id, value }, 'Presentation updated.')
  }
  return (
    <div className="stack small">
      <div className="row between">
        <div>
          <h3>
            {p.name} · {p.id}
          </h3>
          {topic(p.topic)?.title}
        </div>
        <span className="tag">{locked ? 'Locked' : active?.status || a[0]?.status || 'Not uploaded'}</span>
      </div>
      {admin && (
        <div className="row">
          <Field
            label="Submission access"
            value={p.lock || 'Default'}
            options={['Default', 'Locked', 'Open']}
            onChange={(v) => actOn('lock', p.id, v)}
          />
          <Btn
            color="white"
            href={whatsapp(
              'Hello ' +
                p.name +
                '! Please submit your presentation at ' +
                location.origin +
                '/dashboard/presentation',
            )}
          >
            Remind on WhatsApp
          </Btn>
        </div>
      )}
      {(!locked || admin) && !a.some((f) => f.status === 'Processing') && (
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            send(e.dataTransfer.files[0])
          }}
        >
          <span>
            <Upload /> {active ? 'Replace' : 'Upload'} presentation · PPTX or PDF · {cfg.limit} MB max
          </span>
          <input
            type="file"
            accept=".pdf,.pptx"
            disabled={progress !== null}
            onChange={(e) => {
              send(e.target.files[0])
              e.target.value = ''
            }}
          />
          {progress !== null && (
            <>
              {chosen} · {progress}%<progress value={progress} max="100" />
            </>
          )}
        </label>
      )}
      <p>
        Check every slide before confirming. Static slides can change fonts and omit transitions, video and
        audio. Export a PDF for layout issues. Keep the original for native playback.
      </p>
      <Clip p={p} locked={locked && !admin} />
      {a.map((f, i) => (
        <div key={f.id} className="stack rule">
          <div>
            <strong>
              {f.active ? 'Active · ' : ''}
              {f.name}
            </strong>
            <p>
              {f.status} · {mb(f.size)} · {f.pages || '—'} slides · {new Date(f.time).toLocaleString()}
            </p>
            {f.warning && <strong role="alert">{f.warning}</strong>}
            {f.pages && (f.pages < 5 || f.pages > 10) ? (
              <p role="alert">Outside the 5–10 slide range. Three-mark penalty.</p>
            ) : null}
          </div>
          {f.status === 'Processing' ? (
            <progress />
          ) : (
            <div className="row">
              {!!f.pages && (
                <>
                  <Btn onClick={() => V({ f, n: 1 })}>Preview</Btn>
                  <Btn color="white" href={file(f.id, 'pdf')}>
                    Download PDF
                  </Btn>
                  {f.active
                    ? f.status !== 'Ready for presentation' && (
                        <Btn color="mint" onClick={() => actOn('confirm', f.id)}>
                          Confirm slides
                        </Btn>
                      )
                    : admin && <Btn onClick={() => actOn('restore', f.id)}>Restore version</Btn>}
                </>
              )}
              <Btn href={file(f.id, 'source')} color="white">
                Original
              </Btn>
              {(!locked || admin) && (
                <>
                  {!f.pages && <Btn onClick={() => actOn('retry', f.id)}>Retry</Btn>}
                  <Btn color="pink" onClick={() => actOn('remove', f.id)}>
                    Remove
                  </Btn>
                </>
              )}
            </div>
          )}
          {!!f.active && (
            <div className="preview">
              {Array.from({ length: f.pages }, (_, i) => (
                <button key={i} onClick={() => V({ f, n: i + 1 })}>
                  <img loading="lazy" alt={'Slide ' + (i + 1)} src={file(f.id, i + 1)} />
                  {i + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      {view && (
        <Modal title="Slide preview" close={() => V(null)}>
          <div className="stack">
            <h3>
              Slide {view.n} / {view.f.pages}
            </h3>
            <img className="slidePic" src={file(view.f.id, view.n)} alt={'Slide ' + view.n} />
            <div className="row">
              <Btn disabled={view.n <= 1} onClick={() => V({ ...view, n: view.n - 1 })}>
                Previous
              </Btn>
              <Btn disabled={view.n === view.f.pages} onClick={() => V({ ...view, n: view.n + 1 })}>
                Next
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Presentations() {
  const { people, files, topic } = useApp()
  return (
    <div className="stack">
      <h2>Department of Suspicious Documents</h2>
      <div className="paper yellow">
        <h3>
          {new Set(files.map((f) => f.owner)).size} of {people.length} uploaded ·{' '}
          {files.filter((f) => f.active && f.status === 'Ready for presentation').length} ready
        </h3>
      </div>
      <div className="row">
        <Btn href="/api/backup">
          <Download />
          Backup all files
        </Btn>
        <Btn to="/admin/live">Presentation mode</Btn>
      </div>
      {people.map((p) => (
        <details className="paper" key={p.id}>
          <summary>
            {p.name} · {files.find((f) => f.owner === p.id)?.status || 'Not submitted'}
          </summary>
          <Deck p={p} />
        </details>
      ))}
    </div>
  )
}
export default function Dashboard() {
  const { path, me, person, topic, cfg, live, files } = useApp(),
    p = person(me.id),
    t = topic(p.topic),
    f = files.find((f) => f.active)
  const count = () => readChecklist(me.id).length
  const [total, T] = useState(count)
  useEffect(() => {
    let update = (e) => T(e.detail ?? count())
    addEventListener('checklist', update)
    return () => removeEventListener('checklist', update)
  }, [])
  const nav = [
    ['Dashboard', ''],
    ['Assignment', '/assignment'],
    ['Presentation', '/presentation'],
    ['Practice', '/resources#timer'],
    ['Rules', '/rules'],
    ['Scoring', '/scoring'],
    ['Notices', '/announcements'],
    ['Live', '/live'],
  ]
  let items = [
    ['Activated', true],
    ['Assigned', t],
    ['Checklist', total === kit.length],
    ['Uploaded', files.length],
    ['Processed', f],
    ['Preview confirmed', f?.status === 'Ready for presentation'],
  ]
  return (
    <Page n={0} title={'Welcome back, ' + p.name + '!'} sub={p.title} eyebrow={p.id}>
      <div className="tags">
        {nav.map(([name, url], i) => (
          <Link key={name} to={i < 3 ? '/dashboard' + url : url}>
            {name}
          </Link>
        ))}
      </div>
      {path.endsWith('assignment') ? (
        <Assignment p={p} t={t} profile />
      ) : (
        <div className="stack">
          <div className="paper mint stack">
            <h3>Submission deadline</h3>
            {cfg.deadlineAt ? (
              <>
                <p>
                  {when(cfg.deadlineAt, cfg.zone)} · {when(cfg.deadlineAt, cfg.zone, 'time')} · {cfg.zone}
                </p>
                <Countdown date={cfg.deadlineAt} mini />
              </>
            ) : (
              'Not announced.'
            )}
          </div>
          {path === '/dashboard' && (
            <div className="paper stack">
              <h3>{items.every((i) => i[1]) ? 'Ready for game night!' : 'Preparation progress'}</h3>
              <div className="row">
                {items.map(([name, v]) => (
                  <span className="tag" key={name}>
                    {v ? '✓' : '○'} {name}
                  </span>
                ))}
              </div>
              <h2>{t?.title || 'Awaiting assignment'}</h2>
              <p>
                {live.done.includes(p.id)
                  ? 'Research successfully defended.'
                  : live.current === p.id
                    ? 'You are presenting next.'
                    : 'The wheel has not decided your fate.'}
              </p>
              <Countdown mini />
              <div className="row">
                <Btn to="/dashboard/assignment">Assignment & ID</Btn>
                <Btn to="/dashboard/presentation" color="mint">
                  My presentation
                </Btn>
              </div>
            </div>
          )}
          <div className="paper">
            <Deck p={p} />
          </div>
          <Checklist />
        </div>
      )}
    </Page>
  )
}
