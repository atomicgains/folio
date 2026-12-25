import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  FileStack,
  Split,
  Scissors,
  ScanText,
  FilePenLine,
  Image,
  X,
} from 'lucide-react'
import { zipSync } from 'fflate'
import { createWorker } from 'tesseract.js'
import { pageList, partsOf } from './pageRanges.mjs'

const tools = [
  ['merge', 'Combine PDFs', 'Append files in order', FileStack],
  ['split', 'Split PDF', 'By interval or before chosen pages', Split],
  ['extract', 'Extract pages', 'Save a selection as a PDF', Scissors],
  ['properties', 'Document properties', 'Title, author, subject and keywords', FilePenLine],
  ['ocr', 'Recognize text', 'Offline English OCR and searchable copy', ScanText],
  ['image', 'Export page image', 'Save a high-resolution PNG', Image],
]
const fields = ['title', 'author', 'subject', 'keywords']
function fileLink(data, type, filename) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function safePDF(data) {
  if (
    !data?.byteLength ||
    !new TextDecoder().decode(data.slice(0, 5)).startsWith('%PDF-') ||
    !new TextDecoder().decode(data.slice(-1024)).includes('%%EOF')
  )
    throw Error('Incomplete PDF. No copy was exported.')
  return data
}
// Operate on the current viewer session so edits, permissions and history are respected.
// Exports never replace the open document. Building an archive has a fixed memory budget.
export default function PdfTools({ viewer, pages, close, command, changed, toast }) {
  const dialog = useRef(null)
  const [tool, choose] = useState(''),
    [query, search] = useState(''),
    [error, fail] = useState(''),
    [busy, progress] = useState('')
  const [range, setRange] = useState('1'),
    [every, setEvery] = useState('1'),
    [before, setBefore] = useState('')
  const [files, setFiles] = useState([]),
    [meta, setMeta] = useState(null),
    [out, result] = useState(null)
  const [text, setText] = useState(''),
    [confidence, setConfidence] = useState(0)
  const edit = viewer.tryGet('pageEdit'),
    metadata = viewer.tryGet('metadata'),
    render = viewer.tryGet('render')
  const canExtract = !!(
    edit?.canExtract() &&
    viewer.documents.canDownload() &&
    viewer.tryGet('selection')?.canCopy()
  )
  const maxBytes = (__MOBILE__ ? 24 : 96) * 1024 * 1024
  const supported = {
    merge: edit?.canEdit(),
    split: canExtract && pages > 1,
    extract: canExtract,
    properties: !!metadata,
    ocr: canExtract && render?.canRender(),
    image: canExtract && render?.canRender(),
  }
  useEffect(() => {
    const d = dialog.current
    d.showModal()
    return () => d.close()
  }, [])
  function reset(t) {
    choose(t)
    fail('')
    result(null)
    setText('')
    search('')
    setFiles([])
    if (t === 'properties') {
      setMeta(null)
      metadata
        .ensureLoaded()
        .then(() => setMeta(metadata.getSnapshot() || {}))
        .catch(() => fail('Could not read the file properties.'))
    }
  }
  function finish(message) {
    close()
    toast(message)
  }
  async function run() {
    fail('')
    progress('Preparing…')
    result(null)
    setText('')
    try {
      if (!supported[tool]) throw Error('This PDF does not allow that action.')
      if (tool === 'properties') {
        await metadata.update(Object.fromEntries(fields.map((key) => [key, meta[key]?.trim() || null])))
        changed()
        finish('Properties updated. Save the PDF to keep them.')
      } else if (tool === 'merge') {
        if (!files.length || files.length > 30 || files.reduce((n, f) => n + f.size, 0) > maxBytes)
          throw Error('Choose 1–30 PDFs up to ' + maxBytes / 1048576 + ' MB in total.')
        for (const [i, f] of files.entries()) {
          progress('Adding file ' + (i + 1) + ' of ' + files.length + '…')
          try {
            await edit.insertFromBytes(safePDF(new Uint8Array(await f.arrayBuffer())), {
              position: 'end',
            })
          } catch {
            setFiles(files.slice(i))
            throw Error('Stopped at ' + f.name + '. ' + i + ' added. Each addition can be undone.')
          }
        }
        finish('PDFs combined. Review the pages, then use Save as to keep a separate copy.')
      } else if (tool === 'split') {
        const parts = partsOf(pages, Number(every), before),
          entries = {}
        let bytes = 0
        for (const [i, part] of parts.entries()) {
          progress('Preparing file ' + (i + 1) + ' of ' + parts.length + '…')
          const data = safePDF(await edit.extract(part))
          if ((bytes += data.length) > maxBytes)
            throw Error('The archive is too large. Extract smaller ranges instead.')
          entries[
            'pages-' +
              String(part[0] + 1).padStart(4, '0') +
              '-' +
              String(part.at(-1) + 1).padStart(4, '0') +
              '.pdf'
          ] = data
        }
        result([zipSync(entries, { level: 0 }), 'application/zip', 'Folio-pages.zip'])
      } else if (tool === 'extract') {
        result([
          safePDF(await edit.extract(pageList(range, pages))),
          'application/pdf',
          'Folio-selection.pdf',
        ])
      } else {
        const list = pageList(range, pages)
        if (list.length !== 1) throw Error('Choose one page at a time.')
        const page = list[0],
          { width, height } = viewer.documents.getPage(page).size
        const scale = Math.min(3, 3000 / Math.max(width, height))
        if (!(scale > 0 && Math.min(width, height) * scale >= 8)) throw Error('Unsupported page size.')
        const image = await render.renderPage(page, { scale, format: 'png' })
        const blob = await image.blob()
        if (tool === 'image') result([blob, 'image/png', 'Folio-page-' + (page + 1) + '.png'])
        else {
          progress('Recognizing English text…')
          const local = (name) => new URL(name, location.href).href
          const worker = await createWorker('eng', 1, {
            workerPath: local('ocr-worker.js'),
            workerBlobURL: false,
            corePath: local('ocr-core.js'),
            langPath: local('.'),
            gzip: false,
            cacheMethod: 'none',
            errorHandler: () => {},
            logger: (m) => {
              if (m.status === 'recognizing text')
                progress('Reading… ' + Math.round(m.progress * 100) + '%')
            },
          })
          try {
            const { data } = await worker.recognize(blob, {}, { text: true, pdf: true })
            setText(data.text)
            setConfidence(data.confidence)
            result([safePDF(data.pdf), 'application/pdf', 'Folio-searchable-' + (page + 1) + '.pdf'])
          } finally {
            await worker.terminate()
          }
        }
      }
    } catch (e) {
      fail(e?.message || 'Unable to finish. Check the document and try again.')
    } finally {
      progress('')
    }
  }
  const matches = tools.filter((t) =>
    t.slice(0, 3).join(' ').toLowerCase().includes(query.toLowerCase())
  )
  const commands = viewer.commands
    .listCommands()
    .filter(
      (c) =>
        c.visible &&
        c.enabled &&
        c.label &&
        !/^(document:(open|close|new)|file:)/.test(c.id) &&
        c.label.toLowerCase().includes(query.toLowerCase())
    )
  const label = tools.find((t) => t[0] === tool)?.[1] || 'PDF tools'
  const first = viewer.documents.getPage(0)?.size
  return (
    <dialog
      ref={dialog}
      className="dialog pdfTools"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="actions">
        {tool && (
          <button
            className="tool"
            aria-label="All PDF tools"
            disabled={!!busy}
            onClick={() => reset('')}
          >
            <ArrowLeft size={18} />
          </button>
        )}
        <h2>{label}</h2>
        <span className="grow" />
        <button className="tool" aria-label="Close PDF tools" disabled={!!busy} onClick={close}>
          <X size={18} />
        </button>
      </div>
      {!tool ? (
        <>
          <input
            autoFocus
            placeholder="Search tools and commands"
            aria-label="Search PDF tools"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="toolResults">
            {matches.map(([id, name, detail, Icon]) => (
              <button key={id} disabled={!supported[id]} onClick={() => reset(id)}>
                <Icon size={19} />
                <span>
                  {name}
                  <small>{detail}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
            {commands.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  close()
                  requestAnimationFrame(() => command(c.id))
                }}
              >
                <span>{c.label}</span>
                <small>{c.shortcuts?.[0]}</small>
              </button>
            ))}
            {!matches.length && !commands.length && <p>No matching tools.</p>}
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!busy) run()
          }}
        >
          <fieldset
            disabled={!!busy}
            onChange={() => {
              result(null)
              fail('')
            }}
          >
            {tool === 'merge' && (
              <>
                <p>
                  Choose PDFs to add at the end. Each file is a separate undo step. Check forms,
                  bookmarks and attachments before saving a copy.
                </p>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  aria-label="PDFs to combine"
                  onChange={(e) => setFiles([...e.target.files])}
                />
                {files.map((file, i) => (
                  <div className="mergeFile" key={i}>
                    <span>
                      {i + 1}. {file.name}
                    </span>
                    {i > 0 && (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          const list = files.slice()
                          list.splice(i - 1, 0, ...list.splice(i, 1))
                          setFiles(list)
                        }}
                      >
                        Move up
                      </button>
                    )}
                  </div>
                ))}
              </>
            )}
            {tool === 'properties' && (
              <>
                <p>
                  {pages} {pages === 1 ? 'page' : 'pages'} · First page {Math.round(first?.width)} ×{' '}
                  {Math.round(first?.height)} pt
                </p>
                {meta &&
                  fields.map((key) => (
                    <label key={key}>
                      {key[0].toUpperCase() + key.slice(1)}
                      <input
                        disabled={!metadata.canUpdate()}
                        maxLength={1024}
                        value={meta[key] ?? ''}
                        onChange={(e) => setMeta({ ...meta, [key]: e.target.value })}
                      />
                    </label>
                  ))}
                <p>
                  These fields describe the file. Clearing them does not remove older revisions or other
                  private information.
                </p>
              </>
            )}
            {tool === 'split' && (
              <>
                <label>
                  Pages per file
                  <input
                    type="number"
                    min="1"
                    disabled={!!before.trim()}
                    value={every}
                    onChange={(e) => setEvery(e.target.value)}
                  />
                </label>
                <label>
                  Or split before these pages
                  <input
                    placeholder="For example, 3, 7"
                    value={before}
                    onChange={(e) => setBefore(e.target.value)}
                  />
                </label>
                <p>Save up to 100 PDFs together in one ZIP archive.</p>
              </>
            )}
            {['extract', 'image', 'ocr'].includes(tool) && (
              <label>
                {tool === 'extract' ? 'Page numbers or ranges' : 'Page number'} (1–{pages})
                <input
                  value={range}
                  onChange={(e) => setRange(e.target.value)}
                  placeholder={tool === 'extract' ? '1, 3-5' : '1'}
                />
              </label>
            )}
            {tool === 'ocr' && (
              <p>
                Recognize one English page on this device. The searchable copy is a picture with a text
                layer. Review the text before relying on it.
              </p>
            )}
            {tool !== 'properties' && tool !== 'merge' && (
              <p>
                Exports are separate files. They may omit interactive content and do not inherit password
                protection.
              </p>
            )}
          </fieldset>
          {busy ? (
            <p role="status">{busy}</p>
          ) : (
            !out && (
              <button
                className="primary"
                disabled={tool === 'properties' && (!meta || !metadata.canUpdate())}
                type="submit"
              >
                {tool === 'properties' ? 'Apply changes' : label}
              </button>
            )
          )}
          {out && (
            <>
              <button type="button" className="primary" onClick={() => fileLink(...out)}>
                Download {out[2]}
              </button>
              {tool === 'ocr' && (
                <>
                  <label>
                    Recognized text · {confidence}% confidence
                    <textarea
                      rows={5}
                      spellCheck
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                    />
                  </label>
                  <p>Corrections apply to the text download only.</p>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => fileLink(text, 'text/plain;charset=utf-8', 'Folio-text.txt')}
                  >
                    Save corrected text
                  </button>
                </>
              )}
            </>
          )}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>
  )
}
