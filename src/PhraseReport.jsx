import React, { useEffect, useRef, useState } from 'react'
import { ScanText, X, Search, ChevronLeft, ChevronRight, Copy, Check, ArrowUpRight } from 'lucide-react'
import list from './phrases.json'
import { analyze, compilePhrases, groupRows, copyTable } from './phrases.mjs'

const index = compilePhrases(list)
const labels = ['1 word', '2 words', '3 words', '4 words', '5+ words']
const number = (n) => n.toLocaleString()

// The open dialog is a snapshot. Closing cancels any pending page reads.
// A rerender (e.g. an autosave) must not restart the analysis.
export default function PhraseReport({ read, source, close, selection, hint }) {
  const dialog = useRef(null)
  const reader = useRef(read)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState('uses')
  const [scope, setScope] = useState('all')
  const [active, setActive] = useState(null)
  const [at, setAt] = useState(0)
  const [copy, setCopy] = useState('')
  const [progress, setProgress] = useState('')
  const [tab, setTab] = useState(null)
  const box = useRef(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function scan() {
      try {
        const blocks =
          scope === 'selection'
            ? selection.split(/\r\n?|\n/).map((text) => ({ text, location: 'Selection' }))
            : reader.current(signal, setProgress)
        const data = await analyze(index, blocks, signal)
        if (!signal.aborted) setResult(data)
      } catch (e) {
        if (!signal.aborted) setError(e.message || 'Unable to read this document.')
      }
    }
    const timer = setTimeout(scan, 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [scope, selection])
  const groups = groupRows(result?.rows || [], query, order === 'name')
  const showing = groups.flat().length
  const current =
    tab ??
    Math.max(
      0,
      groups.findIndex((g) => g.length)
    )
  const example = active?.examples[at]
  function reset() {
    setActive(null)
    setCopy('')
    setTab(null)
    if (box.current) box.current.scrollTop = 0
  }
  async function copyReport() {
    try {
      await navigator.clipboard.writeText(copyTable(groups))
      setCopy('done')
    } catch {
      setCopy('manual')
    }
  }
  function column(rows, i) {
    const uses = rows.reduce((n, r) => n + r.count, 0)
    const max = rows.reduce((m, r) => Math.max(m, r.count), 1)
    return (
      <section
        key={i}
        className={'phraseColumn' + (i === current ? ' current' : '')}
        aria-label={labels[i]}
      >
        <h3>
          {labels[i]}{' '}
          <span>
            {number(uses)} {uses === 1 ? 'use' : 'uses'}
          </span>
        </h3>
        {rows.length === 0 ? (
          <div className="phraseNone">No matches</div>
        ) : (
          <ul>
            {rows.map((row) => (
              <li key={row.text}>
                <button
                  className="phraseRow"
                  aria-pressed={active === row}
                  onClick={() => {
                    setAt(0)
                    setActive(active === row ? null : row)
                  }}
                >
                  <span>{row.text}</span>
                  <strong>{number(row.count)}</strong>
                  <i aria-hidden="true" style={{ width: (100 * row.count) / max + '%' }} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  }
  return (
    <dialog
      className="phraseReport"
      aria-label="AI phrases"
      ref={dialog}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <span className="phraseIcon">
          <ScanText size={23} />
        </span>
        <div>
          <h2>AI phrases</h2>
          <small>
            {scope === 'selection' ? 'Selected text' : source} · {number(index.size)} phrases · Offline
          </small>
        </div>
        <button className="tool" aria-label="Close AI phrases" onClick={close} autoFocus>
          <X size={20} />
        </button>
      </header>
      <div className="phraseIntro">
        These phrases also occur in human writing. Matches alone cannot establish who wrote the text.
      </div>
      <div className="phraseControls">
        {selection && (
          <select
            aria-label="Analyze"
            value={scope}
            onChange={(e) => {
              reset()
              setResult(null)
              setError('')
              setQuery('')
              setScope(e.target.value)
            }}
          >
            <option value="all">Document</option>
            <option value="selection">Selection</option>
          </select>
        )}
        <label>
          <Search size={16} />
          <input
            type="search"
            placeholder="Filter phrases"
            aria-label="Filter phrases"
            value={query}
            onChange={(e) => {
              reset()
              setQuery(e.target.value)
            }}
          />
        </label>
        <select
          aria-label="Sort phrases"
          value={order}
          onChange={(e) => {
            reset()
            setOrder(e.target.value)
          }}
        >
          <option value="uses">Most used</option>
          <option value="name">A to Z</option>
        </select>
        <button
          className="phraseCopy"
          disabled={!showing}
          onClick={copyReport}
          title="Copy the filtered report as a table"
        >
          {copy === 'done' ? <Check size={16} /> : <Copy size={16} />}
          {copy === 'done' ? 'Copied' : 'Copy report'}
        </button>
      </div>
      {copy === 'manual' && (
        <label className="phraseManual">
          Select and copy the table below
          <textarea readOnly onFocus={(e) => e.target.select()} value={copyTable(groups)} />
        </label>
      )}
      {error ? (
        <div className="phraseEmpty" role="alert">
          {error}
        </div>
      ) : !result ? (
        <div role="status" className="phraseEmpty">
          {progress || 'Reading text…'}
        </div>
      ) : (
        <>
          <div className="phraseTotals" role="status">
            <strong>
              {number(result.total)} {result.total === 1 ? 'match' : 'matches'}
            </strong>
            <span>
              {number(result.rows.length)} distinct {result.rows.length === 1 ? 'phrase' : 'phrases'}
            </span>
            {query && <span>{showing} shown</span>}
          </div>
          {!showing ? (
            <div className="phraseEmpty">
              {query
                ? 'No matching phrases for this filter.'
                : !result.hasText
                  ? hint || 'There is no text to check yet.'
                  : 'No phrases from this list found.'}
            </div>
          ) : (
            <>
              <nav className="phraseTabs" aria-label="Phrase length">
                {groups.map((g, i) =>
                  i === 4 && !g.length ? null : (
                    <button
                      key={i}
                      aria-pressed={current === i}
                      onClick={() => {
                        setTab(i)
                        setActive(null)
                        box.current.scrollTop = 0
                      }}
                    >
                      {labels[i]}
                    </button>
                  )
                )}
              </nav>
              <div className="phraseGrid" ref={box}>
                {groups.map((g, i) => (i === 4 && !g.length ? null : column(g, i)))}
              </div>
              {example && (
                <aside className="phrasePreview" aria-label="Phrase in context">
                  <div className="phrasePager">
                    <b>{example.location}</b>
                    <button aria-label="Previous example" disabled={!at} onClick={() => setAt(at - 1)}>
                      <ChevronLeft size={16} />
                    </button>
                    <span>
                      {at + 1} of {active.examples.length}
                      {active.count > active.examples.length ? ' examples' : ''}
                    </span>
                    <button
                      aria-label="Next example"
                      disabled={at === active.examples.length - 1}
                      onClick={() => setAt(at + 1)}
                    >
                      <ChevronRight size={16} />
                    </button>
                    {example.select && (
                      <button
                        className="phraseGo"
                        onClick={() => {
                          dialog.current.close()
                          close()
                          example.select(example.from, example.to)
                        }}
                      >
                        Go to text <ArrowUpRight size={14} />
                      </button>
                    )}
                    <button aria-label="Close preview" onClick={() => setActive(null)}>
                      <X size={16} />
                    </button>
                  </div>
                  <div aria-live="polite">
                    {example.before}
                    <mark>{example.match}</mark>
                    {example.after}
                  </div>
                </aside>
              )}
              <footer>Choose a phrase for context. Overlapping phrases count separately.</footer>
            </>
          )}
        </>
      )}
    </dialog>
  )
}
