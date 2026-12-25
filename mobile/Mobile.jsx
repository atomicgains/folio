import React, { Suspense, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  Download,
  Share,
  Save,
  Printer,
  Search,
  Keyboard,
  FileCheck2,
} from 'lucide-react'
import './mobile.css'
import { channel } from './channel'
import { fromBase64, toBase64 } from '../src/bridge'
import { download, extension, formats, limit, titleOf, validate } from './files'
import { openCopy, recent, removeCopy, renameCopy, writeCopy, marks } from './vault'
import PhoneHome, { templates, Sheet } from './Home'
import { prepareOffline } from './offline'

class EditorGuard extends React.Component {
  state = { error: false }
  static getDerivedStateFromError() {
    return { error: true }
  }
  render() {
    return this.state.error ? (
      <p className="starting">
        This file couldn’t be displayed. Try another file or use the desktop app.
      </p>
    ) : (
      this.props.children
    )
  }
}

function ExportSheet({ output, close, rename, toast }) {
  const [name, setName] = useState(() => titleOf(output.name))
  const getFile = () =>
    new File([output.data], titleOf(name) + '.' + output.ext, { type: formats[output.ext] })
  const share = async () => {
    try {
      await navigator.share({ files: [getFile()] })
      close()
    } catch (e) {
      if (e.name !== 'AbortError') toast('Sharing is unavailable. Use Download instead.')
    }
  }
  return (
    <Sheet close={close} title="Save a copy">
      <p className="saveNotice">
        <FileCheck2 size={21} />
        {output.text}
      </p>
      <label className="mLabel">
        File name
        <span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={110}
            onFocus={(e) => e.target.select()}
          />
          <b>.{output.ext}</b>
        </span>
      </label>
      <button
        className="mPrimary"
        onClick={() => {
          download(getFile())
          close()
        }}
      >
        <Download size={19} /> Download a copy
      </button>
      {navigator.canShare?.({ files: [getFile()] }) && (
        <button className="mSecondary" onClick={share}>
          <Share size={18} /> Share or save to Files
        </button>
      )}
      {output.saved && (
        <button className="mSecondary" onClick={() => rename(getFile().name)}>
          <Check size={18} /> Keep on this device
        </button>
      )}
      <p className="mTip">
        Download a copy before clearing browser storage. Your original file is unchanged.
      </p>
    </Sheet>
  )
}

