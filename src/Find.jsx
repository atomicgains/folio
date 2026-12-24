import React, { useEffect, useRef, useState } from 'react'
import { Search, ArrowUp, ArrowDown, X } from 'lucide-react'
export default function Find({ ed, rev, replace, close, toast }) {
  const [term, setTerm] = useState(() => ed.query({ type: 'selectedText' }).slice(0, 256))
  const [value, setValue] = useState(''),
    [word, setWord] = useState(false),
    [exact, setExact] = useState(false),
    [index, setIndex] = useState(0),
    [count, setCount] = useState(0)
  const field = useRef(null)
  useEffect(() => {
    field.current.focus()
    field.current.select()
  }, [replace])
  useEffect(() => {
    if (!term) {
      setCount(0)
      return
    }
    let pin = null
    const timer = setTimeout(() => {
      const matches = ed.findMatches(term, { wholeWord: word, matchCase: exact })
      const i = index >= matches.length ? 0 : index
      setCount(matches.length)
      if (i !== index) setIndex(i)
      if (matches[i]) {
        const prev = document.activeElement
        ed.selectMatch(matches[i])
        pin = ed.retainSelection()
        if (prev?.closest('.findBox')) prev.focus({ preventScroll: true })
      }
    }, 100)
    return () => {
      clearTimeout(timer)
      if (pin) ed.releaseSelection(pin)
    }
  }, [ed, rev, word, exact, index, term])
  function step(n) {
    if (count) setIndex((i) => (i + n + count) % count)
  }
  function apply(all) {
    const opts = { wholeWord: word, matchCase: exact }
    const match = ed.findMatches(term, opts)[index]
    if (!match) return
    const res = ed.exec(
      all
        ? { type: 'replaceAllMatches', query: term, text: value, ...opts }
        : { type: 'replaceMatch', match, text: value }
    )
    if (!res.ok) toast('The selected text could not be replaced. ' + res.reason)
    else if (all && res.replacements) {
      const r = res.replacements
      toast(
        'Replaced ' +
          r.replaced +
          (r.skipped
            ? '. Skipped ' + r.skipped + ' protected matches.'
            : r.replaced === 1
              ? ' match.'
              : ' matches.')
      )
    } else if (!res.changed || value.toLowerCase().includes(term.toLowerCase())) step(1)
  }
  return (
    <section className="findBox" aria-label="Find and replace">
      <div className="findLine">
        <Search size={17} />
        <input
          ref={field}
          value={term}
          placeholder="Find in document"
          aria-label="Find in document"
          onChange={(e) => {
            setTerm(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              step(e.shiftKey ? -1 : 1)
            }
          }}
        />
        <span aria-live="polite">{term ? (count ? index + 1 + ' of ' + count : 'No matches') : ''}</span>
        <button
          className="tool"
          disabled={!count}
          title="Previous match"
          aria-label="Previous match"
          onClick={() => step(-1)}
        >
          <ArrowUp size={17} />
        </button>
        <button
          className="tool"
          disabled={!count}
          title="Next match"
          aria-label="Next match"
          onClick={() => step(1)}
        >
          <ArrowDown size={17} />
        </button>
        <button className="tool" title="Close" aria-label="Close find" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {replace && (
        <div className="findLine">
          <input
            value={value}
            placeholder="Replace with"
            aria-label="Replace with"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') apply(false)
            }}
          />
          <button className="secondary" disabled={!count} onClick={() => apply(false)}>
            Replace
          </button>
          <button className="primary" disabled={!count} onClick={() => apply(true)}>
            Replace all
          </button>
        </div>
      )}
      <div className="flags">
        <label>
          <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} />
          Match case
        </label>
        <label>
          <input type="checkbox" checked={word} onChange={(e) => setWord(e.target.checked)} />
          Whole words
        </label>
      </div>
    </section>
  )
}
