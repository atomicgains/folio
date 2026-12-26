import { mac, mod, shortcut } from './bridge'
import PatternCheck from './PatternCheck'
import { Activity } from 'lucide-react'
import React, { useState, useEffect } from 'react'
import {
  Presentation,
  FolderOpen,
  FilePenLine,
  House,
  History,
  Settings2,
  FileText,
  Search,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Monitor,
  ShieldCheck,
  Keyboard,
  ChevronRight,
  X,
  BookOpen,
  Folder,
  FilePlus2,
  Clock3,
  Archive,
  Check,
} from 'lucide-react'
import { send, listen } from './bridge'
const templates = [
  ['blank', 'Blank document', '', ''],
  ['letter', 'Letter', 'Your name', 'blue'],
  ['meeting', 'Meeting notes', 'Meeting name', 'jade'],
  ['brief', 'Project brief', 'Project name', 'orange'],
  ['resume', 'Résumé', 'Your name', 'purple'],
]
const shortcuts = [
  ['New document', 'Ctrl + N'],
  ['Open a file', 'Ctrl + O'],
  ['Save', 'Ctrl + S'],
  ['Save as', 'Ctrl + Shift + S'],
  ['Print', 'Ctrl + P'],
  ['Find', 'Ctrl + F'],
  ['Find and replace', 'Ctrl + H'],
  ['Spelling', 'F7'],
  ['Focus mode', 'F9'],
  ['Keyboard shortcuts', 'F1'],
  ['Undo', 'Ctrl + Z'],
  ['Close window', 'Ctrl + W'],
]
export function Shortcuts() {
  return (
    <div className="keys">
      {shortcuts.map(([title, key]) => (
        <div key={title}>
          {title}
          <kbd>{shortcut(key)}</kbd>
        </div>
      ))}
    </div>
  )
}
function Lines({ n = 3 }) {
  return (
    <div className="lines">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}
function Preview({ item: [id, label, heading, color] }) {
  return (
    <button className={'preview ' + color} onClick={() => send('new', { key: id })}>
      <div className={'swatch ' + id} aria-hidden="true">
        <div className="sheet">
          {id === 'blank' ? (
            <Plus size={34} strokeWidth={1.5} />
          ) : (
            <>
              {['meeting', 'brief'].includes(id) && <small>{label.toUpperCase()}</small>}
              <strong>{heading}</strong>
              <Lines n={1} />
              {id === 'letter' ? (
                <>
                  <Lines n={2} />
                  <Lines n={4} />
                  <Lines n={2} />
                  <i className="signature" />
                </>
              ) : (
                <>
                  <b />
                  <Lines n={id === 'resume' ? 3 : 2} />
                  <b />
                  <Lines n={2} />
                  {id === 'resume' ? (
                    <>
                      <b />
                      <Lines n={2} />
                    </>
                  ) : (
                    <div className="gridbox" />
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
      <span>{label}</span>
    </button>
  )
}
function FileList({ data, copies }) {
  const [filter, setFilter] = useState('')
  const files = data.filter((f) => f.name.toLowerCase().includes(filter.toLowerCase()))
  return (
    <>
      <div className="sectionTitle">
        <h2>{copies ? 'Saved copies' : 'Recent documents'}</h2>
        {data.length > 0 && (
          <label className="search">
            <Search size={16} />
            <input
              placeholder="Search by name"
              aria-label="Search by name"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            {filter && (
              <button aria-label="Clear search" onClick={() => setFilter('')}>
                <X size={14} />
              </button>
            )}
          </label>
        )}
      </div>
      {copies && (
        <p className="note">
          Open a copy to review it, then use Save As to keep it. Folio stores up to five previous
          versions per document and 100 versions in total. Recovery files also appear here after an
          interruption.
        </p>
      )}
      {files.map((f) => (
        <button
          key={f.path}
          className="fileRow"
          title={f.path}
          onClick={() => send('recent', { path: f.path })}
        >
          <span
            className={
              f.path.toLowerCase().endsWith('.pptx')
                ? 'docIcon pptIcon'
                : f.path.toLowerCase().endsWith('.pdf')
                  ? 'docIcon pdfIcon'
                  : 'docIcon'
            }
          >
            {f.path.toLowerCase().endsWith('.pptx') ? (
              <Presentation size={19} />
            ) : f.path.toLowerCase().endsWith('.pdf') ? (
              'PDF'
            ) : (
              <FileText size={20} />
            )}
          </span>
          <span className="meta">
            <strong>{f.name}</strong>
            <small>{copies ? (f.recovery ? 'Recovery file' : 'Previous version') : f.folder}</small>
          </span>
          <time>{f.date}</time>
          <ChevronRight size={16} />
        </button>
      ))}
      {!files.length &&
        (filter ? (
          <div className="empty">No matching documents</div>
        ) : copies ? (
          <div className="empty">
            <Archive size={30} />
            <strong>No saved copies yet</strong>
            <span>Earlier versions appear here when you save over a document.</span>
          </div>
        ) : (
          <button className="empty start" onClick={() => send('open')}>
            <span className="stack">
              <FileText size={30} />
            </span>
            <strong>Open your first file</strong>
            <span>Choose a DOCX, PPTX or PDF file on this device. It will appear here next time.</span>
            <span className="textLink">
              Browse files <ArrowRight size={15} />
            </span>
          </button>
        ))}
    </>
  )
}
function Settings({ registered }) {
  const [license, setLicense] = useState('')
  const [defaults, setDefaults] = useState(null)
  useEffect(() => {
    if (mac) return
    const refresh = () => send('fileDefaults')
    const off = listen((reply) => {
      if (reply.type === 'fileDefaults') setDefaults(reply)
    })
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      off()
    }
  }, [])
  return (
    <div className="settings">
      <h1>Settings</h1>
      {mac ? (
        <>
          <h2>Open files with Folio</h2>
          <p>
            Move Folio to Applications. In Finder, select a file and press ⌘I. Under Open with, select
            Folio and choose Change All. Repeat for DOCX, PPTX and PDF.
          </p>
        </>
      ) : (
        <>
          <h2>Windows integration</h2>
          <section className="handlerList" aria-label="Current Windows defaults" aria-live="polite">
            {defaults?.items.map(({ type, label, active }) => (
              <div key={type} className={active ? 'isDefault' : ''}>
                <b>{type.toUpperCase()}</b>
                <span>
                  {active && <Check size={15} />}
                  {label}
                </span>
              </div>
            ))}
          </section>
          <p>
            Choose Folio for .docx, .pptx or .pdf in Default Apps. You can also right-click a document in
            Explorer, select Open with, choose Folio and click Always.
          </p>
          <button className="primary" onClick={() => send('setup')}>
            <Monitor size={17} />
            Open Default Apps <ArrowUpRight size={15} />
          </button>
          {(defaults?.registered ?? registered) && (
            <button className="linkBtn" onClick={() => send('unregister')}>
              Remove Windows integration
            </button>
          )}
        </>
      )}
      <h2>Local storage</h2>
      <p>
        Folio keeps recent paths, backups and recovery files in your local profile. Clearing the recent
        list leaves the documents and copies intact. Use the storage folder to manage the copies.
      </p>
      <div className="actions">
        <button className="secondary" onClick={() => send('folder')}>
          <Folder size={16} />
          Storage folder
        </button>
        <button className="secondary" onClick={() => send('clear')}>
          Clear recent list
        </button>
      </div>
      <h2>Keyboard shortcuts</h2>
      <Shortcuts />
      <h2>About Folio</h2>
      <p>
        Folio 3.6 for {mac ? 'macOS' : 'Windows x64'}. Word and PowerPoint editing use EigenPal editors.
        PDF editing uses EmbedPDF. Saved signature libraries use{' '}
        {mac ? 'macOS Keychain protection' : 'Windows Data Protection'}. Complex layouts and unavailable
        fonts can look different in other editors. Save a copy when layout is critical.
      </p>
      <button
        className="textLink"
        onClick={async () => setLicense(license ? '' : await (await fetch('notices.txt')).text())}
      >
        <BookOpen size={16} />
        {license ? 'Hide' : 'View'} third-party notices
      </button>
      {license && <pre>{license}</pre>}
    </div>
  )
}
export default function Home({ data }) {
  const [checking, setChecking] = useState(false)
  const [page, setPage] = useState('home')
  const nav = [
    ['home', 'Home', House],
    ['copies', 'Saved copies', History],
    ['settings', 'Settings', Settings2],
  ]
  useEffect(() => {
    const key = (e) => {
      if (e.target?.closest?.('.patternCheck')) return
      if (mod(e) && ['o', 'n'].includes(e.key.toLowerCase())) {
        e.preventDefault()
        if (e.key.toLowerCase() === 'n') send('new', { key: 'blank' })
        else send('open')
      }
      if (e.key === 'F1') {
        e.preventDefault()
        setPage('settings')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <div className="home">
      {checking && <PatternCheck close={() => setChecking(false)} />}
      <aside className="rail">
        <div className="brand">
          <img src="logo.png" width="38" height="38" alt="" />
          Folio
        </div>
        <button className="browse" onClick={() => send('open')}>
          <FolderOpen size={19} />
          Open file <kbd>{shortcut('Ctrl O')}</kbd>
        </button>
        <button className="pdfShortcut" onClick={() => send('openPdf')}>
          <FilePenLine size={18} />
          Edit &amp; sign PDF
        </button>
        <button className="pdfShortcut" onClick={() => send('new', { key: 'slides' })}>
          <Presentation size={18} />
          New slides
        </button>
        <button className="pdfShortcut writingShortcut" onClick={() => setChecking(true)}>
          <Activity size={18} />
          AI Writing Checker
        </button>
        <nav>
          {nav.map(([id, label, Icon]) => (
            <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}>
              <Icon size={18} />
              {label}
              {id === 'copies' && data.copies.some((f) => f.recovery) && <i />}
            </button>
          ))}
        </nav>
        <div className="grow" />
        <button className="defaults" onClick={() => send('setup')}>
          <span>
            <Monitor size={19} />
            <ArrowUpRight size={16} />
          </span>
          <strong>Make Folio the default</strong>
          <small>
            {mac ? 'Choose Folio in Finder with Get Info.' : 'Choose a file type in Windows Settings.'}
          </small>
        </button>
        <div className="local">
          <ShieldCheck size={16} />
          Works offline
        </div>
      </aside>
      <main className="hub" key={page}>
        <div className="inner">
          {page === 'home' ? (
            <>
              <div className="welcome">
                <h1>New document</h1>
                <span>
                  <Keyboard size={16} />
                  {shortcut('Ctrl + N')} for a blank page
                </span>
              </div>
              <div className="cards">
                {templates.map((x) => (
                  <Preview key={x[0]} item={x} />
                ))}
              </div>
              <div className="deckChoices">
                <div>
                  <h2>Presentations</h2>
                  <small>Start a PowerPoint file</small>
                </div>
                <button onClick={() => send('new', { key: 'slides' })}>
                  <span className="slideBlank">
                    <Plus size={19} />
                  </span>
                  Blank slides
                </button>
                <button onClick={() => send('new', { key: 'pitch' })}>
                  <span className="slidePitch">
                    <i />
                    <i />
                  </span>
                  Project update
                </button>
              </div>
              {data.copies.some((f) => f.recovery) && (
                <button className="restore" onClick={() => setPage('copies')}>
                  <Clock3 size={18} />
                  Review recovered documents
                  <ChevronRight size={16} />
                </button>
              )}
              <FileList data={data.files} />
            </>
          ) : page === 'copies' ? (
            <FileList data={data.copies} copies />
          ) : (
            <Settings registered={data.registered} />
          )}
        </div>
      </main>
    </div>
  )
}
