import React, { useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  FileText,
  TextSelect,
  Undo2,
  X,
} from 'lucide-react'
import { collect, locate, summary, limit, tooLong } from './pattern/report.mjs'
import { normalized, readDraft, previewText, movement } from './pattern/drafts.mjs'
import './pattern.css'

const metrics = [
  ['lex', 'Wording'],
  ['style', 'Style'],
  ['rhythm', 'Rhythm'],
]
const num = (n) => n.toLocaleString()
const signed = (d) => (d > 0 ? '+' : '') + d + ' point' + (Math.abs(d) === 1 ? '' : 's')

// Each independent scan owns one worker. A switch, edit or close invalidates
// its reply. The large classifier stays outside the home and editor bundles.
function score(text, signal, preview = false) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted()
    if (text.length > limit) throw Error(tooLong)
    const worker = new Worker(new URL('pattern-worker.js', location.href))
    const stop = () => finish({ error: 'Check cancelled.' })
    const deadline = setTimeout(
      () => finish({ error: 'The check timed out. Try a shorter selection.' }),
      20000
    )
    function finish(data) {
      signal.removeEventListener('abort', stop)
      clearTimeout(deadline)
      worker.terminate()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    signal.addEventListener('abort', stop, { once: true })
    worker.onmessage = (e) => finish(e.data)
    worker.onerror = () =>
      finish({ error: 'The local model could not start. Reopen Folio and try again.' })
    worker.postMessage({ text, preview })
  })
}

function Results({ report: r, source }) {
  if (r.score == null)
    return (
      <div className="pcAdvice" role="status">
        <strong>No score · {num(r.n)} counted words</strong>
        <p>{r.reason}</p>
      </div>
    )
  return (
    <section className="pcSummary" aria-label="Pattern score">
      <div className="pcResult">
        <strong>{r.score}</strong>
        <div>
          <h3>{r.band}</h3>
          <span>
            {num(r.n)} counted words · {source}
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
        {metrics.map(([key, label]) => (
          <div key={key}>
            <span>{label}</span>
            <strong>{r[key]}</strong>
          </div>
        ))}
      </div>
      <p>
        This score measures resemblance on a 1–99 scale. It cannot tell you how much of the text came
        from AI.
      </p>
      {r.score > 30 && r.score < 70 && (
        <details>
          <summary>Which way does the model lean?</summary>
          <p>
            The model leans towards {r.score >= 50 ? 'AI' : 'human'} writing. The evidence remains
            inconclusive.
          </p>
        </details>
      )}
    </section>
  )
}

function Pages({ items, children }) {
  const [shown, setShown] = useState(20)
  return (
    <>
      {items.slice(0, shown).map((item, i) => (
        <React.Fragment key={i}>{children(item, i)}</React.Fragment>
      ))}
      {shown < items.length && (
        <button className="pcMore" onClick={() => setShown(shown + 20)}>
          Show {Math.min(20, items.length - shown)} more · {num(items.length - shown)} left
        </button>
      )}
    </>
  )
}

function Findings({ output, close, choose }) {
  const { report: r, text, ranges } = output
  function example(part, index) {
    const target = locate(ranges, part.start, part.end)
    const match = part.spot != null
    const original = text.slice(part.start, part.end)
    return (
      <div className="pcPassage">
        <p>
          {match ? (
            <>
              {text.slice(part.start - part.spot, part.start)}
              <mark>—</mark>
              {text.slice(part.end, part.end + part.after)}
            </>
          ) : (
            part.text
          )}
        </p>
        <button onClick={() => choose({ ...part, source: original, category: 'Selected passage' })}>
          Review {index + 1}
        </button>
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
  return (
    <>
      {!!r.suggestions.length && (
        <details className="pcOptions">
          <summary>Test a wording change · {num(r.suggestions.length)}</summary>
          <p>
            Review each suggestion for accuracy and meaning. You can also select any wording in the text
            panel.
          </p>
          <Pages items={r.suggestions}>
            {(item, i) => (
              <button className="pcOption" onClick={() => choose(item)}>
                <strong>
                  {i + 1}. {item.category}
                </strong>
                <span>
                  {item.source.slice(0, 145)}
                  {item.source.length > 145 ? '…' : ''}
                </span>
              </button>
            )}
          </Pages>
        </details>
      )}
      {r.sections?.length > 1 && (
        <details open>
          <summary>Passage scores · {r.sections.length}</summary>
          <p>Each passage is scored independently. Shorter samples can give different readings.</p>
          <Pages items={r.sections}>
            {(part, i) => (
              <details>
                <summary>
                  Passage {i + 1} · {part.n} words ·{' '}
                  {part.score == null ? 'Unscored' : 'Score ' + part.score}
                </summary>
                {example(part, i)}
              </details>
            )}
          </Pages>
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
            <div className="pcTerms" key={k}>
              <strong>{label}</strong>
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
                <Pages items={row.examples}>{example}</Pages>
              </details>
            ) : (
              <p key={row.label}>{label}</p>
            )
          })}
        </details>
      )}
    </>
  )
}

