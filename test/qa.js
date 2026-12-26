import { slidesRun } from './slidesqa'
import { pdfRun } from './pdfqa'
import { send, listen, wait, preparePrint, textOf } from '../src/bridge'
const log = (...args) =>
  send('log', { text: args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ') })
window.addEventListener('error', (e) => log('ERR', e.message, e.error?.stack))
window.addEventListener('unhandledrejection', (e) => log('REJ', String(e.reason), e.reason?.stack))
for (const k of ['warn', 'error']) {
  const orig = console[k]
  console[k] = (...a) => {
    log(k, ...a.map((x) => String(x).slice(0, 300)))
    orig(...a)
  }
}
const once = (t) =>
  new Promise((resolve) => {
    const off = listen((m) => {
      if (m.type === t) {
        off()
        resolve(m)
      }
    })
  })
async function shot(name) {
  const pending = once('captured')
  send('capture', { name })
  await pending
}
const key = (key, ctrlKey = true, shiftKey = false) =>
  window.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      ctrlKey,
      metaKey: ctrlKey,
      shiftKey,
      bubbles: true,
      cancelable: true,
    })
  )
async function run(m) {
  if (m.type === 'home') {
    await wait(450)
    await shot('home')
    log('home', document.body.innerText)
    if (!window.folioHost) {
      const nav = document.querySelectorAll('.rail nav button')
      nav[2].click()
      for (let n = 0; n < 60 && !document.querySelector('.handlerList div'); n++) await wait(100)
      const types = [...document.querySelectorAll('.handlerList b')].map((el) => el.textContent)
      if (types.join(',') !== 'DOCX,PDF,PPTX') throw Error('Windows file defaults unavailable')
      log('WINDOWS DEFAULTS OK', types)
      nav[0].click()
      await wait(200)
    }
    document.querySelector('.preview').click()
    return
  }
  if (m.type !== 'doc') return
  if (m.isPptx) return slidesRun(m, { log, shot, once, key })
  if (m.isPdf) return pdfRun(m)
  log('opening', m.name)
  for (let n = 0; n < 120 && !window.folioEditor; n++) await wait(70)
  await wait(900)
  const ed = window.folioEditor
  await shot(m.path ? 'editor' : 'blank')
  log('body', document.body.innerText.slice(0, 750))
  if (!ed) {
    log('NO EDITOR')
    send('finish')
    return
  }
  log(
    'state',
    ed.snapshot().editable,
    ed.getTotalPages(),
    ed.snapshot().parseError,
    ed.getAvailableFonts().slice(0, 15)
  )
  log(
    'pages',
    [...document.querySelectorAll('.docx-page')].map((p) => [
      p.className,
      p.dataset.pageIndex,
      p.clientWidth,
      p.clientHeight,
    ])
  )
  log(
    'elements',
    [...document.querySelectorAll('[data-testid]')]
      .slice(0, 35)
      .map((x) => x.getAttribute('data-testid'))
  )
  log(
    'ancestors',
    (() => {
      let r = document.querySelector('.topTools'),
        result = []
      for (let i = 0; i < 6 && r; i++, r = r.parentElement)
        result.push([r.tagName, r.className, r.dataset.testid])
      return result
    })()
  )
  const start = textOf(ed)
  if (m.path && m.name === 'New sample.docx') {
    log('REOPEN', start)
    send('finish')
    return
  }
  if (m.name !== 'Untitled' && !m.path) {
    log('TEMPLATE', m.name, start.slice(0, 120))
    await shot(m.name)
    send('finish')
    return
  }
  if (m.path) {
    const match = ed.findMatches('Auckland')[0]
    if (!match) throw Error('Test text missing')
    log('replace', ed.exec({ type: 'replaceMatch', match, text: 'Wellington' }))
  } else {
    // The report reads the live draft and must leave no changes of its own.
    const sample =
      'A journey. Journey. Take a deep dive. The power of a deep dive. In the world of maps.'
    if (!ed.exec({ type: 'insertText', text: sample }).ok) throw Error('Test text was refused')
    await wait(160)
    document.querySelector('.phraseStat').click()
    for (let n = 0; n < 60 && !document.querySelector('.phraseTotals'); n++) await wait(65)
    const rows = [...document.querySelectorAll('.phraseRow')]
    const count = (phrase) =>
      Number(
        rows.find((row) => row.querySelector('span').textContent === phrase)?.querySelector('strong')
          .textContent
      )
    if (
      count('journey') !== 2 ||
      count('deep dive') !== 2 ||
      count('the power of') !== 1 ||
      count('take a deep dive') !== 1
    )
      throw Error('Desktop phrase totals changed')
    if (
      new Set(
        [...document.querySelectorAll('.phraseColumn h3')].map((h) => h.getBoundingClientRect().left)
      ).size !== 4
    )
      throw Error('Expected four columns')
    rows.find((row) => row.querySelector('span').textContent === 'deep dive').click()
    await wait(150)
    await shot('phrases')
    document.querySelector('[aria-label="Close AI phrases"]').click()
    await wait(100)
    if (textOf(ed).trim() !== sample || !ed.exec({ type: 'undo' }).ok || textOf(ed) !== start)
      throw Error('Phrase review affected the document or undo history')
    log('PHRASES OK')
    log('insert', ed.exec({ type: 'insertText', text: 'A brand new documment.' }))
  }
  await wait(450)
  log('text', textOf(ed).slice(0, 550))
  log('status', document.querySelector('footer')?.innerText)
  if (!m.path) {
    key('F7', false)
    await wait(850)
    log('spell', document.querySelector('.spell')?.innerText)
    await shot('spell')
    if (document.querySelector('.spell .primary')) document.querySelector('.spell .primary').click()
    await wait(300)
    log('corrected', textOf(ed))
    key('Escape', false)
    key('F9', false)
    await wait(250)
    await shot('focus')
    key('F9', false)
    if (window.folioHost)
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', metaKey: true, altKey: true }))
    else key('h')
    await wait(200)
    function fill(selector, v) {
      const x = document.querySelector(selector)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(x, v)
      x.dispatchEvent(new Event('input', { bubbles: true }))
    }
    fill('.findBox [aria-label="Find in document"]', 'brand')
    fill('.findBox [aria-label="Replace with"]', 'shiny')
    await wait(320)
    await shot('find')
    log('find', document.querySelector('.findBox').innerText)
    document.querySelector('.findBox .primary').click()
    await wait(220)
    log('replaced', textOf(ed))
    key('Escape', false)
    await wait(200)
    document.querySelector('button[title="Dark theme"]')?.click()
    await wait(340)
    await shot('dark')
    document.querySelector('button[title="Light theme"]')?.click()
    await wait(160)
    const btn = document.querySelector('[data-menu=file] button')
    if (btn) {
      btn.click()
      await wait(250)
      log('menu', document.querySelector('[role=menu]')?.innerText)
      await shot('menu')
      btn.click()
    }
    let draft = await Promise.race([once('drafted'), wait(18000).then(() => null)])
    log('RECOVERY', draft)
    let save = once('saved')
    key('s', true, true)
    await save
    await wait(200)
    log('NEW SAVED', textOf(ed))
    send('finish')
    return
  }
  const saved = once('saved')
  key('s')
  await saved
  log('SAVED')
  await wait(300)
  const done = once('printDone'),
    p = await preparePrint(ed)
  log('print', p.width, p.height, document.querySelector('#paper').innerText.slice(0, 180))
  send('pdf', { width: p.width, height: p.height })
  await done
  p.undo()
  log('PDF done')
  send('finish')
}
listen((m) =>
  run(m).catch((e) => {
    log('FAILED', e.stack)
    send('finish')
  })
)
