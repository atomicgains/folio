import React, { useState, useEffect, useRef } from 'react'
import nspell from 'nspell'
import { X, SpellCheck, ChevronRight, Check, BookPlus } from 'lucide-react'
import { textOf } from './bridge'
const cache = {}
async function load(lang) {
  if (!cache[lang])
    cache[lang] = Promise.all(
      ['aff', 'dic'].map(async (ext) => (await fetch(lang + '.' + ext)).text())
    ).then(([a, d]) => nspell(a, d))
  return cache[lang]
}
function personal() {
  try {
    return JSON.parse(localStorage.getItem('personal') || '[]')
  } catch {
    return []
  }
}
export default function Spelling({ ed, close, toast }) {
  const [lang, setLang] = useState(() => localStorage.getItem('spelling') || 'gb')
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
        const candidates = textOf(ed).match(/[a-zA-Z]+(?:['’][a-zA-Z]+)*/g) || []
        for (const word of new Set(candidates)) {
          if (
            word.length < 2 ||
            word.length > 35 ||
            word === word.toUpperCase() ||
            accepted.has(word) ||
            dict.correct(word.replaceAll('’', "'"))
          )
            continue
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
  }, [ed, lang, tick])
  function skip(remember) {
    if (remember) localStorage.setItem('personal', JSON.stringify([...personal(), item.word]))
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
          skipped.current.clear()
          setLang(e.target.value)
        }}
      >
        <option value="gb">English (UK)</option>
        <option value="us">English (US)</option>
      </select>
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
