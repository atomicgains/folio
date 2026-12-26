import { mac, mod, shortcut, scheduleDraft } from './bridge'
import React, { useState, useRef, useEffect, useEffectEvent, useCallback } from 'react'
import { DocxEditor, useFonts } from '@docx-editor.dev/react'
import {
  Save,
  Printer,
  FolderOpen,
  Focus,
  SpellCheck,
  ScanText,
  Activity,
  Keyboard,
  Moon,
  Sun,
  FileText,
  FilePlus2,
  Monitor,
  ShieldCheck,
  X,
  Check,
  FileDown,
  ChevronRight,
  Plus,
  Minus,
  Maximize,
  House,
  FilePenLine,
  LoaderCircle,
} from 'lucide-react'
import { send, listen, toBase64, preparePrint, textOf, words } from './bridge'
import Find from './Find'
import PhraseReport from './PhraseReport'
import PatternCheck from './PatternCheck'
import { acceptedTextRanges } from '@docx-editor.dev/core'
import { localFaces } from './wordFonts'
import Spelling, { useProofing } from './Spelling'
import { Shortcuts } from './Home'
const M = DocxEditor.Menu
function Tool({ label, run, children, cls = '' }) {
  return (
    <button
      type="button"
      className={'tool ' + cls}
      title={label}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {children}
    </button>
  )
}
function WordCount({ ed, close }) {
  const dialog = useRef(null)
  const [report] = useState(() => {
    const full = textOf(ed)
    const selected =
      ed.getSelectionRange() && !ed.snapshot().selectionCollapsed
        ? ed.query({ type: 'selectedText' })
        : ''
    function measure(text) {
      const content = text.replace(/[\r\n]/g, '')
      const count = words(text)
      return [
        count,
        Array.from(content).length,
        Array.from(content.replace(/\s/gu, '')).length,
        text.split(/\r\n?|\n/).filter((line) => line.trim()).length,
        Math.ceil(count / 220),
      ]
    }
    return {
      full: measure(full),
      selection: selected ? measure(selected) : null,
      pages: ed.getTotalPages(),
    }
  })
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog className="dialog wordReport" aria-label="Word count" ref={dialog} onCancel={close}>
      <div className="actions">
        <h2>Word count</h2>
        <span className="grow" />
        <button className="tool" aria-label="Close word count" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Measure</th>
            {report.selection && <th>Selection</th>}
            <th>Document</th>
          </tr>
        </thead>
        <tbody>
          {[
            'Words',
            'Characters with spaces',
            'Characters without spaces',
            'Non-empty paragraphs',
            'Reading time (min)',
          ].map((label, i) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {report.selection && <td>{report.selection[i].toLocaleString()}</td>}
              <td>{report.full[i].toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {report.pages} {report.pages === 1 ? 'page' : 'pages'} · Reading time assumes 220 words per
        minute.
      </p>
    </dialog>
  )
}
function Footer({
  ed,
  rev,
  status,
  toggleHelp,
  toggleMode,
  focus,
  path,
  toggleSpell,
  showCount,
  showPhrases,
  showCheck,
}) {
  const issues = useProofing(ed, rev)
  const [count, setCount] = useState(0),
    [view, setView] = useState({ page: 1, total: 1, zoom: 100, selected: 0 })
  const [go, setGo] = useState(false)
  useEffect(() => {
    if (!ed) return
    const timer = setTimeout(() => {
      const text = textOf(ed)
      setCount(words(text))
    }, 260)
    return () => clearTimeout(timer)
  }, [ed, rev])
  useEffect(() => {
    if (!ed) return
    let last = ''
    const read = () => {
      if (document.hidden) return
      const page = ed.getCurrentPage('viewport'),
        total = ed.getTotalPages(),
        zoom = Math.round(ed.getZoom() * 100)
      const selected =
        ed.getSelectionRange() && !ed.snapshot().selectionCollapsed
          ? words(ed.query({ type: 'selectedText' }))
          : 0
      const now = [page, total, zoom, selected].join(',')
      if (now !== last) {
        last = now
        setView({ page, total, zoom, selected })
      }
    }
    read()
    const t = setInterval(read, 500)
    return () => clearInterval(t)
  }, [ed])
  const scale = (z) => ed?.setZoom(Math.min(3, Math.max(0.4, z / 100)))
  return (
    <footer className="status">
      <button className="pageNum" title="Go to page" onClick={() => setGo(!go)}>
        Page {view.page} of {view.total}
      </button>
      {go && (
        <form
          className="go"
          onSubmit={(e) => {
            e.preventDefault()
            ed.scrollToPage(Number(e.target.page.value))
            setGo(false)
          }}
        >
          <input
            name="page"
            type="number"
            autoFocus
            min="1"
            max={view.total}
            defaultValue={view.page}
            aria-label="Page number"
            onKeyDown={(e) => {
              if (e.key === 'Escape') setGo(false)
            }}
          />
          <button>Go</button>
        </form>
      )}
      <span className="divide" />
      <button
        className="wordStat"
        title="Word count"
        aria-label={'Word count, ' + count + ' words'}
        disabled={!ed}
        onMouseDown={(e) => e.preventDefault()}
        onClick={showCount}
      >
        {!__MOBILE__ && <span>Word count</span>}
        {view.selected > 0 && <span>{view.selected.toLocaleString()} of</span>}
        <strong>
          {count.toLocaleString()} {count === 1 ? 'word' : 'words'}
        </strong>
      </button>
      <span className="divide" />
      <button
        className={'spellStat' + (issues > 0 ? ' flagged' : '')}
        title="Spelling suggestions (F7)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggleSpell}
      >
        <SpellCheck size={16} />
        Spelling
        {issues === -1 ? ' unavailable' : issues === null ? '' : issues > 0 ? ' · ' + issues : ' ✓'}
      </button>
      <button
        className="phraseStat"
        title="Analyze common AI phrases"
        disabled={!ed}
        onMouseDown={(e) => e.preventDefault()}
        onClick={showPhrases}
      >
        <ScanText size={16} /> AI phrases
      </button>
      <button
        className="phraseStat"
        title="AI Writing Checker"
        disabled={!ed}
        onMouseDown={(e) => e.preventDefault()}
        onClick={showCheck}
      >
        <Activity size={16} /> AI Writing Checker
      </button>
      <span className="fileState" title={path || 'Choose Save to create a DOCX file'}>
        {status === 'Saved' || status === 'Recovery copy saved' ? <Check size={14} /> : null}
        {status}
      </span>
      <span className="grow" />
      {focus && (
        <button className="leave" onClick={toggleMode}>
          Exit focus · F9
        </button>
      )}
      <Tool label="Zoom out" run={() => scale(view.zoom - 10)}>
        <Minus size={15} />
      </Tool>
      <button className="pct" title="Reset to 100%" onClick={() => scale(100)}>
        {view.zoom}%
      </button>
      <Tool label="Zoom in" run={() => scale(view.zoom + 10)}>
        <Plus size={15} />
      </Tool>
      <Tool label="Fit to window" run={() => ed?.setZoomMode('auto')}>
        <Maximize size={14} />
      </Tool>
      <Tool label="Keyboard shortcuts (F1)" run={toggleHelp}>
        <Keyboard size={17} />
      </Tool>
    </footer>
  )
}
// The editor owns document content. React stores the small UI state only.
// Capture the revision *before* serialisation so a later change stays dirty.
export default function Editor({ file, toast }) {
  const [phraseScope, setPhraseScope] = useState(null)
  const ReviewDialog = phraseScope?.check ? PatternCheck : PhraseReport
  function showPhrases() {
    openReview(false)
  }
  function showCheck() {
    openReview(true)
  }
  function openReview(check) {
    if (!ed) return
    const selected =
      ed.getSelectionRange() && !ed.snapshot().selectionCollapsed
        ? ed.query({ type: 'selectedText' })
        : ''
    setFind(null)
    setSpell(false)
    setPhraseScope({ selected, check })
  }
  function* readDocument() {
    // Field results and accepted text match Word count and spelling. A
    // discontinuous run can still be read even when it cannot be selected.
    let n = 0
    for (const p of ed.getParagraphs({ fields: 'result' })) {
      yield {
        text: p.acceptedText,
        location: 'Paragraph ' + ++n,
        select(from, to) {
          const ranges = acceptedTextRanges(p, from, to)
          if (!ranges.length || !ed.selectMatch(ranges[0]).ok) {
            toast('This passage cannot be selected. Use Find to locate the text.')
          } else ed.focus()
        },
      }
    }
  }
  const [countOpen, setCountOpen] = useState(false)
  const showCount = () => setCountOpen(true)
  const [info, setInfo] = useState({ path: file.path, name: file.name }),
    [ed, setEd] = useState(null),
    [rev, setRev] = useState(0)
  const [dark, setDark] = useState(() => localStorage.getItem('dark') === 'true')
  const [find, setFind] = useState(null)
  const [focus, setFocus] = useState(false),
    [help, setHelp] = useState(false),
    [spell, setSpell] = useState(false)
  const [printing, setPrinting] = useState(false),
    [status, setStatus] = useState(
      file.readOnly
        ? 'Read-only file · Save As'
        : file.dirty
          ? 'Recovered copy'
          : file.path
            ? 'Saved'
            : 'New document'
    )
  const fonts = useFonts(localFaces)
  const serial = useRef(0),
    dirty = useRef(file.dirty),
    saving = useRef(false),
    lastDraft = useRef(-1),
    active = useRef(null),
    undoPrint = useRef(null)
  const changed = useCallback((change) => {
    if (change.source === 'load' || !active.current) return
    dirty.current = true
    const rev = ++serial.current
    setRev(rev)
    setStatus('Unsaved changes')
    send('changed', { rev })
  }, [])
  const ready = useCallback((editor) => {
    if (editor.snapshot().parseError) {
      setStatus('Unable to open')
      return
    }
    active.current = editor
    setEd(editor)
    if (!editor.snapshot().editable) setStatus('Viewing only')
    if (__MOBILE__) editor.setZoomMode('auto')
    else requestAnimationFrame(() => editor.focus())
    if (__QA__) window.folioEditor = editor
  }, [])
  async function save(as = false) {
    if (saving.current) return
    if (!ed) {
      send('failed')
      toast('Wait for a document to finish opening.')
      return
    }
    saving.current = true
    send('saveStart')
    setStatus('Saving…')
    try {
      const n = serial.current
      const bytes = await ed.save()
      if (!bytes?.byteLength) throw Error('The editor returned no document data.')
      send('save', {
        as: as || (file.readOnly && info.path === file.path),
        bytes: toBase64(bytes),
        rev: n,
      })
    } catch (error) {
      saving.current = false
      setStatus('Save failed')
      toast('Could not save. ' + error.message)
      send('failed')
    }
  }
  const draft = useEffectEvent(async () => {
    if (!ed || saving.current || !dirty.current || lastDraft.current === serial.current) return
    const rev = serial.current
    try {
      const buf = await ed.save()
      if (dirty.current && !saving.current && rev === serial.current)
        send('draft', { rev, bytes: toBase64(buf), session: file.id })
    } catch {
      toast(shortcut('Recovery copy unavailable. Save your work using Ctrl + S.'))
    }
  })
  useEffect(() => scheduleDraft(() => draft()), [])
  async function print(pdf) {
    if (printing || !ed) return
    setPrinting(true)
    try {
      const { width, height, undo } = await preparePrint(ed)
      if (pdf) {
        undoPrint.current = undo
        send('pdf', { width, height })
      } else {
        try {
          window.print()
        } finally {
          undo()
          setPrinting(false)
        }
      }
    } catch (error) {
      toast(error.message)
      setPrinting(false)
    }
  }
  function showFind(replace) {
    if (ed) {
      setFind(replace ? 'replace' : 'find')
      setSpell(false)
      setFocus(false)
    }
  }
  function closeFind() {
    setFind(null)
    ed?.focus()
  }
  function toggleMode() {
    setFind(null)
    setFocus((v) => !v)
    setSpell(false)
    ed?.focus()
  }
  function toggleSpell() {
    if (ed) {
      setFind(null)
      setSpell((v) => !v)
      setFocus(false)
    }
  }
  function toggleTheme() {
    localStorage.setItem('dark', String(!dark))
    setDark(!dark)
  }
  const receive = useEffectEvent((m) => {
    if (__MOBILE__ && m.type === 'phonePrint') print(true)
    if (__MOBILE__ && m.type === 'phoneFind') showFind(true)
    if (__MOBILE__ && m.type === 'phoneWrite' && ed) {
      const pin = ed.retainSelection()
      send('typePanel', {
        text: ed.query({ type: 'selectedText' }),
        apply(text) {
          const result = ed.exec({ type: 'insertText', text })
          if (!result.ok) toast('Select an editable paragraph first.')
        },
        release() {
          ed.releaseSelection(pin)
        },
      })
    }
    if (m.type === 'saveNow') save()
    if (m.type === 'saved') {
      saving.current = false
      dirty.current = serial.current !== m.rev
      setInfo({ name: m.name, path: m.path })
      setStatus(dirty.current ? 'Unsaved changes' : 'Saved')
      if (info.path !== m.path) toast('Saved to ' + m.path)
    }
    if (m.type === 'cancel') {
      saving.current = false
      setStatus(dirty.current ? 'Unsaved changes' : info.path ? 'Saved' : 'New document')
    }
    if (m.type === 'drafted') {
      lastDraft.current = m.rev
      if (dirty.current && m.rev === serial.current && !saving.current) setStatus('Recovery copy saved')
    }
    if (m.type === 'printDone') {
      undoPrint.current?.()
      undoPrint.current = null
      setPrinting(false)
    }
  })
  useEffect(() => listen((m) => receive(m)), [])
  useEffect(() => {
    if (__MOBILE__ && ed) send('engineReady')
  }, [ed])
  const keyHandler = useEffectEvent((e) => {
    if (countOpen || phraseScope) return
    const k = e.key.toLowerCase()
    const actions = {
      f: () => showFind(false),
      h: () => showFind(true),
      s: () => save(e.shiftKey),
      o: () => send('open'),
      n: () => send('new', { key: 'blank' }),
      p: () => print(false),
      w: () => send('close'),
    }
    let action =
      mac && e.metaKey && e.altKey && k === 'f'
        ? () => showFind(true)
        : mod(e) && (!mac || k !== 'h')
          ? actions[k]
          : k === 'f9'
            ? toggleMode
            : k === 'f7'
              ? toggleSpell
              : k === 'f1'
                ? () => setHelp((x) => !x)
                : null
    if (k === 'escape') {
      if (help) action = () => setHelp(false)
      else if (find) action = closeFind
      else if (spell)
        action = () => {
          setSpell(false)
          ed?.focus()
        }
      else if (focus) action = toggleMode
    }
    if (action) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!printing) action()
    }
  })
  useEffect(() => {
    const key = (e) => keyHandler(e)
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])
  const fileMenu = [
    <M.File key="file" preset={false}>
      <M.Row shortcut={shortcut('Ctrl+N')} onSelect={() => send('new', { key: 'blank' })}>
        New document
      </M.Row>
      <M.Row onSelect={() => send('home')}>Templates and recent files</M.Row>
      <M.Open />
      <M.Separator />
      <M.Save />
      <M.Row shortcut={shortcut('Ctrl+Shift+S')} onSelect={() => save(true)}>
        Save as…
      </M.Row>
      <M.Row onSelect={() => print(true)}>Export PDF…</M.Row>
      <M.Row onSelect={() => ed && send('txt', { text: textOf(ed) })}>Save a plain text copy…</M.Row>
      {info.path && <M.Row onSelect={() => send('folder')}>Open containing folder</M.Row>}
      <M.Separator />
      <M.PageSetup />
      <M.Row shortcut={shortcut('Ctrl+P')} onSelect={() => print(false)}>
        Print…
      </M.Row>
      <M.Separator />
      <M.Row onSelect={() => send('setup')}>Make Folio the default…</M.Row>
      <M.Row shortcut={shortcut('Ctrl+W')} onSelect={() => send('close')}>
        Close
      </M.Row>
    </M.File>,
    <M.Menu key="tools" id="tools" label="Tools" preset={false}>
      <M.Row shortcut={shortcut('Ctrl+F')} onSelect={() => showFind(false)}>
        Find…
      </M.Row>
      <M.Row shortcut={shortcut('Ctrl+H')} onSelect={() => showFind(true)}>
        Find and replace…
      </M.Row>
      <M.Row shortcut="F7" onSelect={toggleSpell}>
        Check spelling
      </M.Row>
      <M.Row onSelect={showCount}>Word count</M.Row>
      <M.Row onSelect={showPhrases}>AI phrases</M.Row>
      <M.Row onSelect={showCheck}>AI Writing Checker</M.Row>
      <M.Separator />
      <M.Row shortcut="F9" onSelect={toggleMode}>
        Focus mode
      </M.Row>
      <M.Row onSelect={toggleTheme}>{dark ? 'Light theme' : 'Dark theme'}</M.Row>
      <M.Row shortcut="F1" onSelect={() => setHelp(true)}>
        Keyboard shortcuts
      </M.Row>
    </M.Menu>,
  ]
  const left = () => (
    <Tool cls="folioHome" label="Folio home, templates and saved copies" run={() => send('home')}>
      <img src="logo.png" width="38" height="38" alt="Folio" />
    </Tool>
  )
  const right = () => (
    <div className="topTools">
      <Tool label={shortcut('New document (Ctrl+N)')} run={() => send('new', { key: 'blank' })}>
        <FilePlus2 size={19} />
      </Tool>
      <Tool label={shortcut('Open (Ctrl+O)')} run={() => send('open')}>
        <FolderOpen size={19} />
      </Tool>
      <Tool label={shortcut('Print (Ctrl+P)')} run={() => print(false)}>
        <Printer size={18} />
      </Tool>
      <Tool label="Export PDF" run={() => print(true)}>
        <FileDown size={19} />
      </Tool>
      <span className="divide" />
      <Tool label="Check spelling (F7)" run={toggleSpell} cls={spell ? 'on' : ''}>
        <SpellCheck size={20} />
      </Tool>
      <Tool label="Focus mode (F9)" run={toggleMode}>
        <Focus size={18} />
      </Tool>
      <Tool label={dark ? 'Light theme' : 'Dark theme'} run={toggleTheme}>
        {dark ? <Sun size={18} /> : <Moon size={17} />}
      </Tool>
      <button
        className="saveBtn"
        onClick={() => save()}
        disabled={!ed}
        title={shortcut('Save (Ctrl+S)')}
      >
        <Save size={16} /> Save
      </button>
    </div>
  )
  return (
    <div className={'editing' + (dark ? ' night' : '') + (focus ? ' focus' : '')}>
      <div className="writing">
        <div className="canvas">
          <DocxEditor
            document={file.data}
            fonts={fonts}
            mode="edit"
            locale="en-NZ"
            colorMode={dark ? 'dark' : 'light'}
            rulers={!focus && !__MOBILE__}
            title={info.name}
            onReady={ready}
            onChange={changed}
            onOpen={() => send('open')}
            onSave={() => save()}
            renderTitleBarLeft={__MOBILE__ ? () => null : left}
            renderTitleBarRight={__MOBILE__ ? () => null : right}
            menu={{ reportIssue: false, children: fileMenu }}
          />
        </div>
        {find && <Find ed={ed} rev={rev} replace={find === 'replace'} close={closeFind} toast={toast} />}
        {spell && <Spelling ed={ed} rev={rev} close={() => setSpell(false)} toast={toast} />}
      </div>
      <Footer
        showPhrases={showPhrases}
        showCheck={showCheck}
        showCount={showCount}
        toggleSpell={toggleSpell}
        ed={ed}
        rev={rev}
        status={status}
        path={info.path}
        toggleHelp={() => setHelp((x) => !x)}
        toggleMode={toggleMode}
        focus={focus}
      />
      {phraseScope && ed && (
        <ReviewDialog
          source="Document"
          selection={phraseScope.selected}
          read={readDocument}
          close={() => setPhraseScope(null)}
        />
      )}
      {countOpen && ed && <WordCount ed={ed} close={() => setCountOpen(false)} />}
      {help && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHelp(false)
          }}
        >
          <section className="dialog" role="dialog" aria-label="Keyboard shortcuts" aria-modal="true">
            <div className="actions">
              <h2>Keyboard shortcuts</h2>
              <span className="grow" />
              <button autoFocus className="tool" onClick={() => setHelp(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <Shortcuts />
            <p>
              Press {shortcut('Ctrl + S')} to update the document. Recovery copies stay on this device
              and appear under Saved copies if Folio closes unexpectedly.
            </p>
            <button className="primary" onClick={() => send('setup')}>
              <Monitor size={16} />
              Make Folio the default
            </button>
          </section>
        </div>
      )}
      {printing && (
        <div className="veil">
          <div className="preparing">
            <LoaderCircle size={19} />
            Preparing pages…
          </div>
        </div>
      )}
    </div>
  )
}
