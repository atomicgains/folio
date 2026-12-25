// Both hosts use the same message protocol. No Node or filesystem object reaches the editor.
export const mac = !!window.folioHost
const win = __MOBILE__ ? require('../mobile/channel').channel : window.folioHost || window.chrome.webview
export function send(type, props = {}) {
  win.postMessage({ type, ...props })
}
// Mobile browsers can suspend timers as soon as the user switches apps.
// Start a best-effort snapshot while hidden, and avoid overlapping exports.
export function scheduleDraft(snapshot) {
  let running = false
  async function tick() {
    if (running) return
    running = true
    try {
      await snapshot()
    } finally {
      running = false
    }
  }
  const hidden = () => {
    if (document.hidden) tick()
  }
  const timer = setInterval(tick, 15000)
  document.addEventListener('visibilitychange', hidden)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', hidden)
  }
}
export function listen(fn) {
  if (mac || __MOBILE__) return win.subscribe(fn)
  const cb = (e) => fn(e.data)
  win.addEventListener('message', cb)
  return () => win.removeEventListener('message', cb)
}
if (mac)
  listen((m) => {
    if (m.type === 'shortcut')
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: m.key,
          metaKey: m.key !== 'F1',
          shiftKey: !!m.shift,
          bubbles: true,
          cancelable: true,
        })
      )
  })
export const mod = (e) => (mac ? e.metaKey : e.ctrlKey) && !e.altKey
export function shortcut(label) {
  return mac
    ? label
        .replace(/Ctrl\s*\+?\s*/g, '⌘')
        .replace(/Shift\s*\+?\s*/g, '⇧')
        .replace('⌘H', '⌘⌥F')
    : label
}
export function toBase64(bytes) {
  const b = new Uint8Array(bytes)
  if (b.toBase64) return b.toBase64()
  let text = ''
  for (let i = 0; i < b.length; i += 24576) text += String.fromCharCode(...b.subarray(i, i + 24576))
  return btoa(text)
}
export function fromBase64(s) {
  return Uint8Array.fromBase64
    ? Uint8Array.fromBase64(s)
    : Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export const paragraphs = (ed) => ed.getParagraphs({ fields: 'result' }).map((p) => p.acceptedText)
export const textOf = (ed) => paragraphs(ed).join('\r\n')
export const words = (s) => (s.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length
// Materialise virtualised pages at 100% for the native print engine. The
// caller restores the user's scroll position and zoom by invoking undo().
export async function preparePrint(ed) {
  const target = document.querySelector('#paper'),
    scroll = document.querySelector('.docx-editor__scroll-container')
  const old = scroll?.scrollTop,
    left = scroll?.scrollLeft,
    zoom = ed.getZoom(),
    mode = ed.getZoomMode()
  const undo = () => {
    target.replaceChildren()
    if (mode.type === 'fixed') ed.setZoom(zoom)
    else ed.setZoomMode(mode)
    requestAnimationFrame(() => {
      if (scroll) {
        scroll.scrollTop = old
        scroll.scrollLeft = left
      }
    })
  }
  try {
    ed.setZoom(1)
    ed.relayout({ sync: true })
    await document.fonts.ready
    await wait(120)
    const total = ed.getTotalPages(),
      sizes = []
    if (!total) throw Error('There are no pages to print yet.')
    const box = document.createElement('div')
    box.className = 'docx-editor print-sheet'
    target.replaceChildren(box)
    const style = document.createElement('style')
    target.prepend(style)
    for (let n = 0; n < total; n++) {
      const find = () => document.querySelector('#app .docx-page[data-page-index="' + n + '"]')
      if (!find()) {
        ed.scrollToPage(n + 1)
        for (let i = 0; i < 24 && !find(); i++) await wait(45)
      }
      const page = find()
      if (!page)
        throw Error(
          'Page ' + (n + 1) + ' could not be prepared. Try again after the file finishes opening.'
        )
      const rect = page.getBoundingClientRect()
      if (rect.width < 20 || rect.height < 20) throw Error('This page has no printable area.')
      const wh = rect.width + 'px ' + rect.height + 'px'
      if (!sizes.includes(wh)) sizes.push(wh)
      const copy = page.cloneNode(true)
      const key = 'folio' + sizes.indexOf(wh)
      Object.assign(copy.style, {
        position: 'relative',
        left: '0',
        top: '0',
        transform: 'none',
        boxShadow: 'none',
        margin: '0',
        page: key,
        breakAfter: n + 1 === total ? 'auto' : 'page',
        breakInside: 'avoid',
        overflow: 'hidden',
        width: rect.width + 'px',
        height: rect.height + 'px',
        border: 'none',
      })
      copy.querySelectorAll('canvas').forEach((c, i) => {
        try {
          c.getContext('2d').drawImage(page.querySelectorAll('canvas')[i], 0, 0)
        } catch {}
      })
      box.append(copy)
    }
    style.textContent = sizes
      .map((s, i) => '@page folio' + i + ' { size:' + s + '; margin:0; }')
      .join('\n')
    await Promise.all(
      Array.from(box.querySelectorAll('img')).map((el) => {
        el.loading = 'eager'
        return el.decode().catch(() => {})
      })
    )
    await document.fonts.ready
    await wait(90)
    const [width, height] = sizes[0].split(' ').map(parseFloat)
    return { width, height, undo }
  } catch (e) {
    undo()
    throw e
  }
}
