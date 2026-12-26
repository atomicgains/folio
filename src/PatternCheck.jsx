import React, { useEffect, useRef, useState } from 'react'
import { Activity, ArrowUpRight, Copy, X, Check, Bookmark } from 'lucide-react'
import { collect, locate, summary, limit, tooLong } from './pattern/report.mjs'
import './pattern.css'

const metrics = [
  ['lex', 'Wording'],
  ['style', 'Style'],
  ['rhythm', 'Rhythm'],
]
const num = (n) => n.toLocaleString()

function Passage({ part, ranges, close }) {
  const target = locate(ranges, part.start, part.end)
  return (
    <div className="pcPassage">
      <p>{part.text}</p>
      {target?.go ? (
        <button
          onClick={() => {
            close()
            target.go()
          }}
        >
          {target.location} <ArrowUpRight size={14} />
        </button>
      ) : (
        target && <small>{target.location}</small>
      )}
    </div>
  )
}

function Breakdown({ r, ranges, close }) {
  const passage = (part) => <Passage part={part} ranges={ranges} close={close} />
  return (
    <>
      {r.sections?.length > 1 && (
        <details open>
          <summary>Passage scores · {r.sections.length}</summary>
          <p>Each passage is scored separately. Shorter samples can give very different readings.</p>
          {r.sections.map((part, i) => (
            <details key={i}>
              <summary>
                Passage {i + 1} · {part.n} words ·{' '}
                {part.score == null ? 'Unscored' : 'Score ' + part.score}
              </summary>
              {passage(part)}
            </details>
          ))}
        </details>
      )}
      {r.score != null && (
        <details>
          <summary>Which word pairs affected the score?</summary>
          <p>
            These examples show the direction of individual wording signals. Common phrases can appear in
            anyone’s writing.
          </p>
          {[
            ['up', 'Raised the score'],
            ['down', 'Lowered the score'],
          ].map(([k, label]) => (
            <div key={k} className="pcTerms">
              <strong>{label}</strong>{' '}
              {r[k].length
                ? r[k].map((t) => (
                    <span key={t.term}>
                      {t.term} × {t.count}
                    </span>
                  ))
                : 'None'}
            </div>
          ))}
        </details>
      )}
      {r.structure.n > 0 && (
        <details>
          <summary>Structure and punctuation · {num(r.structure.sentences)} sentences</summary>
          <p>
            These approximate counts and examples are separate from the score.
            {r.structure.n >= 200 ? ' Rates are per 1,000 words.' : ''}
          </p>
          {r.structure.rows.map((row) => {
            const label =
              row.label +
              ' · ' +
              num(row.count) +
              (r.structure.n >= 200
                ? ' (' + ((row.count * 1000) / r.structure.n).toFixed(1) + ' per 1,000)'
                : '')
            return row.count ? (
              <details key={row.label}>
                <summary>{label}</summary>
                {row.examples.map((ex, i) => (
                  <React.Fragment key={i}>{passage(ex)}</React.Fragment>
                ))}
              </details>
            ) : (
              <p key={row.label}>{label}</p>
            )
          })}
        </details>
      )}
      {!!r.notes.length && (
        <details open>
          <summary>Editing suggestions · {r.noteCount}</summary>
          <p>
            These notes do not affect the score.
            {r.noteCount > r.notes.length ? ' Showing the first 40.' : ''}
          </p>
          {r.notes.map((note, i) => (
            <div key={i} className="pcNote">
              <strong>{note.type}</strong>
              {passage(note)}
              <p>
                {note.proposal
                  ? 'Consider “' + note.proposal + '”.'
                  : 'Check whether “' + note.word + '” needs an object. Who or what does it refer to?'}
              </p>
            </div>
          ))}
        </details>
      )}
    </>
  )
}

