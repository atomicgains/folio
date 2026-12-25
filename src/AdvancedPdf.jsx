import React, { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, Save } from 'lucide-react'
import { listen, send } from './bridge'

// PdfCraft owns a separate working copy. Even when it opens additional tabs,
// its Save event can only offer a download, never replace the host's active PDF.
export default function AdvancedPdf({ source, close }) {
  const dialog = useRef(null),
    frame = useRef(null),
    changed = useRef(false)
  const [notice, message] = useState('Opening Advanced PDF…'),
    [ready, setReady] = useState(false)
  const [error, fail] = useState(''),
    [output, setOutput] = useState(null),
    [confirm, ask] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const [kept, setKept] = useState(null)
  function leave() {
    if (changed.current) ask(true)
    else close()
  }
  useEffect(() => {
    const d = dialog.current,
      host = frame.current
    d.showModal()
    send('advanced', { open: true })
    const guard = (e) => {
      if (changed.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', guard)
    const off = listen((m) => {
      if (m.type === 'leaveAdvanced') leave()
    })
    const timeout = setTimeout(
      () => fail('Loading took too long. Return to Folio and check your available memory.'),
      65000
    )
    function onReady() {
      clearTimeout(timeout)
      host.dispatchEvent(
        new CustomEvent('folio:open', { detail: { name: source.name, bytes: source.data } })
      )
      setReady(true)
      message('Working on a separate copy · Use File → Save here')
    }
    function onFail(e) {
      clearTimeout(timeout)
      fail('This device could not open Advanced PDF. ' + (e.detail?.error || ''))
    }
    function onDirty(e) {
      if (e.detail?.dirty) {
        changed.current = true
        setOutput(null)
        setKept(null)
        message('Unsaved changes · Use File → Save here')
      }
    }
    function onSave(e) {
      const bytes = new Uint8Array(e.detail.bytes)
      if (
        !new TextDecoder().decode(bytes.slice(0, 1024)).includes('%PDF-') ||
        !new TextDecoder().decode(bytes.slice(-1024)).includes('%%EOF')
      ) {
        message('No complete PDF received. Save again.')
        return
      }
      const name = String(e.detail.name || source.name)
        .replace(/\.pdf$/i, '')
        .replace(/[^\p{L}\p{N}_. -]/gu, '_')
        .slice(0, 100)
      changed.current = true
      setOutput({ name: name + '-advanced.pdf', bytes })
      message('Your PDF is ready to download')
    }
    const listeners = { ready: onReady, failed: onFail, dirty: onDirty, save: onSave }
    for (const [type, fn] of Object.entries(listeners)) host.addEventListener('folio:' + type, fn)
    // Some WebViews expose WebGL2 but have no usable hardware adapter.
    // The upstream CPU canvas path also works in a headless or remote session.
    host.src = 'advanced.html?cpu'
    return () => {
      clearTimeout(timeout)
      off()
      window.removeEventListener('beforeunload', guard)
      for (const [type, fn] of Object.entries(listeners)) host.removeEventListener('folio:' + type, fn)
      d.close()
      send('advanced', { open: false })
    }
  }, [])
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([output.bytes], { type: 'application/pdf' }))
    link.download = output.name
    dialog.current.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    message('Confirm your copy was saved before leaving')
  }
  async function keepCopy() {
    if (!__MOBILE__ || keeping || !output) return
    setKeeping(true)
    try {
      const { validate } = require('../mobile/files')
      const { writeCopy } = require('../mobile/vault')
      validate(output.bytes, 'pdf')
      await writeCopy(undefined, output.name, output.bytes, false)
      setKept(output)
    } catch {
      message('Could not keep a device copy. Use Download PDF instead.')
    } finally {
      setKeeping(false)
    }
  }
  return (
    <dialog
      ref={dialog}
      className="advancedPdf"
      aria-label="Advanced PDF"
      onCancel={(e) => {
        e.preventDefault()
        if (!keeping) leave()
      }}
    >
      <div className="advBar">
        <button className="secondary" disabled={keeping} onClick={leave}>
          <ArrowLeft size={16} />
          Back to Folio
        </button>
        <div>
          <b>Advanced PDF · PdfCraft</b>
          <small role="status">
            {output && kept === output ? 'Separate copy saved · Find it under On this device' : notice}
          </small>
        </div>
        {__MOBILE__ && output && (
          <button className="secondary" disabled={keeping || kept === output} onClick={keepCopy}>
            <Save size={16} /> {keeping ? 'Saving…' : kept === output ? 'Copy saved' : 'Keep on device'}
          </button>
        )}
        {output && (
          <button className="primary" onClick={download}>
            <Download size={16} />
            Download PDF
          </button>
        )}
      </div>
      <iframe
        ref={frame}
        title="PdfCraft editor"
        sandbox="allow-scripts allow-same-origin allow-downloads"
        referrerPolicy="no-referrer"
      />
      {(!ready || error) && (
        <div className="advWait">{error || 'Starting the offline PDF workbench…'}</div>
      )}
      {confirm && (
        <div className="veil">
          <section className="dialog" role="alertdialog" aria-label="Leave Advanced PDF">
            <h2>Keep your changes?</h2>
            <p>
              {output && kept === output
                ? 'This copy is saved on your device. '
                : 'Use File → Save and keep a copy before leaving. '}
              Returning to Folio closes all advanced tabs and leaves your original document unchanged.
            </p>
            <button className="primary" autoFocus onClick={() => ask(false)}>
              Keep editing
            </button>{' '}
            <button className="secondary" onClick={close}>
              Leave this copy
            </button>
          </section>
        </div>
      )}
    </dialog>
  )
}
