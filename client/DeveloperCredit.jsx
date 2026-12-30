import React, { useEffect, useRef, useState } from 'react'
import { CodeXml, Crown, RotateCcw, Star } from 'lucide-react'
import confetti from 'canvas-confetti'
import { Bro, Btn, Modal } from './ui'
import './credit.css'

function SecretAward({ close }) {
  const [recounted, recount] = useState(false)
  const canvas = useRef(null)
  useEffect(() => {
    const burst = confetti.create(canvas.current, { resize: true, disableForReducedMotion: true })
    burst({ particleCount: 60, spread: 105, origin: { y: 0.64 }, ticks: 115 })
    return () => burst.reset()
  }, [recounted])

  return (
    <Modal title="Uncle Roy’s secret award" close={close}>
      <section className="royAward">
        <canvas ref={canvas} aria-hidden="true" />
        <div className="royBanner">
          <Star size={14} fill="currentColor" aria-hidden="true" />
          Secret award
          <Star size={14} fill="currentColor" aria-hidden="true" />
        </div>
        <Bro n={4} alt="" />
        <h2>Uncle Roy</h2>
        <div className="royByline">Faiq Fazli · Software Developer</div>
        <ul aria-label="Family honours">
          <li className="mint">Best Cousin</li>
          <li className="pink">Best Son</li>
          <li className="yellow">Greatest Uncle of All Time</li>
        </ul>
        <div className="royJoke" role="status">
          {recounted ? (
            <>
              Still Uncle Roy.
              <br />I checked the code myself.
            </>
          ) : (
            <>
              Nominated by Muhammad Faiq.
              <br />
              Seconded by Uncle Roy.
            </>
          )}
        </div>
        <Btn color="white" onClick={recounted ? close : () => recount(true)}>
          {!recounted && <RotateCcw size={19} aria-hidden="true" />}
          {recounted ? 'Fair enough' : 'Demand a recount'}
        </Btn>
      </section>
    </Modal>
  )
}

export default function DeveloperCredit({ id }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  function close() {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  return (
    <>
      <button
        id={id}
        ref={trigger}
        className="developerCredit"
        type="button"
        aria-haspopup="dialog"
        title="Meet the software developer"
        onClick={() => setOpen(true)}
      >
        <CodeXml size={19} strokeWidth={2.6} aria-hidden="true" />
        Developed by <strong>Faiq Fazli</strong>
        <Crown size={21} strokeWidth={2.3} fill="var(--yellow)" aria-hidden="true" />
      </button>
      {open && <SecretAward close={close} />}
    </>
  )
}
