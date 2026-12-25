import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  FileStack,
  FolderOpen,
  Split,
  Scissors,
  ScanText,
  FilePenLine,
  Image,
  Layers,
  X,
} from 'lucide-react'
import { zipSync } from 'fflate'
import { recognize, pageImage } from './scan'
import { mac, send } from './bridge'
import { pageList, partsOf } from './pageRanges.mjs'

const tools = [
  ['advanced', 'Advanced PDF', 'PdfCraft · tabs, layers, attachments, security and OCR review', Layers],
  ['merge', 'Combine PDFs', 'Append files in order', FileStack],
  ['split', 'Split PDF', 'By interval or before chosen pages', Split],
  ['extract', 'Extract pages', 'Save a selection as a PDF', Scissors],
  ['properties', 'Document properties', 'Title, author, subject and keywords', FilePenLine],
  ['ocr', 'Recognize text', 'Offline English OCR and searchable copy', ScanText],
  ['image', 'Export page image', 'Save a high-resolution PNG', Image],
  ...(__MOBILE__
    ? []
    : [
        [
          'folder',
          mac ? 'Show in Finder' : 'Show in File Explorer',
          'Select the saved PDF in its folder',
          FolderOpen,
        ],
      ]),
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
export default function PdfTools({
  viewer,
  pages,
  close,
  command,
  changed,
  toast,
  openAdvanced,
  saved,
}) {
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
  const [cleanup, clean] = useState('none'),
    [turn, rotate] = useState(0)
  const abort = useRef(null)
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
    advanced: true,
    folder: saved,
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
    if (t === 'folder') {
      close()
      send('folder')
      return
    }
    if (t === 'advanced') {
      openAdvanced()
      return
    }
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
        if (tool === 'image') {
          const list = pageList(range, pages)
          if (list.length !== 1) throw Error('Choose one page at a time.')
          result([await pageImage(viewer, list[0]), 'image/png', 'Folio-page-' + (list[0] + 1) + '.png'])
        } else {
          abort.current = new AbortController()
          const scan = await recognize({
            viewer,
            range,
            pages,
            files,
            cleanup,
            turn,
            progress,
            maxBytes,
            signal: abort.current.signal,
          })
          setText(scan.text)
          setConfidence(scan.confidence)
          result(scan.output)
        }
      }
    } catch (e) {
      fail(
        e?.name === 'AbortError'
          ? 'Scan cancelled. Your original files are unchanged.'
          : e?.message || 'Unable to finish. Check the document and try again.'
      )
    } finally {
      abort.current = null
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
            {['extract', 'image', 'ocr'].includes(tool) && !files.length && (
              <label>
                {tool === 'extract'
                  ? 'Page numbers or ranges'
                  : tool === 'ocr'
                    ? 'Pages to recognize'
                    : 'Page number'}{' '}
                (1–{pages})
                <input
                  value={range}
                  onChange={(e) => setRange(e.target.value)}
                  placeholder={tool === 'extract' ? '1, 3-5' : '1'}
                />
              </label>
            )}
            {tool === 'ocr' && (
              <>
                <p>
                  Enter pages such as 1, 3-5 or choose other files below. OCR runs in English on this
                  device. Each searchable page is an image with a text layer.
                </p>
                {!files.length && (
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => {
                      setRange('1-' + pages)
                      result(null)
                    }}
                  >
                    All pages
                  </button>
                )}
                <label>
                  Scan multiple PDFs
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    multiple
                    onChange={(e) => setFiles([...e.target.files])}
                  />
                </label>
                {!__MOBILE__ && (
                  <label>
                    Or choose a folder
                    <input
                      type="file"
                      webkitdirectory=""
                      multiple
                      onChange={(e) =>
                        setFiles([...e.target.files].filter((f) => /\.pdf$/i.test(f.name)))
                      }
                    />
                  </label>
                )}
                {files.length > 0 && (
                  <>
                    <p>{files.length} PDF files selected. One searchable copy per file in a ZIP.</p>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        setFiles([])
                        result(null)
                      }}
                    >
                      Use current PDF instead
                    </button>
                  </>
                )}
                <label>
                  Scan cleanup
                  <select value={cleanup} onChange={(e) => clean(e.target.value)}>
                    <option value="none">Keep original colours</option>
                    <option value="contrast">High contrast grayscale</option>
                    <option value="bw">Black and white</option>
                  </select>
                </label>
                <label>
                  Rotate before reading
                  <select value={turn} onChange={(e) => rotate(Number(e.target.value))}>
                    {[0, 90, 180, 270].map((n) => (
                      <option key={n} value={n}>
                        {n}° clockwise
                      </option>
                    ))}
                  </select>
                </label>
                <p>
                  Up to {__MOBILE__ ? 25 : 100} pages overall. Check recognized text before relying on
                  it.
                </p>
              </>
            )}
            {tool !== 'properties' && tool !== 'merge' && (
              <p>
                Exports are separate files. They may omit interactive content and do not inherit password
                protection.
              </p>
            )}
          </fieldset>
          {busy ? (
            <>
              <p role="status">{busy}</p>
              {tool === 'ocr' && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    abort.current?.abort()
                    progress('Cancelling after the current page…')
                  }}
                >
                  Cancel scan
                </button>
              )}
            </>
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
