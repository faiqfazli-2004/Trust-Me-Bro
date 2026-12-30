import React, { useState, useRef, useEffect } from 'react'
import { Download, Maximize, Check } from 'lucide-react'
import { useApp, Page, Btn, Field, assets, full, time, nowTick } from './ui'
import { readLocal, writeLocal, rememberedResearcher } from './device'
export const kit = [
  'Title slide',
  'Introduction or problem statement',
  'Three supporting arguments',
  'One fictional scientific study',
  'One statistical graph, chart or diagram',
  'One photograph or visual clue',
  'One fictional expert quotation',
  'Conclusion or proposed solution',
]
export function checklistKey(id) {
  return 'prep-' + (id || 'guest')
}
export function readChecklist(id) {
  const items = readLocal(checklistKey(id))
  return Array.isArray(items)
    ? [...new Set(items.filter((i) => Number.isInteger(i) && i >= 0 && i < kit.length))]
    : []
}
export function Checklist({ id }) {
  const { me, toast } = useApp(),
    owner = me?.role === 'participant' ? me.id : id || rememberedResearcher()
  const [items, save] = useState(() => readChecklist(owner))
  function tick(i, v) {
    let updated = v ? [...items, i] : items.filter((x) => x !== i)
    save(updated)
    if (!writeLocal(checklistKey(owner), updated)) toast('Checklist changes will only last on this page.')
    dispatchEvent(new CustomEvent('checklist', { detail: updated.length }))
  }
  return (
    <section id="checklist" className="paper stack">
      <h3>
        Presentation checklist · {items.length}/{kit.length}
      </h3>
      <progress max={kit.length} value={items.length} />
      <p>
        Combine items on 5–10 slides. Speak for 3–5 minutes, then answer questions for 2–3 minutes. Saved only
        on this device.
      </p>
      {kit.map((item, i) => (
        <Field key={i} label={item} type="checkbox" value={items.includes(i)} onChange={(v) => tick(i, v)} />
      ))}
    </section>
  )
}
export const penalties = [
  ['Under 3 minutes', 3],
  ['Each minute started after 5', 2],
  ['Each missing checklist item', 2],
  ['Outside 5–10 slides', 3],
  ['Each admission of fabrication', 3],
  ['Help during Q&A', 5],
  ['Refusing Q&A', 10],
]
export function ScoreCalc() {
  const { panel } = useApp(),
    [values, V] = useState(Array(10).fill(0))
  let sum = values.reduce((total, v, i) => total + (i < 3 ? +v : -v * penalties[i - 3][1]), 0)
  return (
    <div className="paper stack">
      <span className="tag">Practice only · Simulation</span>
      <h2>Try your score</h2>
      <div className="three">
        {[
          ...panel.map((j) => [j.category, j.criteria.length * 10]),
          ...penalties.map(([s], i) => [s, i === 2 ? 8 : i === 1 || i === 4 ? 99 : 1]),
        ].map(([s, max], i) => (
          <Field
            key={i}
            label={s + (i < 3 ? ' / ' + max : '')}
            type={max === 1 ? 'checkbox' : 'number'}
            min={0}
            max={max}
            value={values[i]}
            onChange={(v) =>
              V(
                values.map((x, k) =>
                  i !== k ? x : v === '' ? '' : Math.min(max, Math.max(0, Math.floor(+v))),
                ),
              )
            }
          />
        ))}
      </div>
      <h2>Practice total · {Math.max(0, sum)} / 100</h2>
    </div>
  )
}
export function Timer() {
  const [qa, Q] = useState(false),
    [start, S] = useState(null),
    [elapsed, E] = useState(0),
    [sound, B] = useState(false)
  const now = nowTick(),
    box = useRef(),
    audio = useRef()
  const duration = qa ? 180 : 300,
    secs = Math.max(0, Math.floor((elapsed + (start ? now - start : 0)) / 1000))
  function reset() {
    S(null)
    E(0)
  }
  useEffect(() => {
    if (sound && secs > 0 && [duration - 60, duration].includes(secs)) {
      const a = audio.current,
        o = a.createOscillator(),
        g = a.createGain()
      g.gain.value = 0.08
      o.connect(g)
      g.connect(a.destination)
      o.start()
      o.stop(a.currentTime + 0.24)
    }
  }, [secs])
  return (
    <section
      id="timer"
      className={
        'paper stack center timer ' + (secs >= duration ? 'pink' : secs >= duration - 60 ? 'yellow' : 'mint')
      }
      ref={box}
    >
      <h3>{qa ? 'Q&A · 2–3 minutes' : 'Practice · 3–5 minutes'}</h3>
      <h2>{time(secs)}</h2>
      <strong>
        {secs >= duration
          ? 'Time’s up!'
          : secs >= duration - 60
            ? 'One minute or less left'
            : secs >= 180
              ? 'Minimum met'
              : 'Jangan gelabah. Yakin je.'}
      </strong>
      <div className="row center">
        <Btn
          onClick={() => {
            if (start) {
              E(elapsed + Date.now() - start)
              S(null)
            } else S(Date.now())
          }}
        >
          {start ? 'Pause' : elapsed ? 'Resume' : 'Start'}
        </Btn>
        <Btn color="white" onClick={reset}>
          Reset
        </Btn>
        <Btn color="white" aria-label="Fullscreen" onClick={() => full(box.current)}>
          <Maximize />
        </Btn>
        <Btn
          color="white"
          onClick={() => {
            reset()
            Q(!qa)
          }}
        >
          {qa ? 'Practice talk' : 'Q&A timer'}
        </Btn>
      </div>
      <Field
        type="checkbox"
        label="Warning sounds"
        value={sound}
        onChange={(v) => {
          if (v) audio.current ??= new AudioContext()
          B(v)
        }}
      />
    </section>
  )
}
const phrases = [
  'That information is classified.',
  'Our research is currently undergoing peer review.',
  'According to a highly confidential study…',
  'The results speak for themselves.',
  'That is an excellent question, which I have chosen to interpret differently.',
  'Further funding is required to answer that.',
]
export function Tools() {
  const { resources } = useApp(),
    [i, I] = useState(0)
  return (
    <Page title="The Research Survival Kit" n={6}>
      <div className="stack">
        <Timer />
        <Checklist />
        <div className="two">
          <div className="paper">
            <h3>Suggested slides</h3>
            <ol>
              {[
                'Title',
                'Introduction',
                'Problem statement',
                'Supporting arguments',
                'Scientific research',
                'Statistical evidence',
                'Photographic evidence',
                'Expert opinion',
                'Proposed solution',
                'Conclusion',
              ].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
          </div>
          <div className="paper pink stack">
            <h3>Professional nonsense generator</h3>
            <q>{phrases[i]}</q>
            <Btn onClick={() => I((i + 1 + Math.floor(Math.random() * 5)) % 6)}>Another phrase</Btn>
          </div>
        </div>
        <div className="paper stack">
          <h3>Official downloads</h3>
          {resources.length
            ? resources.map((a) => (
                <Btn key={a.id} href={assets(a.id)}>
                  <Download />
                  {a.name}
                </Btn>
              ))
            : 'No files from the organiser yet.'}
        </div>
        <p>
          Today’s fictional fact ·{' '}
          {
            [
              '97% of these statistics were invented yesterday.',
              'Research suggests staring at slides helps you remember what you wrote.',
              'The office printer has rejected our thesis.',
            ][Math.floor(Date.now() / 86400000) % 3]
          }
        </p>
      </div>
    </Page>
  )
}
