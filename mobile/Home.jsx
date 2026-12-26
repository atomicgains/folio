import PatternCheck from '../src/PatternCheck'
import { Activity } from 'lucide-react'
import React, { useState } from 'react'
import {
  FolderOpen,
  ArrowUpRight,
  Check,
  CloudOff,
  CircleHelp,
  FileText,
  Presentation,
  File,
  Trash2,
  Ellipsis,
  History,
  ChevronRight,
  Plus,
  Download,
  Smartphone,
  ShieldCheck,
  X,
} from 'lucide-react'
import { extension } from './files'
export const templates = {
  blank: ['Blank document', 'docx'],
  slides: ['Blank slides', 'pptx'],
  brief: ['Project brief', 'docx'],
  pitch: ['Project update', 'pptx'],
  letter: ['Letter', 'docx'],
  meeting: ['Meeting notes', 'docx'],
  resume: ['Résumé', 'docx'],
}
export function Sheet({ title, close, children }) {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="sheetMobile"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button className="mIcon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
export default function PhoneHome({
  pick,
  create,
  items,
  resume,
  restore,
  exportStored,
  remove,
  offline,
  install,
  showHelp,
  closeHelp,
}) {
  const [checking, setChecking] = useState(false)
  const [more, setMore] = useState(false)
  const [selected, select] = useState(null)
  const timestamp = (time) =>
    new Date(time).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  return (
    <main className="phoneHome">
      <div className="homeWrap">
        <header className="mMast">
          <img src="./logo.png" width="37" height="37" alt="" />
          <b>Folio</b>
          <span className={'offlineBadge ' + (offline === true ? 'ready' : '')} role="status">
            {offline === true ? <Check size={15} /> : <CloudOff size={15} />}
            {offline === true
              ? 'Offline ready'
              : offline === null
                ? 'Preparing offline…'
                : 'Online only'}
          </span>
          <button className="mIcon" onClick={showHelp} aria-label="Help and installation">
            <CircleHelp size={22} />
          </button>
        </header>
        <button className="pickCard" onClick={pick}>
          <span className="openGlyph">
            <FolderOpen size={25} />
          </span>
          <span className="pickTitle">
            Open a file <ArrowUpRight size={23} />
          </span>
          <span className="pickCaption">DOCX, PDF or PPTX</span>
          <span className="paperFan" aria-hidden="true">
            <span className="fanPDF">
              <b>PDF</b>
            </span>
            <span className="fanPPT">
              <b>PPTX</b>
            </span>
            <span className="fanDoc">
              <b>DOCX</b>
              <i />
              <i />
              <i />
              <i />
            </span>
          </span>
        </button>
        <button className="phoneChecker" onClick={() => setChecking(true)}>
          <Activity size={20} />
          AI Writing Checker
          <ChevronRight size={18} />
        </button>
        {checking && <PatternCheck close={() => setChecking(false)} />}
        <div className="mSection">
          <h2>Create</h2>
          <button className="mText" onClick={() => setMore(!more)} aria-expanded={more}>
            {more ? 'Show less' : 'Templates'} <ChevronRight size={16} />
          </button>
        </div>
        <div className="mTemplates">
          {Object.entries(templates)
            .slice(0, more ? 7 : 2)
            .map(([key, [name, format]]) => (
              <button className="mTemplate" key={key} onClick={() => create(key)}>
                <span className={'mType ' + format}>
                  {format === 'docx' ? <FileText /> : <Presentation />}
                </span>
                <Plus className="mPlus" size={18} />
                <b>{name}</b>
              </button>
            ))}
        </div>
        <div className="mSection">
          <h2>On this device</h2>
          {items.length > 0 && <small>{items.length} saved</small>}
        </div>
        {items.length === 0 ? (
          <section className="mEmpty">
            <File size={23} />
            <div>
              <b>No saved files yet</b>
              <p>Your saved copies and recovery drafts will appear here.</p>
            </div>
          </section>
        ) : (
          <ul className="mFiles">
            {items.map((item) => (
              <li key={item.id}>
                <button onClick={() => resume(item)}>
                  <span className={'mType ' + extension(item.name)}>
                    {extension(item.name) === 'pptx' ? <Presentation /> : <FileText />}
                  </span>
                  <span>
                    <b>{item.name}</b>
                    <small>
                      {item.draft ? 'Recovery draft · ' : ''}
                      {new Date(item.time).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}{' '}
                      · {Math.ceil(item.size / 1024)} KB
                    </small>
                  </span>
                </button>
                <button
                  className="mIcon"
                  aria-label={'File options for ' + item.name}
                  onClick={() => select(item)}
                >
                  <Ellipsis size={21} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {!window.matchMedia('(display-mode: standalone)').matches && !navigator.standalone && (
          <button className="mInstall" onClick={install}>
            <Smartphone size={20} />
            <span>Add Folio to your home screen</span>
            <ChevronRight size={16} />
          </button>
        )}
        <p className="mPrivate">
          <ShieldCheck size={15} /> Files are edited on this device.
        </p>
        <footer>
          <a href="./notices.txt" target="_blank" rel="noopener noreferrer">
            Open-source licences
          </a>
        </footer>
        {selected && (
          <Sheet title="File options" close={() => select(null)}>
            <h3 className="mFileTitle">{selected.name}</h3>
            <p>
              {selected.draft ? 'Recovery draft' : 'Saved'} · {timestamp(selected.time)}
            </p>
            <button
              className="mPrimary"
              onClick={() => {
                select(null)
                exportStored(selected, false)
              }}
            >
              <Download size={18} /> Download current copy
            </button>
            {selected.previous && (
              <>
                <h3 className="mVersion">
                  <History size={18} /> {selected.draft ? 'Last manual save' : 'Previous save'}
                </h3>
                <p>
                  {timestamp(selected.previous.time)} · {Math.ceil(selected.previous.size / 1024)} KB
                </p>
                <button
                  className="mSecondary"
                  onClick={() => {
                    select(null)
                    restore(selected)
                  }}
                >
                  <FolderOpen size={18} /> Open previous as a copy
                </button>
                <button
                  className="mSecondary"
                  onClick={() => {
                    select(null)
                    exportStored(selected, true)
                  }}
                >
                  <Download size={18} /> Download previous version
                </button>
                <p>Opening an earlier version leaves the current file untouched.</p>
              </>
            )}
            <button
              className="mSecondary mRemove"
              onClick={() => {
                select(null)
                remove(selected)
              }}
            >
              <Trash2 size={17} /> Delete from this device
            </button>
          </Sheet>
        )}
        {closeHelp && (
          <Sheet title="Folio on your phone" close={closeHelp}>
            <h3>Install once</h3>
            <p>
              On iPhone, open this page in Safari, tap Share, then Add to Home Screen. Turn on Open as
              Web App if shown. On Android, open Chrome’s menu and choose Add to Home screen or Install
              app.
            </p>
            <p>
              Open the installed app while online. Wait until you see <strong>Offline ready</strong>{' '}
              before going offline. A browser can clear offline storage to free up space.
            </p>
            <h3>Read and edit</h3>
            <p>
              Open a file up to 24 MB. Swipe the tools sideways for more commands. For a larger view,
              turn your phone sideways. Complex Office layouts may vary. Keep your original.
            </p>
            <h3>Save a copy</h3>
            <p>
              Save keeps a working copy in this browser. Download or share a separate copy to Files to
              keep it permanently. Changes do not overwrite your original.
            </p>
            <p>
              Drafts, file names and saved signatures stay in this browser. Anyone with access to this
              unlocked session can use them. Tap the three dots beside a file to download it, open the
              previous save as a separate copy or delete both versions. Use Sign to manage saved
              signatures.
            </p>
            <button className="mPrimary" onClick={closeHelp}>
              <Check size={18} /> Got it
            </button>
          </Sheet>
        )}
      </div>
    </main>
  )
}
