import { mac, mod, shortcut, scheduleDraft } from './bridge'
import PdfTools from './PdfTools'
import PhraseReport from './PhraseReport'
import PatternCheck from './PatternCheck'
import AdvancedPdf from './AdvancedPdf'
import React, { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  FolderOpen,
  LayoutGrid,
  ScanText,
  Activity,
  PenLine,
  PanelsTopLeft,
  Printer,
  Save,
  SaveAll,
  Type,
  Replace,
  ChevronLeft,
  CircleHelp,
  ShieldCheck,
  Check,
  X,
  FilePlus2,
  Moon,
  Sun,
  LoaderCircle,
  FileText,
} from 'lucide-react'
import { send, listen, fromBase64, toBase64, wait } from './bridge'

const requests = new Map()
function libraryRequest(action, id = '', bytes) {
  const token = crypto.randomUUID()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      requests.delete(token)
      reject(Error('No response from Folio.'))
    }, 18000)
    requests.set(token, { resolve, reject, timer })
    send('marks', { action, id, token, bytes: bytes ? toBase64(bytes) : '' })
  })
}
function signatureStorage(toast) {
  const run = async (action, id, b) => {
    try {
      return await libraryRequest(action, id, b)
    } catch (e) {
      toast('Signature library could not be updated. ' + e.message)
      throw e
    }
  }
  return {
    list: async () => (await run('list')).map((m) => ({ id: m.id, bytes: fromBase64(m.bytes) })),
    put: (id, bytes) => run('put', id, bytes),
    delete: (id) => run('delete', id),
  }
}