export default function Mobile({ editors }) {
  const [file, setFile] = useState(null),
    [items, setItems] = useState([]),
    [help, setHelp] = useState(false)
  const [offline, setOffline] = useState(null),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState('')
  const [output, setOutput] = useState(null),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false)
  const [typing, setTyping] = useState(null)
  const [engineReady, setEngineReady] = useState(false)
  const input = useRef(null),
    timer = useRef(),
    installPrompt = useRef(null),
    current = useRef(null),
    rev = useRef(0),
    dirty = useRef(false)
  const queue = useRef(Promise.resolve())
  // The editor session stays mounted even if a conflicting save creates a
  // different on-device record. Use a separate identity for every opening.
  const saving = useRef(false)
  const toast = useCallback((text) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(''), 4600)
  }, [])
  const reload = useCallback(
    () =>
      recent()
        .then(setItems)
        .catch(() => toast('Local storage is unavailable. Use Download to keep your work.')),
    [toast]
  )
  useEffect(() => {
    reload()
    prepareOffline()
      .then(setOffline)
      .catch(() => setOffline(false))
    const prompt = (e) => {
      e.preventDefault()
      installPrompt.current = e
    }
    const guard = (e) => {
      if (dirty.current || saving.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const resize = () =>
      document.documentElement.style.setProperty(
        '--screen',
        Math.round(window.visualViewport?.height || window.innerHeight) + 'px'
      )
    resize()
    window.visualViewport?.addEventListener('resize', resize)
    window.addEventListener('beforeinstallprompt', prompt)
    window.addEventListener('beforeunload', guard)
    const refresh = () => {
      if (!current.current) reload()
    }
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer.current)
      window.visualViewport?.removeEventListener('resize', resize)
      window.removeEventListener('beforeinstallprompt', prompt)
      window.removeEventListener('beforeunload', guard)
      window.removeEventListener('focus', refresh)
    }
  }, [reload])
  const canLeave = () =>
    !busy &&
    !saving.current &&
    (!dirty.current ||
      window.confirm(
        'Leave without saving the latest changes? Any existing recovery copy will stay on this device.'
      ))
  function home() {
    if (!canLeave()) return
    current.current = null
    dirty.current = false
    setFile(null)
    setOutput(null)
    setMessage('')
    queue.current.then(reload)
  }
  async function load(name, read, record) {
    if (!canLeave()) return
    setPending(true)
    try {
      const ext = extension(name)
      const data = new Uint8Array(await read())
      validate(data, ext)
      const id = crypto.randomUUID()
      const item = {
        id,
        record,
        name: titleOf(name) + '.' + ext,
        ext,
        data,
        path: '',
        dirty: !!record?.draft,
      }
      current.current = item
      rev.current = 0
      dirty.current = item.dirty
      setEngineReady(false)
      setFile(item)
      setOutput(null)
      setMessage('')
      setStatus(item.dirty ? 'Recovered draft' : record ? 'Saved on device' : 'Working copy')
    } catch (e) {
      if (e.name === 'VersionConflict') await reload()
      toast(e.message || 'Could not open this file.')
    } finally {
      setPending(false)
    }
  }
  function create(key) {
    const [name, ext] = templates[key]
    load(name + '.' + ext, async () => {
      const res = await fetch('./' + key + '.' + ext)
      if (!res.ok) throw Error('Template unavailable. Reconnect and try again.')
      return res.arrayBuffer()
    })
  }
  function choose(e) {
    const selected = e.target.files?.[0]
    e.target.value = ''
    if (!selected) return
    if (selected.size > limit) {
      toast('Choose a file up to 24 MB.')
      return
    }
    load(selected.name, () => selected.arrayBuffer())
  }
  async function remove(item) {
    if (
      !window.confirm(
        'Delete “' +
          item.name +
          '”' +
          (item.previous ? ' and its previous version' : '') +
          ' from this device? Downloads are unchanged.'
      )
    )
      return
    try {
      await removeCopy(item)
      await reload()
    } catch (error) {
      await reload()
      toast(error.name === 'VersionConflict' ? error.message : 'Could not remove this copy.')
    }
  }
  async function exportStored(item, previous) {
    try {
      const data = await openCopy(item, previous)
      const ext = extension(item.name)
      validate(data, ext)
      const name = previous ? titleOf(item.previous.name) + ' (previous).' + ext : item.name
      setOutput({
        data,
        name,
        ext,
        text: previous ? 'Previous saved version.' : 'Current on-device copy.',
      })
    } catch (error) {
      await reload()
      toast(error.message || 'Could not read this copy.')
    }
  }
  // Serialize writes so a slow recovery snapshot never replaces a newer save.
  async function persist(item, m) {
    const draft = m.type === 'draft'
    if (!item || item.id !== current.current?.id || (draft && (!dirty.current || rev.current !== m.rev)))
      return
    const data = fromBase64(m.bytes)
    let saved = false,
      conflict = false
    try {
      validate(data, item.ext)
      const session = current.current
      let record
      try {
        record = await writeCopy(session.record, session.name, data, draft, !dirty.current)
      } catch (error) {
        if (error.name !== 'VersionConflict') throw error
        const name = titleOf(session.name).slice(0, 90) + ' (conflict copy).' + item.ext
        record = await writeCopy(undefined, name, data, draft)
        conflict = true
      }
      if (current.current?.id === item.id) current.current = { ...session, record, name: record.name }
      saved = true
    } catch (e) {
      if (draft) {
        toast('Draft unavailable. Tap Save to download a copy.')
        return
      }
    }
    if (current.current?.id !== item.id) return
    if (draft) {
      if (rev.current === m.rev) setStatus('Draft on device')
      if (conflict) toast('Another window changed this file. Your edits are in a separate copy.')
      channel.dispatch({ type: 'drafted', rev: m.rev })
      return
    }
    if (saved && rev.current === m.rev) {
      dirty.current = false
      setStatus('Saved on device')
    }
    if (!saved) setStatus('Download needed')
    saving.current = false
    setBusy(false)
    const name = current.current.name
    channel.dispatch({ type: saved ? 'saved' : 'cancel', name, path: '', rev: m.rev })
    setOutput({
      data,
      name,
      ext: item.ext,
      saved,
      text: conflict
        ? 'Another window changed this file. Both copies have been kept.'
        : saved
          ? 'Working copy saved on this device.'
          : 'Local copy unavailable. Download your changes now.',
    })
  }
  const receive = useEffectEvent(async (m) => {
    const item = current.current
    switch (m.type) {
      case 'engineReady':
        setEngineReady(true)
        break
      case 'typePanel':
        setTyping(m)
        break
      case 'open':
        input.current.click()
        break
      case 'new':
        if (Object.hasOwn(templates, m.key)) create(m.key)
        break
      case 'home':
      case 'close':
        home()
        break
      case 'changed':
        dirty.current = true
        rev.current = m.rev
        setStatus('Unsaved changes')
        break
      case 'saveStart':
        saving.current = true
        setBusy(true)
        break
      case 'failed':
        saving.current = false
        setBusy(false)
        break
      case 'draft':
      case 'save':
        // A slow snapshot can finish after leaving and reopening the same file.
        if (m.type === 'draft' && m.session !== item?.id) return
        queue.current = queue.current
          .then(() => persist(item, m))
          .catch(() => {
            if (m.type === 'draft' || item?.id !== current.current?.id) return
            saving.current = false
            setBusy(false)
            channel.dispatch({ type: 'cancel' })
            toast('Save failed. Please try again.')
          })
        break
      case 'pdf':
        try {
          window.print()
        } catch {
          toast('Printing unavailable in this browser.')
        } finally {
          channel.dispatch({ type: 'printDone' })
        }
        break
      case 'txt':
      case 'image':
        setOutput({
          data: m.type === 'txt' ? new TextEncoder().encode(m.text) : fromBase64(m.bytes),
          name: item.name,
          ext: m.type === 'txt' ? 'txt' : 'png',
          text: 'Choose where to keep this export.',
        })
        break
      case 'setup':
      case 'folder':
        toast('On a phone, use Save to download or share a copy.')
        break
      case 'marks': {
        try {
          const result = await marks(m.action, m.id, m.bytes ? fromBase64(m.bytes) : undefined)
          channel.dispatch({
            type: 'marksResult',
            token: m.token,
            result:
              m.action === 'list'
                ? result.map((entry) => ({ id: entry.id, bytes: toBase64(entry.bytes) }))
                : true,
          })
        } catch {
          channel.dispatch({
            type: 'marksResult',
            token: m.token,
            error: 'Cannot access local signatures.',
          })
        }
        break
      }
    }
  })
  useEffect(() => channel.connect((m) => receive(m)), [])
  const Editor = file && editors[file.ext]
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Choose a file"
        accept=".pdf,.docx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        onChange={choose}
      />
      {!file ? (
        <PhoneHome
          create={create}
          pick={() => input.current.click()}
          items={items}
          remove={remove}
          resume={(r) => load(r.name, () => openCopy(r), r)}
          restore={(r) =>
            load(titleOf(r.previous.name).slice(0, 90) + ' (restored).' + extension(r.name), () =>
              openCopy(r, true)
            )
          }
          exportStored={exportStored}
          offline={offline}
          showHelp={() => setHelp(true)}
          closeHelp={help ? () => setHelp(false) : null}
          install={() => {
            if (installPrompt.current) {
              installPrompt.current.prompt()
              installPrompt.current = null
            } else setHelp(true)
          }}
        />
      ) : (
        <main className="phoneEditor" key={file.id}>
          <header className="mobileBar">
            <button className="mIcon" aria-label="Back to files" disabled={busy} onClick={home}>
              <ChevronLeft />
            </button>
            <div>
              <b>{current.current?.name || file.name}</b>
              <small>{status}</small>
            </div>
            {file.ext !== 'pdf' && (
              <button
                className="mIcon"
                disabled={!engineReady}
                aria-label={file.ext === 'docx' ? 'Type text' : 'Edit speaker notes'}
                onClick={() => channel.dispatch({ type: 'phoneWrite' })}
              >
                <Keyboard size={20} />
              </button>
            )}
            {file.ext === 'docx' && (
              <>
                <button
                  className="mIcon"
                  aria-label="Find and replace"
                  onClick={() => channel.dispatch({ type: 'phoneFind' })}
                >
                  <Search size={19} />
                </button>
                <button
                  className="mIcon"
                  aria-label="Print or save PDF"
                  onClick={() => channel.dispatch({ type: 'phonePrint' })}
                >
                  <Printer size={19} />
                </button>
              </>
            )}
            <button
              className="phoneSave"
              disabled={busy || !engineReady}
              onClick={() => channel.dispatch({ type: 'saveNow' })}
            >
              <Save size={17} />
              {busy ? 'Saving…' : 'Save'}
            </button>
          </header>
          <div className="phoneCanvas">
            <EditorGuard>
              <Suspense fallback={<div className="starting">Opening {file.ext.toUpperCase()}…</div>}>
                <Editor file={file} toast={toast} />
              </Suspense>
            </EditorGuard>
          </div>
        </main>
      )}
      {pending && (
        <div className="veil">
          <div className="preparing">Opening file…</div>
        </div>
      )}
      {typing && (
        <Sheet
          title={file.ext === 'docx' ? 'Type at cursor' : 'Speaker notes'}
          close={() => {
            typing.release?.()
            setTyping(null)
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              typing.apply(e.currentTarget.elements.content.value)
              typing.release?.()
              setTyping(null)
            }}
          >
            <textarea
              className="mInput"
              aria-label="Text to apply"
              spellCheck={true}
              name="content"
              defaultValue={typing.text}
              autoFocus
            />
            <button className="mPrimary" type="submit">
              Apply text
            </button>
          </form>
        </Sheet>
      )}
      {output && (
        <ExportSheet
          output={output}
          close={() => setOutput(null)}
          toast={toast}
          rename={async (name) => {
            if (name !== current.current?.name) {
              try {
                const session = current.current
                const record = await renameCopy(session.record, name)
                if (current.current?.id !== session.id) return
                current.current = { ...session, record, name }
                setStatus('Saved as ' + name)
              } catch (error) {
                toast(
                  error.name === 'VersionConflict' ? error.message : 'Could not rename the saved file.'
                )
              }
            }
            setOutput(null)
          }}
        />
      )}
      {message && (
        <button className="toast" role="status" onClick={() => setMessage('')}>
          {message}
        </button>
      )}
    </>
  )
}
