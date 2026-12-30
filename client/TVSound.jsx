import React, { useEffect, useRef, useState } from 'react'
import { Play, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react'
import { useApp } from './ui'
import { createTVAudio, soundFrame } from './tvAudio'
import './tvSound.css'

const preferences = 'tmb-tv-volumes'
function volumes() {
  try {
    const saved = JSON.parse(localStorage.getItem(preferences))
    if ([saved.music, saved.effects].every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) return saved
  } catch {}
  return { music: 40, effects: 70 }
}

export default function TVSound({ paired, cursor, now }) {
  const { live, panel, submitted } = useApp()
  const [state, setState] = useState('off')
  const [mix, setMix] = useState(volumes)
  const [open, setOpen] = useState(false)
  const mixer = useRef(null),
    controls = useRef(null),
    settings = useRef(null)
  const on = state === 'on'
  const loading = state === 'loading'
  const prompt = !paired || (['Welcome', 'Lobby'].includes(live.scene) && !on)
  const marksIn = paired && panel.length > 0 && submitted.length === panel.length

  async function toggle() {
    if (loading) return
    if (on) {
      mixer.current.stop()
      setState('muted')
      return
    }
    setState('loading')
    let sound
    try {
      sound = mixer.current
      if (sound) await sound.resume()
      else {
        sound = mixer.current = createTVAudio()
        await sound.load()
      }
      if (sound === mixer.current) setState('on')
    } catch {
      if (sound !== mixer.current && sound) return
      mixer.current?.close()
      mixer.current = null
      setState('error')
    }
  }

  useEffect(
    () => () => {
      mixer.current?.close()
      mixer.current = null
    },
    [],
  )
  useEffect(() => {
    if (on) mixer.current.volume(mix.music, mix.effects)
  }, [mix, on])
  useEffect(() => {
    if (on) mixer.current.update(soundFrame(paired ? live : null, now, marksIn))
  }, [live, paired, now, marksIn, on])
  useEffect(() => {
    if (!on || !paired) return
    const cheer = (e) => mixer.current?.cheer(e.detail)
    addEventListener('burst', cheer)
    return () => removeEventListener('burst', cheer)
  }, [on, paired])
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape' && open) {
        setOpen(false)
        settings.current.focus()
      }
      if (
        e.key.toLowerCase() === 'm' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        e.target.tagName !== 'VIDEO'
      ) {
        e.preventDefault()
        toggle()
      }
    }
    function dismiss(e) {
      if (!controls.current.contains(e.target)) setOpen(false)
    }
    addEventListener('keydown', key)
    addEventListener('pointerdown', dismiss)
    addEventListener('focusin', dismiss)
    return () => {
      removeEventListener('keydown', key)
      removeEventListener('pointerdown', dismiss)
      removeEventListener('focusin', dismiss)
    }
  }, [open, state])

  function slider(key, label) {
    return (
      <label>
        <span>
          {label}
          <b>{mix[key]}%</b>
        </span>
        <input
          type="range"
          aria-label={label}
          aria-valuetext={mix[key] + '%'}
          min="0"
          max="100"
          value={mix[key]}
          onChange={(e) => {
            const levels = { ...mix, [key]: Number(e.target.value) }
            setMix(levels)
            try {
              localStorage.setItem(preferences, JSON.stringify(levels))
            } catch {}
          }}
        />
      </label>
    )
  }
  const title = {
    off: 'Enable sound',
    loading: 'Loading…',
    error: 'Retry sound',
    on: 'Sound on',
    muted: 'Unmute',
  }[state]
  return (
    <div
      ref={controls}
      className={
        'tvSound' + (paired ? ' paired' : '') + (!open && !cursor && !prompt && !loading ? ' asleep' : '')
      }
    >
      <button
        className={on ? 'enabled' : ''}
        aria-label={on ? 'Mute sound' : title}
        aria-keyshortcuts="M"
        title={on ? 'Mute sound (M)' : 'Turn on TV sound (M)'}
        disabled={loading}
        onClick={toggle}
      >
        {on ? <Volume2 size={21} /> : <VolumeX size={21} />} {title}
      </button>
      <button
        ref={settings}
        aria-label="Sound settings"
        title="Sound settings"
        aria-controls="tv-mix"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SlidersHorizontal size={21} />
      </button>
      {open && (
        <section id="tv-mix" aria-label="TV sound settings">
          <div>
            <h3>TV sound</h3>
            <button
              aria-label="Close sound settings"
              onClick={() => {
                setOpen(false)
                settings.current.focus()
              }}
            >
              <X size={21} />
            </button>
          </div>
          {slider('music', 'Music')}
          {slider('effects', 'Effects')}
          <div>
            <button className="testCue" disabled={!on || !mix.effects} onClick={() => mixer.current.test()}>
              <Play size={15} fill="currentColor" /> Test effect
            </button>
            <small>
              <kbd>M</kbd> {on ? 'Mute' : 'Sound on'}
            </small>
          </div>
        </section>
      )}
    </div>
  )
}