// Preview the full revised passage with the exact 3.3 classifier. Only the
// working draft changes. The editor's formatted document is never overwritten.
function EditPreview({ item, output, apply, cancel }) {
  const [replacement, setReplacement] = useState(item.suggestion ?? item.source)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const base = output.report
  const changed = replacement !== item.source && !!replacement.trim()
  const panel = useRef(null)
  useEffect(() => {
    panel.current.scrollIntoView({ block: 'nearest' })
  }, [item])
  useEffect(() => {
    if (!changed) return
    const controller = new AbortController(),
      signal = controller.signal
    const timer = setTimeout(async () => {
      try {
        const next = previewText(output.text, item, replacement)
        const result = await score(next, signal, true)
        if (!signal.aborted) setPreview({ next, result })
      } catch (e) {
        if (!signal.aborted) setError(e.message)
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [replacement, changed, item, output])
  const after = preview?.result
  return (
    <div className="pcEdit" ref={panel}>
      <strong>{item.category}</strong>
      <p>{item.explanation || 'Try an alternative to the highlighted passage.'}</p>
      <textarea
        aria-label="Replacement wording"
        value={replacement}
        onChange={(e) => {
          setPreview(null)
          setError('')
          setReplacement(e.target.value)
        }}
      />
      <div className="pcChange" role="status">
        {error ||
          (!changed ? (
            'Change the wording to preview the result.'
          ) : !after ? (
            'Checking revision…'
          ) : base.score != null && after.score != null ? (
            <>
              <strong>
                Score {base.score} → {after.score} · {signed(after.score - base.score)}
              </strong>{' '}
              {movement(base, after)}
            </>
          ) : (
            after.reason || 'The original needs a valid score for a comparison.'
          ))}
      </div>
      <div className="pcActions">
        <button disabled={!preview} className="pcPrimary" onClick={() => apply(preview.next)}>
          Apply to draft
        </button>
        <button onClick={cancel}>Cancel</button>
      </div>
    </div>
  )
}

export default function PatternCheck({ source, read, selection, close, hint }) {
  const dialog = useRef(null),
    editor = useRef(null),
    picker = useRef(null),
    reader = useRef(read)
  const request = useRef(0)
  const [scope, setScope] = useState(!read ? 'paste' : selection?.trim() ? 'selection' : 'all')
  const [draft, setDraft] = useState('')
  const [input, setInput] = useState('')
  const [progress, setProgress] = useState('')
  const [output, setOutput] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const [copy, setCopy] = useState('')
  const [note, setNote] = useState('')
  const [item, setItem] = useState(null)
  const [history, setHistory] = useState([])
  const [marked, setMarked] = useState(false)
  const [partial, setPartial] = useState(null)
  const [revision, setRevision] = useState(0)
  const pasted = scope === 'paste'
  const text = pasted ? draft : output?.text || ''
  const r = output?.report
  const pending = pasted && !input
  const label =
    scope === 'selection' || scope === 'highlight' ? 'Selected text' : scope === 'all' ? source : 'Draft'
  function reset() {
    ++request.current
    setItem(null)
    setOutput(null)
    setCopy('')
    setNote('')
    setError('')
    setMarked(false)
  }
  function updateDraft(value, check = false) {
    reset()
    setScope('paste')
    setDraft(value)
    setInput(check ? value : '')
    setRevision((v) => v + 1)
  }
  function switchTo(value) {
    reset()
    setScope(value)
  }
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => {
      ++request.current
      el.close()
    }
  }, [])
  useEffect(() => {
    if (pending) return
    const controller = new AbortController(),
      signal = controller.signal
    setProgress('Reading text…')
    async function run() {
      try {
        const { text, ranges } =
          scope === 'all'
            ? await collect(reader.current(signal, setProgress), signal)
            : {
                text: normalized(
                  scope === 'selection' ? selection : scope === 'highlight' ? partial.source : input
                ),
                ranges: [],
              }
        if (signal.aborted) return
        if (!text.trim()) throw Error(hint || 'No text found. Select or paste English prose to check.')
        setProgress('Checking writing patterns on this device…')
        const report = await score(text, signal)
        if (!signal.aborted) setOutput({ report, ranges, text })
      } catch (e) {
        if (!signal.aborted) setError(e.message || 'Unable to read this text.')
      }
    }
    run()
    return () => controller.abort()
  }, [scope, selection, input, hint, partial, pending, revision])
  async function importFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const token = ++request.current
    try {
      const contents = await readDraft(file)
      if (request.current !== token) return
      if (draft && contents !== draft) setHistory((h) => [...h.slice(-19), draft])
      updateDraft(contents, true)
    } catch (e) {
      if (request.current === token) setNote(e.message)
    }
  }
  async function copyValue(value, name) {
    try {
      await navigator.clipboard.writeText(value)
      setCopy(name)
    } catch {
      setCopy('manual' + name)
    }
  }
  function choose(match) {
    setItem(match)
    const box = editor.current
    box.focus({ preventScroll: true })
    box.setSelectionRange(match.start, match.end)
    box.scrollTop = Math.max(
      0,
      (box.scrollHeight * match.start) / Math.max(1, text.length) - box.clientHeight / 3
    )
  }
  function currentSelection() {
    const { selectionStart: start, selectionEnd: end } = editor.current
    return { start, end, source: text.slice(start, end), category: 'Your wording' }
  }
  function apply(value) {
    // A highlight in a pasted draft is only a view. Splice back into the
    // complete source, preserving both neighbouring passages and Undo.
    const segment = scope === 'highlight'
    let revised = value
    try {
      if (segment) revised = previewText(draft, partial, value)
    } catch (e) {
      setNote(e.message)
      return
    }
    setHistory((h) => [...h.slice(-19), segment ? draft : text])
    updateDraft(revised, true)
    setNote('Changed the working draft only. Copy it before closing.')
  }
  function undo() {
    const prev = history.at(-1)
    if (prev === undefined) return
    setHistory((h) => h.slice(0, -1))
    updateDraft(prev, true)
  }
  const delta = r?.score - saved?.score
  return (
    <dialog
      className="phraseReport patternCheck"
      aria-label="AI Writing Checker"
      ref={dialog}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <span className="phraseIcon">
          <Activity size={24} />
        </span>
        <div>
          <h2>AI Writing Checker</h2>
          <small>Pattern Check 3.3 · Runs offline</small>
        </div>
        <button aria-label="Close AI Writing Checker" autoFocus={!!read} onClick={close}>
          <X size={21} />
        </button>
      </header>
      <div className="phraseIntro">
        Review patterns common in AI writing. Human writing can score high and AI writing can score low.
        This cannot establish authorship.
      </div>
      <div className="pcWorkspace">
        <section className="pcInput" aria-label="Writing sample">
          <div className="pcActions pcSource">
            {read || scope === 'highlight' ? (
              <select
                aria-label="Check text from"
                value={scope}
                onChange={(e) => switchTo(e.target.value)}
              >
                {selection?.trim() && <option value="selection">Selected text</option>}
                {read && <option value="all">{source}</option>}
                {scope === 'highlight' && <option value="highlight">Selected draft text</option>}
                <option value="paste">{read ? 'Paste another draft' : 'Full draft'}</option>
              </select>
            ) : (
              <strong>Your draft</strong>
            )}
            <button onClick={() => picker.current.click()} title="Open a UTF-8 text or Markdown file">
              <FileText size={15} />
              Open .txt or .md
            </button>
            <input
              hidden
              ref={picker}
              type="file"
              accept=".txt,.md"
              aria-label="Import writing sample"
              onChange={importFile}
            />
          </div>
          <textarea
            className="pcArticle"
            ref={editor}
            aria-label="Text to check"
            autoFocus={!read}
            readOnly={!pasted}
            value={text}
            spellCheck={false}
            placeholder={pasted ? 'Paste or type your English text here…' : 'Reading text…'}
            onSelect={(e) =>
              setMarked(!!e.target.value.slice(e.target.selectionStart, e.target.selectionEnd).trim())
            }
            onChange={(e) => {
              setHistory([])
              updateDraft(e.target.value)
            }}
          />
          <div className="pcActions">
            {pasted && (
              <button
                className="pcPrimary"
                disabled={!draft.trim() || input === draft}
                onClick={() => updateDraft(draft, true)}
              >
                Check draft
              </button>
            )}
            {pasted && marked && (
              <button
                onClick={() => {
                  setPartial(currentSelection())
                  switchTo('highlight')
                }}
              >
                Check selection
              </button>
            )}
            {output && (
              <button disabled={!marked} onClick={() => choose(currentSelection())}>
                <TextSelect size={16} />
                Test wording
              </button>
            )}
            {pasted && text && (
              <button onClick={() => copyValue(text, 'Draft')}>
                {copy === 'Draft' ? 'Copied' : 'Copy draft'}
              </button>
            )}
            {pasted && history.length > 0 && (
              <button onClick={undo}>
                <Undo2 size={15} />
                Undo
              </button>
            )}
          </div>
          {note && (
            <p className="pcStatus" role="status">
              {note}
            </p>
          )}
          {copy === 'manualDraft' && (
            <button
              onClick={() => {
                editor.current.focus()
                editor.current.select()
              }}
            >
              Select draft to copy manually
            </button>
          )}
          {item && output && (
            <EditPreview
              key={item.start + '-' + item.end}
              item={item}
              output={output}
              apply={apply}
              cancel={() => setItem(null)}
            />
          )}
          <small>
            {pasted
              ? 'Drafts stay in this window until you close it.'
              : 'Test changes on a copy. Your file stays unchanged.'}
          </small>
        </section>
        <section className="pcBody" aria-label="Writing analysis">
          {r?.score != null && (
            <div className="pcActions pcReportActions">
              <button onClick={() => setSaved({ score: r.score, n: r.n })}>
                <Bookmark size={15} />
                {saved ? 'Replace baseline' : 'Compare drafts'}
              </button>
              <button
                onClick={() => copyValue(summary(r), 'Scores')}
                title="Copy scores and counts without any document text"
              >
                {copy === 'Scores' ? <Check size={15} /> : <Copy size={15} />}
                {copy === 'Scores' ? 'Copied' : 'Copy scores'}
              </button>
            </div>
          )}
          {saved && (
            <div className="pcCompare">
              <button aria-label="Clear comparison" onClick={() => setSaved(null)}>
                <X size={16} />
              </button>
              <strong>
                Baseline {saved.score} · {num(saved.n)} words
              </strong>
              {r?.score != null && <> · {signed(delta)}</>}
              <br />
              Check another draft to compare. Closing clears the baseline.
            </div>
          )}
          {copy === 'manualScores' && r?.score != null && (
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
          ) : pending ? (
            <div className="pcWelcome">
              <h3>What the checker looks for</h3>
              <dl>
                <dt>Wording</dt>
                <dd>Words and phrases that frequently appear together.</dd>
                <dt>Style</dt>
                <dd>How connecting words and word forms fit together.</dd>
                <dt>Rhythm</dt>
                <dd>Sentence length, punctuation and repetition.</dd>
              </dl>
            </div>
          ) : !r ? (
            <p role="status">{progress}</p>
          ) : (
            <>
              <Results report={r} source={label} />
              <Findings output={output} close={close} choose={choose} />
            </>
          )}
          <p className="pcLimit">
            English prose · Minimum 80 counted words · Aim for 250 or more · Up to 160,000 characters
          </p>
        </section>
      </div>
    </dialog>
  )
}