function Action({ label, tip, icon: Icon, click, kind = '', disabled = false }) {
  return (
    <button
      className={'pdfAction ' + kind}
      disabled={disabled}
      title={tip || label}
      aria-label={tip || label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={click}
    >
      <Icon size={17} strokeWidth={1.8} />
      {label && <span>{label}</span>}
    </button>
  )
}
function PdfHelp({ close }) {
  return (
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className="dialog pdfGuide" role="dialog" aria-modal="true" aria-label="PDF tools">
        <div className="actions">
          <h2>Working with a PDF</h2>
          <span className="grow" />
          <button autoFocus className="tool" aria-label="Close" onClick={close}>
            <X size={18} />
          </button>
        </div>
        <h3>Fill and sign</h3>
        <p>
          Click a form field to fill it. For a flat or scanned form, choose Add text and click on the
          page. Choose Sign to create a signature or initials, then click where they belong. Select the
          mark to move, resize or delete it.
        </p>
        <h3>Change existing words</h3>
        <p>
          Select a word or part of a printed line with the pointer, then choose Replace text. This fits
          the new text into the selected area. It works on selectable text with a plain background. Scans
          need an added text box.
        </p>
        <h3>Review and organise</h3>
        <p>
          Use the toolbar for highlights, comments, drawing, stamps and form design. Open Pages for
          rotation, deletion, duplication, reordering and inserting pages from other PDFs.
        </p>
        <h3>Keep an original</h3>
        <p>
          {shortcut('Ctrl + S')} saves this document. {shortcut('Ctrl + Shift + S')} saves a separate
          copy. Editing a certified PDF may invalidate a digital signature. Visual signatures can be
          copied from a finished document.
        </p>
        <div className="pdfPrivacy">
          <ShieldCheck size={18} />
          {__MOBILE__
            ? 'Saved marks stay in this browser on this device.'
            : 'Saved marks are encrypted for your local account.'}{' '}
          Remove them in Sign. Signed documents and their backups retain the placed marks.
        </div>
      </section>
    </div>
  )
}
function ReplaceDialog({ selection, commit, close }) {
  const [text, setText] = useState(selection.original),
    [font, setFont] = useState('Helvetica'),
    [color, setColor] = useState('#161a21'),
    [fill, setFill] = useState('#ffffff')
  const [pending, setPending] = useState(false),
    [error, setError] = useState('')
  return (
    <div className="veil">
      <form
        className="dialog pdfReplace"
        role="dialog"
        aria-modal="true"
        aria-label="Replace selected text"
        onSubmit={async (e) => {
          e.preventDefault()
          if (pending) return
          setPending(true)
          setError('')
          try {
            await commit({ text, font, color, fill })
            close()
          } catch (e) {
            setError(e.message)
            setPending(false)
          }
        }}
      >
        <div className="actions">
          <h2>Replace selected text</h2>
          <span className="grow" />
          <button type="button" className="tool" aria-label="Cancel" disabled={pending} onClick={close}>
            <X size={18} />
          </button>
        </div>
        <p>Selected on page {selection.number}</p>
        <blockquote>{selection.original}</blockquote>
        <label>
          New text
          <input
            className="replacement"
            autoFocus
            onFocus={(e) => e.target.select()}
            value={text}
            maxLength={320}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="pdfOptions">
          <label>
            Font
            <select value={font} onChange={(e) => setFont(e.target.value)}>
              {['Helvetica', 'Helvetica-Bold', 'Times-Roman', 'Times-Bold', 'Courier'].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Text
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
          <label>
            Background
            <input type="color" value={fill} onChange={(e) => setFill(e.target.value)} />
          </label>
        </div>
        <div className="pdfWarning">
          This removes the content inside the selected area and fits the replacement to the same space.
          It can affect nearby graphics and clears the PDF undo history. Use Save as to keep the
          original.
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button className="secondary" type="button" disabled={pending} onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            type="submit"
            disabled={pending || !text.trim() || text === selection.original}
          >
            {pending ? 'Replacing…' : 'Replace text'}
          </button>
        </div>
      </form>
    </div>
  )
}
export default function PdfEditor({ file, toast }) {
  const container = useRef(null),
    instance = useRef(null),
    view = useRef(null),
    working = useRef(false),
    serial = useRef(0),
    dirty = useRef(file.dirty),
    lastDraft = useRef(-1)
  const [info, setInfo] = useState({ name: file.name, path: file.path }),
    [ready, setReady] = useState(false),
    [failed, setFailed] = useState(''),
    [help, setHelp] = useState(false),
    [tools, setTools] = useState(false),
    [advanced, setAdvanced] = useState(null),
    [edit, setEdit] = useState(null)
  const [status, setStatus] = useState('Opening PDF…'),
    [pages, setPages] = useState(0),
    [saving, setSaving] = useState(false),
    [dark, setDark] = useState(() => localStorage.getItem('pdfDark') === 'true')
  const rewrite = useRef(false),
    wasSigned = useRef(false),
    recentSelection = useRef(null),
    doingEdit = useRef(false)
  const theme = (dark) => ({
    preference: dark ? 'dark' : 'light',
    accent: dark ? '#84bcff' : '#205bd6',
    light: { canvas: '#ecedf0', background: '#ffffff' },
    tokens: { font: '"Segoe UI", sans-serif', radius: '7px' },
  })
  const [phrases, setPhrases] = useState(false)
  const [check, setCheck] = useState(null)
  async function checkPDF() {
    try {
      const sel = instance.current.get('selection')
      if (!sel.canCopy()) throw Error('This PDF does not allow text copying.')
      const range = sel.getRange() || recentSelection.current
      recentSelection.current = null
      const text = range ? await sel.readTextInRange(range) : ''
      setCheck({ text })
    } catch (e) {
      toast(e.message || 'Unable to read the PDF selection.')
    }
  }
  async function* readPages(signal, progress) {
    const viewer = instance.current
    const selection = viewer.get('selection')
    if (!selection.canCopy()) throw Error('This PDF does not allow text copying.')
    // Use the permission-aware reader without changing the user's selection.
    // Page endpoints clamp to the actual character count in EmbedPDF.
    for (const { ref: page, index } of viewer.documents.listPages()) {
      if (signal.aborted) return
      progress('Reading page ' + (index + 1) + ' of ' + pages + '…')
      const text = await selection.readTextInRange(
        {
          start: { page, index: 0 },
          end: { page, index: Number.MAX_SAFE_INTEGER },
        },
        { signal }
      )
      yield { text, location: 'Page ' + (index + 1) }
    }
  }
  function changed() {
    dirty.current = true
    send('changed', { rev: ++serial.current })
    setStatus('Unsaved changes')
  }
  async function bytes() {
    const doc = instance.current.documents
    if (!doc.canDownload()) throw Error('This PDF does not allow saving.')
    const data = await doc.download(undefined, { mode: rewrite.current ? 'rewrite' : 'incremental' })
    if (!data?.byteLength || !new TextDecoder().decode(data.slice(-1024)).includes('%%EOF'))
      throw Error('The PDF export is incomplete. Please try again.')
    return toBase64(data)
  }
  async function openAdvanced() {
    if (!ready || working.current || doingEdit.current) return
    setTools(false)
    try {
      // Use the exact original bytes for unopened revisions, including encrypted PDFs.
      // Once edited, pass a fresh snapshot with the same redaction policy as Save.
      const data = serial.current ? fromBase64(await bytes()) : new Uint8Array(file.data)
      setAdvanced({ data, name: info.name })
    } catch (e) {
      toast('Cannot make a separate working copy. ' + e.message)
    }
  }
  async function save(as = false) {
    if (working.current) return
    if (!ready || doingEdit.current) {
      send('failed')
      toast('Finish opening or editing the PDF before saving.')
      return
    }
    working.current = true
    setSaving(true)
    send('saveStart')
    setStatus('Saving…')
    try {
      const focused = view.current?.shadowRoot?.activeElement
      if (focused?.matches('input,textarea,[contenteditable]')) focused.blur()
      await wait(55)
      const rev = serial.current
      const content = await bytes()
      send('save', {
        as: as || ((file.readOnly || wasSigned.current) && info.path === file.path),
        bytes: content,
        rev,
      })
    } catch (e) {
      send('failed')
      working.current = false
      setSaving(false)
      setStatus('Could not save')
      toast('Could not save PDF. ' + e.message)
    }
  }
  const draft = useEffectEvent(async () => {
    if (
      !ready ||
      !dirty.current ||
      working.current ||
      doingEdit.current ||
      serial.current === lastDraft.current
    )
      return
    const n = serial.current
    try {
      const data = await bytes()
      if (dirty.current && !working.current && n === serial.current)
        send('draft', { rev: n, bytes: data, session: file.id })
    } catch {
      toast(shortcut('Recovery copy unavailable. Save a copy using Ctrl + Shift + S.'))
    }
  })
  const receive = useEffectEvent((m) => {
    if (m.type === 'marksResult') {
      const task = requests.get(m.token)
      if (!task) return
      requests.delete(m.token)
      clearTimeout(task.timer)
      if (m.failed) toast('Some saved marks could not be unlocked by this account.')
      if (m.error) task.reject(Error(m.error))
      else task.resolve(m.result)
    }
    if (m.type === 'saveNow' && !advanced) save()
    if (m.type === 'saved' || m.type === 'cancel') {
      working.current = false
      setSaving(false)
      if (m.type === 'saved') {
        dirty.current = m.rev !== serial.current
        setInfo({ path: m.path, name: m.name })
        if (info.path !== m.path) toast('Saved ' + m.name)
      }
      setStatus(dirty.current ? 'Unsaved changes' : 'Saved')
    }
    if (m.type === 'drafted' && dirty.current && serial.current === m.rev) {
      lastDraft.current = m.rev
      setStatus('Recovery copy saved')
    }
  })
  useEffect(() => listen((m) => receive(m)), [])
  useEffect(() => scheduleDraft(() => draft()), [])
  const invokeSave = useEffectEvent((as) => save(as))
  async function command(id) {
    try {
      const result = await instance.current?.commands.execute(id)
      if (result?.status === 'refused') toast('This tool is unavailable for the current document.')
    } catch (e) {
      toast('Could not start this tool. ' + e.message)
    }
  }
  const keyEvent = useEffectEvent((e) => {
    const key = e.key.toLowerCase()
    if (tools || advanced || phrases || check) return
    if (edit) {
      if (key === 'escape' && !doingEdit.current) {
        e.preventDefault()
        setEdit(null)
      }
      return
    }
    if (help && key === 'escape') {
      setHelp(false)
      return
    }
    const fn = mod(e)
      ? {
          s: () => save(e.shiftKey),
          o: () => send('open'),
          n: () => send('new', { key: 'blank' }),
          w: () => send('close'),
          p: () => command('document:print'),
          k: () => ready && setTools(true),
        }[key]
      : key === 'f1'
        ? () => setHelp((v) => !v)
        : null
    if (fn) {
      e.preventDefault()
      e.stopImmediatePropagation()
      fn()
    }
  })
  useEffect(() => {
    const fn = (e) => keyEvent(e)
    window.addEventListener('keydown', fn, true)
    return () => window.removeEventListener('keydown', fn, true)
  }, [])
  useEffect(() => {
    let live = true
    const unsubs = []
    const root = container.current
    const press = (e) => {
      if (e.target.closest?.('[aria-label="Replace text"], [aria-label="AI Writing Checker"]')) capture()
      else recentSelection.current = null
    }
    window.addEventListener('pointerdown', press, true)
    unsubs.push(() => window.removeEventListener('pointerdown', press, true))
    window.folioMarkStore = signatureStorage(toast)
    function onReady(v) {
      if (!live) return
      instance.current = v
      const docs = v.documents
      unsubs.push(
        docs.onOpenFailed(({ error }) => {
          setStatus('Unable to open')
          if (__QA__) send('log', { text: 'OPEN FAILED ' + JSON.stringify(error) })
        })
      )
      unsubs.push(docs.onLocked(() => setStatus('Password required')))
      unsubs.push(
        docs.onOpened(({ info }) => {
          if (!live) return
          setReady(true)
          if (__MOBILE__) send('engineReady')
          setPages(info.pageCount)
          setStatus(file.readOnly ? 'Read-only file · Save as' : file.dirty ? 'Recovered copy' : 'Saved')
          unsubs.push(
            docs.onUnsavedChangesChanged((e) => {
              if (e.hasUnsavedChanges) changed()
            })
          )
          unsubs.push(
            docs.onPagesChanged((e) => {
              setPages(e.pages.length)
              changed()
            })
          )
          const subscribe = (name, events, fn) => {
            const p = v.tryGet(name)
            for (const event of events) if (p?.[event]) unsubs.push(p[event](fn))
          }
          subscribe('annotation', ['onCreated', 'onUpdated', 'onDeleted', 'onReordered'], changed)
          subscribe(
            'form',
            ['onValueChanged', 'onFieldCreated', 'onFieldUpdated', 'onFieldDeleted'],
            changed
          )
          subscribe('signature', ['onFilled', 'onCleared', 'onSigned'], changed)
          subscribe('redaction', ['onApplied'], () => {
            rewrite.current = true
            changed()
          })
          const sig = v.tryGet('signature')
          if (sig)
            sig
              .refresh()
              .then(() => {
                wasSigned.current = sig.listSignatures().some((s) => s.signed)
              })
              .catch(() => {})
          if (__QA__) window.folioPdf = v
        })
      )
    }
    async function start() {
      const [lib, wasm] = await Promise.all([
        import('./viewer.js'),
        fetch('embedpdf.wasm').then((r) => r.arrayBuffer()),
      ])
      if (!live) return
      const el = lib.default.init({
        target: root,
        src: new File([file.data], file.name, { type: 'application/pdf' }),
        locale: 'en',
        theme: theme(dark),
        engine: {
          wasmBinary: wasm,
          worker: new URL('embedpdf-worker.js', location.href).href,
          encoderWorker: false,
        },
        features: {
          'documents.open': false,
          'documents.tabs': false,
          'forms.building': true,
          redaction: true,
          measurement: true,
          snapshots: true,
          'outline.editing': true,
        },
        warnBeforeLeaving: false,
        plugins: { signature: { mode: 'visual' } },
        commands: [{ id: 'document:download', run: () => invokeSave(true) }],
        strings: { en: { 'commands.download': 'Save as…' } },
        onReady,
      })
      view.current = el
      const input = (e) => {
        const target = e.composedPath()[0]
        if (!target?.closest || target.closest('[role=dialog]')) return
        if (
          target.isContentEditable ||
          target.closest('[data-widget-id], [data-widget-ref], [data-field-id], [data-form-field]')
        )
          changed()
      }
      el.shadowRoot?.addEventListener('input', input, true)
      unsubs.push(() => el.shadowRoot?.removeEventListener('input', input, true))
      if (__QA__) window.folioPdfElement = el
    }
    start().catch((e) => {
      setFailed(e.message)
      if (__QA__) send('log', { text: 'PDF BOOT ' + e.stack })
    })
    return () => {
      live = false
      for (const off of unsubs) if (typeof off === 'function') off()
      root.replaceChildren()
      delete window.folioMarkStore
    }
  }, [file, toast])
  function capture() {
    const sel = instance.current?.tryGet('selection')
    recentSelection.current = sel?.getRange() || null
  }
  async function offerEdit() {
    try {
      const v = instance.current,
        sel = v.get('selection'),
        red = v.get('redaction')
      if (!red.canMark() || !red.canApply())
        throw Error('This file does not allow replacing page content.')
      if (!sel.hasSelection() && recentSelection.current) sel.select(recentSelection.current)
      recentSelection.current = null
      const page = sel.listSelectedPages()
      if (!page.length) {
        toast(
          'Select some printed text on the page first, then choose Replace text. For a scan, use Add text.'
        )
        return
      }
      const rects = sel.listRects(page[0]),
        original = (await sel.readText()).trim()
      if (!original || page.length !== 1 || rects.length !== 1 || original.includes('\n'))
        throw Error('Select a single word or part of one line at a time.')
      const rect = rects[0]
      setEdit({
        page: page[0],
        rect,
        original,
        number: v.documents.getPageIndex(page[0]) + 1,
        range: sel.getRange(),
      })
    } catch (e) {
      toast(e.message)
    }
  }
  // Replacement uses PDFium's irreversible area redaction plus replacement text.
  // Never save the old revisions incrementally after this operation.
  async function commit({ text, font, color, fill }) {
    const v = instance.current,
      sel = v.get('selection'),
      red = v.get('redaction'),
      annot = v.get('annotation')
    let ref = null
    doingEdit.current = true
    try {
      if (!/^[\u0020-\u007e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u20ac]+$/.test(text))
        throw Error('Use a text box for characters outside the PDF standard Latin fonts.')
      if ((await sel.readTextInRange(edit.range)).trim() !== edit.original)
        throw Error('The selection changed. Please select the text again.')
      sel.select(edit.range)
      const { marks } = await red.markSelection()
      if (!marks.length) throw Error('The PDF could not mark this selection.')
      ref = marks[0].ref
      if (red.estimateCollateral([ref]).count)
        throw Error('The selection overlaps a field or annotation. Select a smaller area.')
      await annot.update(ref, {
        interiorColor: fill,
        fontColor: color,
        fontFamily: font.toLowerCase(),
        fontSize: 0,
        overlayText: text,
        repeat: false,
      })
      await red.apply([ref])
      ref = null
      rewrite.current = true
      recentSelection.current = null
      toast('Text replaced. Review the result before saving.')
    } finally {
      if (ref) await red.unmark([ref]).catch(() => {})
      doingEdit.current = false
    }
  }
  return (
    <div className={'pdfDesk' + (dark ? ' night' : '')}>
      <header className="pdfTop">
        <button className="pdfLogo" onClick={() => send('home')} title="Folio home">
          <img alt="Folio" src="logo.png" width="36" height="36" />
        </button>
        <div className="pdfName" title={info.path || info.name}>
          <strong>{info.name}</strong>
          <small>
            {status}
            {pages > 0 && '  ·  ' + pages + (pages === 1 ? ' page' : ' pages')}
          </small>
        </div>
        <Action tip={shortcut('Open a file (Ctrl+O)')} icon={FolderOpen} click={() => send('open')} />
        <Action
          label="Tools"
          tip={shortcut('PDF tools (Ctrl+K)')}
          icon={LayoutGrid}
          disabled={!ready}
          click={() => setTools(true)}
        />
        <span className="divide" />
        <Action
          label="Pages"
          icon={PanelsTopLeft}
          disabled={!ready}
          click={() => instance.current.get('shell').open('thumbnails')}
        />
        <Action label="AI phrases" icon={ScanText} disabled={!ready} click={() => setPhrases(true)} />
        <Action label="AI Writing Checker" icon={Activity} disabled={!ready} click={checkPDF} />
        <Action label="Add text" icon={Type} disabled={!ready} click={() => command('tool:free-text')} />
        <Action label="Replace text" icon={Replace} disabled={!ready} click={offerEdit} />
        <Action
          kind="sign"
          label="Sign"
          icon={PenLine}
          disabled={!ready}
          click={() => command('tool:signature')}
        />
        <span className="divide" />
        <Action
          tip={shortcut('Print (Ctrl+P)')}
          icon={Printer}
          disabled={!ready}
          click={() => command('document:print')}
        />
        <Action
          tip={dark ? 'Light theme' : 'Dark theme'}
          icon={dark ? Sun : Moon}
          click={() => {
            localStorage.setItem('pdfDark', String(!dark))
            if (view.current) view.current.theme = theme(!dark)
            setDark(!dark)
          }}
        />
        <Action tip="PDF help (F1)" icon={CircleHelp} click={() => setHelp(true)} />
        <Action
          kind="saveAs"
          label="Save as"
          tip={shortcut('Save as (Ctrl+Shift+S)')}
          icon={SaveAll}
          disabled={!ready || saving}
          click={() => save(true)}
        />
        <Action
          kind="savePdf"
          label={saving ? 'Saving…' : 'Save'}
          tip={shortcut('Save (Ctrl+S)')}
          icon={Save}
          disabled={!ready || saving}
          click={() => save(false)}
        />
      </header>
      <div className="pdfWork" ref={container} />
      {failed && (
        <div className="pdfFault">
          <h2>Couldn’t start the PDF editor</h2>
          <p>{failed}</p>
          <button className="primary" onClick={() => send('home')}>
            Folio home
          </button>
        </div>
      )}
      {check && (
        <PatternCheck
          source="PDF text layer"
          read={readPages}
          selection={check.text}
          close={() => setCheck(null)}
          hint="This PDF has no readable text. Use Tools → Recognize text and open the searchable copy."
        />
      )}
      {phrases && (
        <PhraseReport
          source="PDF text layer"
          read={readPages}
          close={() => setPhrases(false)}
          hint="This PDF has no readable text. Use Tools → Recognize text, then open the searchable PDF."
        />
      )}
      {help && <PdfHelp close={() => setHelp(false)} />}
      {tools && (
        <PdfTools
          saved={!!info.path}
          openAdvanced={openAdvanced}
          viewer={instance.current}
          pages={pages}
          close={() => setTools(false)}
          command={command}
          changed={changed}
          toast={toast}
        />
      )}
      {edit && <ReplaceDialog selection={edit} commit={commit} close={() => setEdit(null)} />}
      {advanced && <AdvancedPdf source={advanced} close={() => setAdvanced(null)} />}
    </div>
  )
}
