/* Main process. A window owns exactly one editing session. Only native pickers,
   Finder and the last Home listing can introduce a path into a session. */
const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  protocol,
  session,
  shell,
  safeStorage,
} = require('electron')
const fs = require('node:fs'),
  path = require('node:path'),
  { randomUUID } = require('node:crypto')
const { read, check, hash, format, safe, entries, atomic, backup, max } = require('./storage.cjs')
const url = 'folio://app/index.html',
  assets = path.join(__dirname, 'assets')
const templates = {
  blank: 'Untitled',
  letter: 'Letter',
  meeting: 'Meeting notes',
  brief: 'Project brief',
  resume: 'Résumé',
  slides: 'New presentation',
  pitch: 'Project update',
}
const windows = new Map(),
  pending = []
let online = false,
  quitting = false
app.setName('Folio')
if (__QA__) app.setPath('userData', path.join(__dirname, '..', 'MacTest'))
app.enableSandbox()
app.commandLine.appendSwitch('disable-background-networking')
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'folio',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])
const root = app.getPath('userData'),
  recentFile = path.join(root, 'Recent.json'),
  versions = path.join(root, 'Versions'),
  drafts = path.join(root, 'Recovery'),
  marks = path.join(root, 'SignatureLibrary')
const log = (text) => {
  if (__QA__) fs.appendFileSync(path.join(root, 'test.log'), String(text) + '\n')
}

