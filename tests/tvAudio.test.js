import test from 'node:test'
import assert from 'node:assert/strict'
import { soundFrame, nextEffect } from '../client/tvAudio.js'

const frame = (scene, props = {}, now = 10000, submitted = false) =>
  soundFrame({ scene, current: 'A', ...props }, now, submitted)

test('music is limited to downtime and voting, with a quiet stage', () => {
  for (const scene of ['Pair', 'Welcome', 'Lobby', 'Opening', 'Break', 'Thank you'])
    assert.equal(frame(scene).music, 'lobby')
  for (const scene of ['Judging', 'Ratings', 'People’s Choice'])
    assert.equal(frame(scene).music, 'deliberation')
  for (const scene of ['Presentation', 'Q&A', 'Final Defence', 'Awards', 'Presenter']) {
    const f = frame(scene, { reactions: 'On' })
    assert.equal(f.music, null)
    assert.equal(f.crowd, false)
  }
  assert.equal(frame('Lobby', { reactions: 'On' }).crowd, true)
  assert.equal(frame('Lobby', { reactions: 'Paused' }).crowd, false)
})

test('wheel seeks on late join and celebrates once on completion or skip', () => {
  const spin = (now) => frame('Wheel', { spinEnd: 18000 }, now)
  const start = spin(10000),
    late = spin(16300),
    done = spin(18001),
    reveal = frame('Presenter')
  assert.equal(nextEffect(null, late), 'wheel')
  assert.equal(late.elapsed, 6.3)
  assert.equal(nextEffect(start, late), undefined)
  assert.equal(nextEffect(late, done), 'winner')
  assert.equal(nextEffect(late, reveal), 'winner')
  assert.equal(nextEffect(done, reveal), undefined)
  assert.equal(nextEffect(null, done), undefined)
  assert.equal(nextEffect(soundFrame(null, 0), done), undefined)
})

test('each award gets a new countdown. Snapshots and refreshes stay quiet', () => {
  const award = (time, now) => frame('Awards', { revealed: [{ time }] }, now)
  const a = award(10000, 11750),
    b = award(10000, 13000)
  assert.equal(nextEffect(null, a), 'drumroll')
  assert.equal(a.elapsed, 1.75)
  assert.equal(nextEffect(a, b), 'winner')
  assert.equal(nextEffect(b, award(10000, 13450)), undefined)
  assert.equal(nextEffect(null, b), undefined)
  assert.equal(nextEffect(b, award(14500, 14505)), 'drumroll')
})

test('clock bells have no repeats during pauses, slide changes or videos', () => {
  const at = (left, props = {}) =>
    frame('Presentation', {
      clock: { seconds: 300, start: 10000, elapsed: (300 - left) * 1000 },
      ...props,
    })
  assert.equal(nextEffect(at(61), at(60)), 'bell')
  assert.equal(nextEffect(at(60), at(60, { slide: 2 })), undefined)
  assert.equal(nextEffect(at(1), at(0)), 'bell')
  assert.equal(nextEffect(at(0), at(-1)), undefined)
  assert.equal(nextEffect(at(1), at(0, { video: 'clip' })), undefined)
  assert.equal(nextEffect(at(1, { video: 'clip' }), at(0, { video: 'clip' })), undefined)
  assert.equal(nextEffect(at(1), at(0, { clock: { seconds: 300, start: null, elapsed: 300000 } })), undefined)
  assert.equal(frame('Break', { clock: { seconds: 300, start: null, elapsed: 500 } }).music, null)
})

test('judges and audience hear one cue per change on the TV', () => {
  const done = frame('Judging', {}, 11000, true)
  assert.equal(nextEffect(frame('Presentation'), frame('Q&A')), 'question')
  assert.equal(nextEffect(frame('Judging'), done), 'bell')
  assert.equal(nextEffect(done, done), undefined)
  assert.equal(nextEffect(done, frame('Ratings')), 'ready')
  const play = frame('Game', { game: { id: 1, open: true } })
  assert.equal(nextEffect(done, play), 'ready')
  assert.equal(nextEffect(play, frame('Game', { game: { id: 1, open: false } })), 'applause')
})
