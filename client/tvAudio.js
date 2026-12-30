const levels = {
  lobby: 0.65,
  deliberation: 0.6,
  wheel: 0.8,
  drumroll: 0.86,
  winner: 0.7,
  applause: 0.92,
  bell: 0.68,
  ready: 0.48,
  question: 0.48,
}

export function remaining(c, now) {
  return c.seconds - Math.floor((c.elapsed + (c.start ? now - c.start : 0)) / 1000)
}

// Identify the moment on screen, independent of polling, slide changes and reaction counts.
export function soundFrame(live, now, marksIn) {
  const { scene, current, clock, spinEnd, revealed, game, video } = live || { scene: 'Pair' }
  const award = scene === 'Awards' && revealed?.at(-1)
  let phase = scene,
    id = current,
    elapsed = 0
  if (scene === 'Wheel') {
    if (now >= spinEnd) phase = 'Presenter'
    else {
      id = spinEnd
      elapsed = 8000 - (spinEnd - now)
    }
  } else if (award) {
    id = award.time
    elapsed = now - award.time
    phase = elapsed < 3000 ? 'Countdown' : 'Winner'
  } else if (scene === 'Game') {
    id = game.id
    if (!game.open) phase = 'Game results'
  }
  const paused = clock && !clock.start
  const party = [
    'Pair',
    'Welcome',
    'Lobby',
    'Opening',
    'Break',
    'Game',
    'Game results',
    'Thank you',
  ].includes(phase)
  const voting = ['Judging', 'Ratings', 'People’s Choice'].includes(phase)
  const music = paused || video ? null : party ? 'lobby' : voting ? 'deliberation' : null
  return {
    key: phase + '/' + (id || ''),
    phase,
    music,
    elapsed: Math.max(0, elapsed) / 1000,
    left: clock && !video ? remaining(clock, now) : null,
    running: Boolean(clock?.start && !video),
    marksIn,
    paused: !!paused,
    crowd: party && !paused && ['On', 'Reduced'].includes(live?.reactions),
  }
}

export function nextEffect(prev, frame) {
  const { phase, left, running, marksIn, paused } = frame
  if (paused) return
  if (prev?.key !== frame.key) {
    // Join a spin or countdown in progress, but never replay a finished reveal on reload.
    if (phase === 'Wheel') return 'wheel'
    if (phase === 'Countdown') return 'drumroll'
    if (!prev || prev.phase === 'Pair') return
    if (prev.phase === 'Break' && ['Presenter', 'Q&A', 'Ratings'].includes(phase)) return
    if (phase === 'Presenter' && prev.phase !== 'Presentation') return 'winner'
    if (phase === 'Winner' && prev.phase === 'Countdown') return 'winner'
    if (['Opening', 'Thank you', 'Game results'].includes(phase)) return 'applause'
    if (phase === 'Q&A') return 'question'
    if (['Ratings', 'People’s Choice', 'Game'].includes(phase)) return 'ready'
    return
  }
  if (running && prev.running && ((prev.left > 60 && left === 60) || (prev.left > 0 && left === 0)))
    return 'bell'
  if (marksIn && !prev.marksIn && ['Judging', 'Ratings'].includes(phase)) return 'bell'
}

// One context per TV. Only construct it from a user gesture.
export function createTVAudio() {
  const ctx = new AudioContext()
  const abort = new AbortController()
  const buffers = {}
  const positions = {}
  const music = ctx.createGain(),
    effects = ctx.createGain()
  music.gain.value = effects.gain.value = 0
  music.connect(ctx.destination)
  effects.connect(ctx.destination)
  let track,
    effect,
    previous,
    lastCheer = 0

  function play(name, offset = 0, loop = false) {
    const source = ctx.createBufferSource()
    const gain = ctx.createGain()
    source.buffer = buffers[name]
    source.loop = loop
    source.connect(gain).connect(loop ? music : effects)
    gain.gain.setValueAtTime(loop ? 0 : levels[name], ctx.currentTime)
    if (loop) gain.gain.linearRampToValueAtTime(levels[name], ctx.currentTime + 0.6)
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
    }
    source.start(0, offset)
    return { name, source, gain, started: ctx.currentTime - offset }
  }
  function fade(sound, seconds) {
    if (!sound) return
    const t = ctx.currentTime
    const volume = sound.gain.gain
    const level = volume.value
    volume.cancelScheduledValues(t)
    volume.setValueAtTime(level, t)
    volume.linearRampToValueAtTime(0, t + seconds)
    sound.source.stop(t + seconds)
  }
  function cue(name, offset) {
    fade(effect, 0.035)
    effect = play(name, offset)
    if (name === 'applause') lastCheer = Date.now()
  }
  // Continue each loop where it left off between rounds.
  function changeMusic(name) {
    if (track) {
      positions[track.name] = (ctx.currentTime - track.started) % track.source.buffer.duration
      fade(track, name ? 0.45 : 0.12)
    }
    track = name ? play(name, positions[name], true) : null
  }
  function stop() {
    changeMusic(null)
    fade(effect, 0.035)
    previous = effect = null
  }
  return {
    async load() {
      await Promise.all([
        ctx.resume(),
        ...Object.keys(levels).map(async (name) => {
          const response = await fetch('/audio/' + name + '.mp3', { signal: abort.signal })
          if (!response.ok) throw new Error('Audio unavailable')
          buffers[name] = await ctx.decodeAudioData(await response.arrayBuffer())
        }),
      ])
    },
    volume(m, fx) {
      music.gain.setTargetAtTime(m / 100, ctx.currentTime, 0.015)
      effects.gain.setTargetAtTime(fx / 100, ctx.currentTime, 0.015)
    },
    update(frame) {
      if ((track?.name ?? null) !== frame.music) changeMusic(frame.music)
      const name = nextEffect(previous, frame)
      if (name) cue(name, ['wheel', 'drumroll'].includes(name) ? frame.elapsed : 0)
      else if (previous?.key !== frame.key || frame.paused) {
        fade(effect, 0.05)
        effect = null
      }
      previous = frame
    },
    cheer({ peak, bursts }) {
      if (previous?.crowd && Date.now() - lastCheer > 15000 && (peak || bursts.some((b) => b.level === 4)))
        cue('applause')
    },
    test: () => cue('ready'),
    resume: () => ctx.resume(),
    stop,
    close() {
      abort.abort()
      ctx.close()
    },
  }
}