app.on('open-file', (event, file) => {
  event.preventDefault()
  if (online) create({ file })
  else pending.push(file)
})
app.on('activate', () => {
  if (online && !windows.size) create()
})
app.on('window-all-closed', () => {
  if (quitting || process.platform !== 'darwin') app.quit()
})
// Quit visits windows one by one. A cancelled Save As or an intervening edit cancels Quit.
app.on('before-quit', (e) => {
  if (!windows.size) return
  e.preventDefault()
  quitting = true
  windows.values().next().value.win.close()
})
function localAssets() {
  const mime = {
    js: 'application/javascript',
    css: 'text/css',
    html: 'text/html; charset=UTF-8',
    png: 'image/png',
    wasm: 'application/wasm',
    traineddata: 'application/octet-stream',
    onnx: 'application/octet-stream',
    deflate: 'application/octet-stream',
    txt: 'text/plain; charset=UTF-8',
    aff: 'text/plain',
    dic: 'text/plain',
  }
  const fontMap = {
    arial: 'Arial',
    times: 'Times New Roman',
    cour: 'Courier New',
    georgia: 'Georgia',
    verdana: 'Verdana',
    trebuc: 'Trebuchet MS',
    comic: 'Comic Sans MS',
    tahoma: 'Tahoma',
    impact: 'Impact',
    calibri: 'Calibri',
    cambria: 'Cambria',
    consola: 'Consolas',
  }
  const fonts = new Map()
  // Serve only known local faces. Missing fonts fall back to the editor's substitutes.
  for (const [id, name] of Object.entries(fontMap)) {
    const suffixes = ['arial', 'times', 'cour', 'tahoma'].includes(id)
      ? ['', 'bd', 'i', 'bi']
      : id === 'trebuc'
        ? ['', 'bd', 'it', 'bi']
        : ['', 'b', 'i', 'z']
    for (const [i, suffix] of suffixes.entries()) {
      const filename = name + ['', ' Bold', ' Italic', ' Bold Italic'][i] + '.ttf'
      for (const dir of [
        '/System/Library/Fonts/Supplemental',
        '/Library/Fonts',
        path.join(app.getPath('home'), 'Library/Fonts'),
      ]) {
        const f = path.join(dir, filename)
        if (fs.existsSync(f)) {
          fonts.set('/fonts/' + id + suffix + '.ttf', f)
          break
        }
      }
    }
  }
  protocol.handle('folio', async (req) => {
    const u = new URL(req.url),
      p =
        {
          '/snippets/eframe-d31a8450ea12dfc1/inline0.js': '/craft-inline.js',
          '/models/text-detection.onnx': '/text-detection.onnx',
          '/models/text-recognition.onnx': '/text-recognition.onnx',
        }[u.pathname] || u.pathname,
      ext = path.extname(p).slice(1)
    if (
      u.host !== 'app' ||
      req.method !== 'GET' ||
      (!fonts.has(p) && (!/^\/[a-z0-9_.-]+$/i.test(p) || !Object.hasOwn(mime, ext)))
    )
      return new Response(null, { status: 403 })
    try {
      const data = await fs.promises.readFile(fonts.get(p) || path.join(assets, p.slice(1)))
      return new Response(data, {
        headers: {
          'Content-Type': mime[ext] || 'font/ttf',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        },
      })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
  const s = session.defaultSession
  s.setPermissionRequestHandler((_w, _p, cb) => cb(false))
  s.setPermissionCheckHandler(() => false)
  s.webRequest.onBeforeRequest((d, cb) =>
    cb({ cancel: !/^(folio:\/\/app\/|blob:folio:\/\/app\/|data:|about:blank$)/.test(d.url) })
  )
  s.on('will-download', (e, item, w) => {
    const state = windows.get(w?.id),
      ext = path.extname(item.getFilename()).slice(1).toLowerCase()
    if (
      !state ||
      !item.getURL().startsWith('blob:folio://app/') ||
      !['png', 'jpg', 'jpeg', 'pdf', 'zip', 'txt'].includes(ext)
    ) {
      e.preventDefault()
      return
    }
    let file
    try {
      file = pick(state, ext)
    } catch {
      e.preventDefault()
      return
    }
    if (!file || file === state.file) {
      e.preventDefault()
      return
    }
    item.setSavePath(file)
  })
}
function send(s, type, data = {}) {
  if (!s.win.isDestroyed()) s.win.webContents.send('reply', { ...data, type })
}
function error(s, e) {
  if (__QA__) {
    log('ERROR ' + e.stack)
    return
  }
  dialog.showMessageBoxSync(s.win, { type: 'warning', message: e.message || String(e) })
}
function recent() {
  try {
    return JSON.parse(read(recentFile, 262144))
      .filter((f) => typeof f === 'string' && path.isAbsolute(f) && /\.(pptx|pdf|docx)$/i.test(f))
      .slice(0, 24)
  } catch {
    return []
  }
}
function remember(file) {
  try {
    atomic(recentFile, JSON.stringify([file, ...recent().filter((f) => f !== file)].slice(0, 24)))
  } catch {
    /* A recent-list failure must never block the document save. */
  }
}
function home(s) {
  s.offered.clear()
  const info = (file, copy = false) => {
    s.offered.set(file, copy)
    let date = 'Unavailable'
    try {
      date = fs
        .statSync(file)
        .mtime.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    } catch {}
    return {
      path: file,
      name: copy ? path.basename(file).replace(/^.+?__[a-f0-9]+__/, '') : path.basename(file),
      folder: path.dirname(file),
      recovery: path.dirname(file) === drafts,
      date,
    }
  }
  send(s, 'home', {
    files: recent().map((f) => info(f)),
    copies: [...entries(drafts), ...entries(versions)].slice(0, 200).map((f) => info(f, true)),
  })
}
function title(s) {
  s.win.setTitle(s.name + ' — Folio')
  s.win.setDocumentEdited(s.dirty)
  if (s.file) s.win.setRepresentedFilename(s.file)
}
function load(s, { key, file, copy = false }) {
  if (s.ext) throw Error('Open another window for this file.')
  if (!file && !key) return home(s)
  if (key && !Object.hasOwn(templates, key)) throw Error('Unknown template.')
  const ext = key ? (['slides', 'pitch'].includes(key) ? 'pptx' : 'docx') : format(file)
  const data = read(key ? path.join(assets, key + '.' + ext) : file)
  check(data, ext)
  if (file && [drafts, versions].includes(path.dirname(file))) copy = true
  s.ext = ext
  s.file = key || copy ? null : file
  s.name = key ? templates[key] : copy ? 'Recovered copy' : path.basename(file)
  s.base = hash(data)
  s.dirty = copy
  s.rev = 0
  s.offered.clear()
  s.draft = path.join(
    drafts,
    Date.now() + '__' + randomUUID().slice(0, 8) + '__' + safe(s.name) + '.' + ext
  )
  if (s.file) remember(file)
  let readOnly = false
  if (s.file)
    try {
      fs.accessSync(file, fs.constants.W_OK)
    } catch {
      readOnly = true
    }
  title(s)
  send(s, 'doc', {
    isPdf: ext === 'pdf',
    isPptx: ext === 'pptx',
    path: s.file,
    name: s.name,
    dirty: copy,
    readOnly,
    bytes: data.toString('base64'),
  })
}
function open(s, onlyPdf = false) {
  const files = dialog.showOpenDialogSync(s.win, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: onlyPdf ? 'PDF' : 'Folio files', extensions: onlyPdf ? ['pdf'] : ['docx', 'pptx', 'pdf'] },
    ],
  })
  for (const file of files || [])
    if (s.ext) create({ file })
    else load(s, { file })
}
function pick(s, ext) {
  if (__QA__)
    return path.join(
      root,
      {
        docx: 'New sample.docx',
        pdf: s.ext === 'pdf' ? 'Edited sample.pdf' : s.ext === 'pptx' ? 'deck.pdf' : 'proof.pdf',
        pptx: s.name === 'New presentation' ? 'Chart.pptx' : 'Edited slides.pptx',
        png: 'Slide.png',
      }[ext] || 'copy.txt'
    )
  const file = dialog.showSaveDialogSync(s.win, {
    defaultPath: path.join(
      s.file ? path.dirname(s.file) : app.getPath('documents'),
      safe(s.name) + '.' + ext
    ),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
  })
  if (file && path.extname(file).toLowerCase() !== '.' + ext)
    throw Error('Choose a name ending in .' + ext)
  return file
}
function cancel(s) {
  quitting = false
  s.closing = false
  s.saving = false
  send(s, 'cancel')
}
function eraseDraft(s) {
  if (s.draft)
    try {
      fs.rmSync(s.draft, { force: true })
    } catch {}
}
function save(s, m) {
  const data = Buffer.from(m.bytes, 'base64')
  check(data, s.ext)
  if (s.ext === 'pdf' && !data.subarray(-1024).includes('%%EOF')) throw Error('Incomplete PDF output.')
  const file = m.as || !s.file ? pick(s, s.ext) : s.file
  if (!file) return cancel(s)
  const old = fs.existsSync(file) ? read(file) : null,
    previous = old ? hash(old) : null
  if (file === s.file && previous !== s.base)
    throw Error('The original changed on disk. Use Save As to keep both versions.')
  if (old) fs.accessSync(file, fs.constants.W_OK)
  const next = hash(data)
  if (old && previous !== next) backup(versions, file, old)
  if (previous !== next) atomic(file, data, previous)
  s.base = next
  s.name = path.basename(file)
  s.file = file
  s.saving = false
  s.dirty = s.rev !== m.rev
  if (!s.dirty) eraseDraft(s)
  remember(file)
  title(s)
  send(s, 'saved', { name: s.name, path: file, rev: m.rev })
  if (s.closing && !s.dirty) s.win.close()
  else if (s.closing) cancel(s)
}
async function library(s, m) {
  // Every library is an encrypted PDF. The editor provides an opaque id, never a path.
  const { id, token, action, bytes } = m
  try {
    if (
      s.ext !== 'pdf' ||
      typeof id !== 'string' ||
      id.length > 1024 ||
      typeof token !== 'string' ||
      token.length > 100
    )
      throw Error('Invalid mark request.')
    const file = path.join(marks, hash(id) + '.mark')
    if (action === 'list') {
      const result = []
      let failed = 0
      for (const f of fs.readdirSync(marks).filter((n) => /^[0-9a-f]{64}\.mark$/.test(n))) {
        try {
          const pathName = path.join(marks, f)
          const clear = await safeStorage.decryptStringAsync(read(pathName, 33000000))
          const item = JSON.parse(clear.result)
          if (hash(item.id) + '.mark' !== f) throw Error('Unexpected mark.')
          result.push({ id: item.id, bytes: item.bytes })
        } catch {
          failed++
        }
      }
      return send(s, 'marksResult', { token, result, failed })
    }
    if (!id) throw Error('Missing library id.')
    if (action === 'delete') fs.rmSync(file, { force: true })
    else if (action === 'put') {
      if (typeof bytes !== 'string' || bytes.length > 32000000)
        throw Error('Try a smaller signature image.')
      check(Buffer.from(bytes, 'base64'), 'pdf')
      if (!(await safeStorage.isAsyncEncryptionAvailable()))
        throw Error('Unlock your login Keychain first.')
      atomic(file, await safeStorage.encryptStringAsync(JSON.stringify({ id, bytes })))
    } else throw Error('Unknown library action.')
    send(s, 'marksResult', { token })
  } catch (e) {
    send(s, 'marksResult', { token, error: e.message })
  }
}
async function receive(s, m) {
  if (!m || typeof m.type !== 'string' || s.win.isDestroyed()) return
  if (__QA__ && (await require('./qa.cjs').testMessage({ s, m, root, log, send, app }))) return
  if (m.type === 'ready') {
    if (s.ready) return
    s.ready = true
    return load(s, s.initial)
  }
  if (!s.ready) return
  switch (m.type) {
    case 'advanced':
      if (s.ext === 'pdf') s.advanced = m.open === true
      return
    case 'open':
    case 'openPdf':
      return open(s, m.type === 'openPdf')
    case 'new':
      if (Object.hasOwn(templates, m.key))
        return s.ext ? create({ key: m.key }) : load(s, { key: m.key })
      return
    case 'home':
      return s.ext ? create() : home(s)
    case 'setup':
      return dialog.showMessageBox(s.win, {
        message: 'Open files with Folio by default',
        detail:
          'Move Folio to Applications. In Finder, select one document and press ⌘I. Under Open with, choose Folio, then Change All. Repeat for each file type.',
      })
    case 'folder':
      return s.file ? shell.showItemInFolder(s.file) : shell.openPath(root)
    case 'clear':
      if (!s.ext) {
        fs.rmSync(recentFile, { force: true })
        home(s)
      }
      return
    case 'recent':
      if (!s.ext && s.offered.has(m.path)) load(s, { file: m.path, copy: s.offered.get(m.path) })
      return
    case 'close':
      return s.win.close()
  }
  if (!s.ext) return
  if (typeof m.bytes === 'string' && m.bytes.length > 90000000)
    throw Error('This file exceeds the 64 MB limit.')
  if (m.type === 'marks') return library(s, m)
  if (m.type === 'changed' && Number.isSafeInteger(m.rev) && m.rev > s.rev) {
    s.dirty = true
    s.rev = m.rev
    title(s)
  }
  if (m.type === 'saveStart') s.saving = true
  if (m.type === 'failed') return cancel(s)
  if (m.type === 'save' && s.saving && Number.isSafeInteger(m.rev)) return save(s, m)
  if (m.type === 'draft' && s.dirty && s.rev === m.rev && !s.saving) {
    const data = Buffer.from(m.bytes, 'base64')
    check(data, s.ext)
    atomic(s.draft, data)
    send(s, 'drafted', { rev: m.rev })
  }
  if (m.type === 'txt' && s.ext === 'docx') {
    const dest = pick(s, 'txt')
    if (dest) atomic(dest, String(m.text))
  }
  if (m.type === 'image' && s.ext === 'pptx') {
    const b = Buffer.from(m.bytes, 'base64')
    if (b.length > max || b.readUInt32BE(0) !== 0x89504e47) throw Error('Invalid image.')
    const dest = pick(s, 'png')
    if (dest) atomic(dest, b)
  }
  if (m.type === 'pdf' && s.ext !== 'pdf' && !s.printing) {
    s.printing = true
    try {
      const dest = pick(s, 'pdf')
      if (!dest) return
      const data = await s.win.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      })
      check(data, 'pdf')
      atomic(dest, data)
      send(s, 'toast', { text: 'PDF saved as ' + path.basename(dest) })
    } finally {
      s.printing = false
      send(s, 'printDone')
    }
  }
}
ipcMain.on('editor', (event, m) => {
  const s = windows.get(event.sender.id)
  if (
    !s ||
    !event.senderFrame ||
    event.senderFrame !== event.sender.mainFrame ||
    event.senderFrame.url !== url
  )
    return
  receive(s, m).catch((e) => {
    if (m.type === 'save') cancel(s)
    if (m.type === 'draft')
      return send(s, 'toast', { text: 'Recovery copy unavailable. Please save your changes.' })
    error(s, e)
    if (!s.ext) home(s)
  })
})
function create(initial = {}) {
  const win = new BrowserWindow({
    title: 'Folio',
    show: false,
    width: 1300,
    height: 860,
    minWidth: 780,
    minHeight: 550,
    backgroundColor: '#f8f9fa',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
      webviewTag: false,
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: !__QA__,
    },
  })
  const web = win.webContents,
    id = web.id,
    s = { win, initial, offered: new Map() }
  windows.set(id, s)
  web.setWindowOpenHandler(() => ({ action: 'deny' }))
  web.on('will-navigate', (e) => e.preventDefault())
  web.on('will-attach-webview', (e) => e.preventDefault())
  web.on('page-title-updated', (e) => e.preventDefault())
  web.on('render-process-gone', () => {
    s.crashed = true
    error(s, Error('The editor stopped. Check Saved copies for the latest recovery file.'))
    win.destroy()
  })
  win.on('close', (e) => {
    if (s.advanced && !win.webContents.isCrashed()) {
      e.preventDefault()
      quitting = false
      send(s, 'leaveAdvanced')
      return
    }
    if (s.saving || s.printing) {
      e.preventDefault()
      quitting = false
      return
    }
    if (s.dirty) {
      const choice = dialog.showMessageBoxSync(win, {
        type: 'question',
        message: 'Save changes to ' + s.name + '?',
        buttons: ['Save', 'Cancel', 'Discard'],
        cancelId: 1,
        defaultId: 0,
      })
      if (choice !== 2) {
        e.preventDefault()
        if (choice === 0) {
          s.closing = true
          s.saving = true
          send(s, 'saveNow')
        } else quitting = false
        return
      }
    }
    if (!s.crashed) eraseDraft(s)
  })
  win.on('closed', () => {
    windows.delete(id)
    if (quitting) setImmediate(() => app.quit())
  })
  if (__QA__)
    web.on('console-message', (_e, d) => {
      if (d.level === 'error') log(d.message.slice(0, 280))
    })
  else win.once('ready-to-show', () => win.show())
  web.loadURL(url).catch((e) => error(s, e))
}
function menu() {
  const active = () => windows.get(BrowserWindow.getFocusedWindow()?.webContents.id)
  const key = (label, accelerator, k, shift = false) => ({
    label,
    accelerator,
    click: () => {
      const s = active()
      if (s?.ext) send(s, 'shortcut', { key: k, shift })
    },
  })
  const file = {
    label: 'File',
    submenu: [
      { label: 'New Document', accelerator: 'CmdOrCtrl+N', click: () => create({ key: 'blank' }) },
      {
        label: 'New Presentation',
        accelerator: 'CmdOrCtrl+Alt+N',
        click: () => create({ key: 'slides' }),
      },
      {
        label: 'Open…',
        accelerator: 'CmdOrCtrl+O',
        click: () => {
          const s = active()
          if (s) {
            try {
              open(s)
            } catch (e) {
              error(s, e)
            }
          } else create()
        },
      },
      { label: 'Templates and Recent Files', click: () => create() },
      { type: 'separator' },
      key('Save', 'CmdOrCtrl+S', 's'),
      key('Save As…', 'CmdOrCtrl+Shift+S', 's', true),
      key('Print…', 'CmdOrCtrl+P', 'p'),
      { role: 'close' },
    ],
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'appMenu' },
      file,
      { role: 'editMenu' },
      { role: 'windowMenu' },
      {
        role: 'help',
        submenu: [
          {
            label: 'Folio Help',
            click: () => (active() ? send(active(), 'shortcut', { key: 'F1' }) : create()),
          },
        ],
      },
    ])
  )
}
app.whenReady().then(() => {
  for (const f of [root, versions, drafts, marks]) fs.mkdirSync(f, { recursive: true, mode: 0o700 })
  localAssets()
  menu()
  online = true
  if (__QA__) {
    require('./qa.cjs').start({ app, root, create, log })
    return
  }
  if (pending.length) pending.forEach((file) => create({ file }))
  else create()
})