export default function PatternCheck({ source, read, selection, close, hint }) {
  const dialog = useRef(null),
    reader = useRef(read)
  const [scope, setScope] = useState(selection?.trim() ? 'selection' : 'all')
  const [draft, setDraft] = useState('')
  const [input, setInput] = useState('')
  const [progress, setProgress] = useState('')
  const [output, setOutput] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const [copy, setCopy] = useState('')
  const r = output?.report
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal
    let worker, deadline
    setOutput(null)
    setError('')
    setCopy('')
    setProgress('Reading text…')
    async function run() {
      try {
        if (scope === 'paste' && !input) return
        const { text, ranges } =
          scope === 'all'
            ? await collect(reader.current(signal, setProgress), signal)
            : { text: scope === 'selection' ? selection : input, ranges: [] }
        if (signal.aborted) return
        if (!text.trim()) throw Error(hint || 'No text found. Select or paste English prose to check.')
        if (text.length > limit) throw Error(tooLong)
        setProgress('Checking writing patterns on this device…')
        worker = new Worker(new URL('pattern-worker.js', location.href))
        function finish(message) {
          clearTimeout(deadline)
          worker.terminate()
          if (signal.aborted) return
          if (message.error) setError(message.error)
          else setOutput({ report: message, ranges })
        }
        worker.onmessage = (e) => finish(e.data)
        worker.onerror = () =>
          finish({ error: 'The local model could not start. Reopen Folio and try again.' })
        deadline = setTimeout(
          () => finish({ error: 'The check timed out. Select a shorter passage.' }),
          20000
        )
        worker.postMessage(text)
      } catch (e) {
        if (!signal.aborted) setError(e.message || 'Unable to read the text.')
      }
    }
    run()
    return () => {
      controller.abort()
      worker?.terminate()
      clearTimeout(deadline)
    }
  }, [scope, selection, input, hint])
  async function copyScore() {
    try {
      await navigator.clipboard.writeText(summary(r))
      setCopy('done')
    } catch {
      setCopy('manual')
    }
  }
  const delta = r?.score - saved?.score
  const pending = scope === 'paste' && !input
  return (
    <dialog
      className="phraseReport patternCheck"
      aria-label="AI check"
      ref={dialog}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <span className="phraseIcon">
          <Activity size={24} />
        </span>
        <div>
          <h2>AI check</h2>
          <small>Pattern Check 3.1 · Offline</small>
        </div>
        <button aria-label="Close AI check" autoFocus onClick={close}>
          <X size={21} />
        </button>
      </header>
      <div className="phraseIntro">
        Check for patterns common in AI writing. Human writing can score high and AI writing can score
        low. This cannot establish authorship.
      </div>
      <div className="phraseControls">
        <select
          aria-label="Check text from"
          value={scope}
          onChange={(e) => {
            setScope(e.target.value)
            setOutput(null)
            setError('')
          }}
        >
          {selection?.trim() && <option value="selection">Selected text</option>}
          <option value="all">{source}</option>
          <option value="paste">Paste another draft</option>
        </select>
        {r?.score != null && (
          <>
            <button onClick={() => setSaved({ score: r.score, n: r.n })}>
              <Bookmark size={15} />
              {saved ? 'Replace baseline' : 'Compare drafts'}
            </button>
            <button onClick={copyScore} title="Copy scores and counts without any document text">
              {copy === 'done' ? <Check size={15} /> : <Copy size={15} />}
              {copy === 'done' ? 'Copied' : 'Copy scores'}
            </button>
          </>
        )}
      </div>
      <div className="pcBody">
        {saved && (
          <div className="pcCompare">
            <button aria-label="Clear comparison" onClick={() => setSaved(null)}>
              <X size={16} />
            </button>
            <strong>
              Baseline {saved.score} · {num(saved.n)} words
            </strong>
            {r?.score != null && (
              <>
                {' '}
                · {delta > 0 ? '+' : ''}
                {delta} points
              </>
            )}
            <br />
            Switch the source or paste another draft to compare. Closing clears the baseline.
          </div>
        )}
        {scope === 'paste' && (
          <div className="pcDraft">
            <textarea
              placeholder="Paste English prose here. Your document stays unchanged."
              aria-label="Text to check"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                setInput('')
                setOutput(null)
                setError('')
              }}
            />
            <button disabled={!draft.trim() || input === draft} onClick={() => setInput(draft)}>
              Check draft
            </button>
          </div>
        )}
        {copy === 'manual' && r?.score != null && (
          <textarea
            aria-label="Copy scores manually"
            onFocus={(e) => e.target.select()}
            value={summary(r)}
            readOnly
          />
        )}
        {error ? (
          <div role="alert" className="pcAdvice">
            {error}
          </div>
        ) : pending ? null : !r ? (
          <p role="status">{progress}</p>
        ) : (
          <>
            {r.score == null ? (
              <div className="pcAdvice" role="status">
                <strong>No score · {num(r.n)} counted words</strong>
                <p>{r.reason}</p>
              </div>
            ) : (
              <section className="pcSummary" aria-label="Pattern score">
                <div className="pcResult">
                  <strong>{r.score}</strong>
                  <div>
                    <h3>{r.band}</h3>
                    <span>
                      {num(r.n)} counted words ·{' '}
                      {scope === 'selection'
                        ? 'Selected text'
                        : scope === 'all'
                          ? source
                          : 'Pasted draft'}
                    </span>
                  </div>
                </div>
                <div className="pcScale">
                  <span style={{ left: ((r.score - 1) / 98) * 100 + '%' }} />
                </div>
                <div className="pcKey">
                  <span>1–30 Weak</span>
                  <span>31–69 Inconclusive</span>
                  <span>70–99 Strong</span>
                </div>
                <div className="pcMetrics">
                  {metrics.map(([key, name]) => (
                    <div key={key}>
                      <span>{name}</span>
                      <strong>{r[key]}</strong>
                    </div>
                  ))}
                </div>
                <p>
                  The 1–99 score measures resemblance. It gives neither a probability nor a percentage of
                  AI-written text.
                </p>
              </section>
            )}
            <Breakdown r={r} ranges={output.ranges} close={close} />
          </>
        )}
        <p className="pcLimit">
          For English prose · Minimum 80 counted words · Aim for 250 or more · Up to 160,000 characters
        </p>
      </div>
    </dialog>
  )
}
