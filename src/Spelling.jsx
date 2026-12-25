import React, { useState, useEffect, useRef } from 'react'
import nspell from 'nspell'
import { acceptedTextRanges } from '@docx-editor.dev/core'
import { X, SpellCheck, ChevronRight, Check, BookPlus } from 'lucide-react'
import { textOf } from './bridge'
const cache = {}
async function load(lang) {
  if (!cache[lang])
    cache[lang] = Promise.all(
      ['aff', 'dic'].map(async (ext) => {
        const response = await fetch(lang + '.' + ext)
        if (!response.ok) throw Error('Dictionary unavailable.')
        return response.text()
      })
    )
      .then(([a, d]) => nspell(a, d))
      .catch((error) => {
        delete cache[lang]
        throw error
      })
  return cache[lang]
}
function personal() {
  try {
    return JSON.parse(localStorage.getItem('personal') || '[]')
  } catch {
    return []
  }
}
const language = () => (localStorage.getItem('spelling') === 'us' ? 'us' : 'gb')
const automatic = () => localStorage.getItem('autoSpelling') !== 'off'
const preferencesChanged = () => window.dispatchEvent(new Event('folio-dictionary'))
// Skip URLs, e-mail addresses, alphanumeric identifiers and non-English words.
// Match the entire token so an accent or digit cannot create a false word fragment.
function* candidates(text) {
  for (const m of text.matchAll(
    /(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w.-]+|[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}\p{N}_]+)*/giu
  )) {
    const word = m[0]
    if (
      word.length >= 2 &&
      word.length <= 35 &&
      word !== word.toUpperCase() &&
      /^[a-zA-Z]+(?:['’][a-zA-Z]+)*$/.test(word)
    )
      yield { word, index: m.index }
  }
}
// Store proofing marks in the view only. Mapping accepted text back to the editor's
// model handles formatting runs, field results and tracked deletions without editing XML.
export function useProofing(ed, rev) {
  const [count, setCount] = useState(null),
    [settings, reload] = useState(0)
  const cacheRef = useRef(new Map())
  useEffect(() => {
    const refresh = () => {
      cacheRef.current.clear()
      reload((n) => n + 1)
    }
    window.addEventListener('folio-dictionary', refresh)
    return () => window.removeEventListener('folio-dictionary', refresh)
  }, [])
  useEffect(() => {
    if (!ed) return
    if (!automatic()) {
      ed.clearHighlights('folio-spelling')
      setCount(null)
      return
    }
    let stopped = false
    const timer = setTimeout(async () => {
      try {
        const dict = await load(language())
        if (stopped) return
        const marks = [],
          known = new Set(personal()),
          checked = cacheRef.current
        let total = 0,
          start = performance.now()
        for (const p of ed.getParagraphs({ fields: 'result' })) {
          for (const { word, index } of candidates(p.acceptedText)) {
            if (!checked.has(word)) {
              if (checked.size >= 15000) checked.clear()
              checked.set(word, dict.correct(word.replaceAll('’', "'")))
            }
            if (!known.has(word) && !checked.get(word)) {
              total++
              if (marks.length < 1500) marks.push(...acceptedTextRanges(p, index, index + word.length))
            }
          }
          if (performance.now() - start > 12) {
            await new Promise((resolve) => setTimeout(resolve, 0))
            if (stopped) return
            start = performance.now()
          }
        }
        if (stopped) return
        ed.setHighlights('folio-spelling', marks, {
          kind: 'spelling',
          className: 'folioTypo',
          color: 'transparent',
        })
        setCount(total)
      } catch {
        if (!stopped) setCount(-1)
      }
    }, 420)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [ed, rev, settings])
  return count
}
export default function Spelling({ ed, close, toast, rev }) {
  const [lang, setLang] = useState(language)
  const [auto, setAuto] = useState(automatic)
  const [item, setItem] = useState(null),
    [replace, setReplace] = useState(''),
    [tick, scan] = useState(0)
  const skipped = useRef(new Set())
  useEffect(() => {
    let active = true
    setItem(null)
    const task = setTimeout(async () => {
      try {
        const dict = await load(lang)
        if (!active) return
        const accepted = new Set([...personal(), ...skipped.current])
        const seen = new Set()
        for (const { word } of candidates(textOf(ed))) {
          if (seen.has(word)) continue
          seen.add(word)
          if (accepted.has(word) || dict.correct(word.replaceAll('’', "'"))) continue
          const matches = ed.findMatches(word, { wholeWord: true, matchCase: true })
          if (!matches.length) continue
          ed.selectMatch(matches[0])
          const suggestions = dict.suggest(word).slice(0, 5)
          setItem({ word, count: matches.length, suggestions })
          setReplace(suggestions[0] || word)
          return
        }
        setItem({ done: true })
      } catch (e) {
        setItem({ error: 'The spelling check could not finish. ' + e.message })
      }
    }, 45)
    return () => {
      active = false
      clearTimeout(task)
    }
  }, [ed, lang, tick, rev])
  function skip(remember) {
    if (remember) {
      localStorage.setItem('personal', JSON.stringify([...personal(), item.word]))
      preferencesChanged()
    }
    skipped.current.add(item.word)
    scan((n) => n + 1)
  }
  function fix(all) {
    const match = ed.findMatches(item.word, { wholeWord: true, matchCase: true })[0]
    if (match) {
      const result = ed.exec(
        all
          ? {
              type: 'replaceAllMatches',
              query: item.word,
              text: replace,
              wholeWord: true,
              matchCase: true,
            }
          : { type: 'replaceMatch', match, text: replace }
      )
      if (!result.ok) {
        toast('This text could not be changed here. You can skip it.')
        return
      }
    }
    scan((n) => n + 1)
  }
  return (
    <aside className="spell">
      <div className="actions">
        <SpellCheck size={22} />
        <h2>Spelling</h2>
        <span className="grow" />
        <button className="tool" onClick={close} aria-label="Close spelling">
          <X size={18} />
        </button>
      </div>
      <select
        aria-label="Dictionary"
        value={lang}
        onChange={(e) => {
          localStorage.setItem('spelling', e.target.value)
          preferencesChanged()
          skipped.current.clear()
          setLang(e.target.value)
        }}
      >
        <option value="gb">English (UK)</option>
        <option value="us">English (US)</option>
      </select>
      <label className="liveCheck">
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => {
            const on = e.target.checked
            localStorage.setItem('autoSpelling', on ? 'on' : 'off')
            setAuto(on)
            preferencesChanged()
          }}
        />
        Check spelling as I type
      </label>
      {!item ? (
        <p>Checking this document…</p>
      ) : item.done || item.error ? (
        <>
          <p>{item.error || 'Check complete. No more suggestions.'}</p>
          <button
            className="secondary"
            onClick={() => {
              skipped.current.clear()
              scan((n) => n + 1)
            }}
          >
            Check again
          </button>
        </>
      ) : (
        <>
          <div className="miss">
            <strong>{item.word}</strong>
            <small>
              {item.count} {item.count === 1 ? 'match' : 'matches'}
            </small>
          </div>
          <label>
            Replace with
            <input
              value={replace}
              onChange={(e) => setReplace(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && replace && replace !== item.word) fix(false)
              }}
            />
          </label>
          <div className="suggestions">
            {item.suggestions.map((w) => (
              <button key={w} data-picked={w === replace} onClick={() => setReplace(w)}>
                {w}
                {w === replace ? <Check size={15} /> : <ChevronRight size={15} />}
              </button>
            ))}
          </div>
          <div className="actions">
            <button
              className="primary"
              disabled={!replace || replace === item.word}
              onClick={() => fix(false)}
            >
              Replace
            </button>
            <button
              className="secondary"
              disabled={!replace || replace === item.word}
              onClick={() => fix(true)}
            >
              Replace all
            </button>
          </div>
          <button className="textLink" onClick={() => skip(false)}>
            Ignore this word
          </button>
          <button className="textLink" onClick={() => skip(true)}>
            <BookPlus size={15} />
            Add to dictionary
          </button>
        </>
      )}
      <span className="grow" />
      <button
        className="linkBtn"
        onClick={() => {
          localStorage.removeItem('personal')
          preferencesChanged()
          skipped.current.clear()
          scan((n) => n + 1)
          toast('Personal dictionary cleared')
        }}
      >
        Clear personal dictionary
      </button>
    </aside>
  )
}
