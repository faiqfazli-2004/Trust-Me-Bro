import React, { useState } from 'react'
import { RotateCcw, Check, Trash2, Download } from 'lucide-react'
import { Btn, Field, Modal, useApp } from './ui'
import './newGame.css'

export default function NewGame() {
  const { me, path, live, people, report, request, refresh, toast } = useApp()
  const [version, setVersion] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (me.role !== 'admin' || !path.startsWith('/admin')) return null

  const changed = version !== live.version
  const confirm = text.trim().toUpperCase()
  const ready = confirm === 'RESET' && !changed && !busy
  function close() {
    if (!busy) setVersion(null)
  }
  async function start() {
    if (!ready) return
    setBusy(true)
    try {
      await request('admin', { cmd: 'newGame', confirm, version })
      setVersion(null)
      await refresh()
      toast('New game ready. All ' + people.length + ' presenters are back on the wheel.')
    } catch (e) {
      setError(e.message)
      setText('')
      toast(e.message)
      refresh().catch(() => {})
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Btn
        color="pink"
        className="compact"
        onClick={() => {
          setError('')
          setText('')
          setVersion(live.version)
        }}
      >
        <RotateCcw /> New game
      </Btn>
      {version !== null && (
        <Modal close={close} title="Start a new game?">
          <div className="stack newGame">
            <h2>Start a new game?</h2>
            <p>
              <strong>
                {live.done.length} of {people.length} presented
              </strong>{' '}
              · {report.sheets.length} score {report.sheets.length === 1 ? 'sheet' : 'sheets'}
            </p>
            <p>
              The TV returns to <b>Welcome</b>. All {people.length} presenters go back on the wheel.
            </p>
            <div className="resetList">
              <p>
                <Trash2 aria-hidden="true" />
                <span>
                  <b>Clears</b> turns, scores, drafts, penalties, votes, awards and published results.
                </span>
              </p>
              <p>
                <Check aria-hidden="true" />
                <span>
                  <b>Keeps</b> logins, topics, uploads, settings and TV pairing. Guests can reuse voting passes.
                </span>
              </p>
            </div>
            <div className="row between">
              <strong>This cannot be undone.</strong>
              <a className="textLink" href="/api/backup" download>
                <Download size={17} /> Download backup
              </a>
            </div>
            <Field
              label="Type RESET to confirm"
              value={text}
              onChange={setText}
              disabled={busy || changed}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="characters"
            />
            {(changed || error) && !busy && (
              <p role="alert">
                {changed ? 'The show changed. Close this window and review the game first.' : error}
              </p>
            )}
            <div className="resetActions">
              <Btn color="white" onClick={close} disabled={busy}>
                Cancel
              </Btn>
              <Btn color="pink" onClick={start} disabled={!ready}>
                {busy ? 'Resetting…' : 'Start new game'}
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
