import { send, wait, listen } from '../src/bridge'
const log = (...a) =>
  send('log', {
    text: 'PDFTEST ' + a.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' '),
  })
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
export async function pdfRun(m) {
  try {
    log('Starting', m.name)
    for (let n = 0; n < 115 && !window.folioPdf; n++) await wait(100)
    await wait(1100)
    const v = window.folioPdf
    const el = window.folioPdfElement
    log(
      'element',
      !!el,
      'viewer',
      !!v,
      'status',
      el?.viewer?.documents?.getActive(),
      'text',
      el?.shadowRoot?.textContent?.slice(-400)
    )
    await shot('pdfWindow')
    if (!v) throw Error('PDF viewer did not open')
    if (m.name.startsWith('Interaction test') || m.name.startsWith('Advanced check')) {
      document.querySelector('.pdfTop [aria-label^="PDF tools"]').click()
      await wait(200)
      const action = (label) =>
        [...document.querySelectorAll('.toolResults button')].find((b) => b.textContent.includes(label))
      if (!action('Select the saved PDF') || action('Select the saved PDF').disabled)
        throw Error('Saved PDF folder action unavailable')
      action('Recognize text').click()
      await wait(200)
      if (!document.querySelector('.pdfTools input[webkitdirectory]')?.webkitdirectory)
        throw Error('Folder OCR requires a directory picker')
      document.querySelector('[aria-label="Close PDF tools"]').click()
      await wait(150)
      document.querySelector('.pdfTop [aria-label^="PDF tools"]').click()
      await wait(200)
      document.querySelector('.toolResults button').click()
      const frame = () => document.querySelector('.advancedPdf iframe')
      for (let n = 0; n < 130 && (!frame() || document.querySelector('.advWait')); n++) await wait(120)
      const canvas = frame()?.contentDocument?.querySelector('#pdfcraft')
      if (!canvas || document.querySelector('.advWait'))
        throw Error('Advanced PDF did not load. ' + document.querySelector('.advWait')?.innerText)
      for (let i = 0; i < 12 && !document.querySelector('.advBar .primary'); i++) {
        await wait(550)
        canvas.focus()
        const macOS = navigator.platform.startsWith('Mac')
        for (const type of ['keydown', 'keyup'])
          canvas.dispatchEvent(
            new (frame().contentWindow.KeyboardEvent)(type, {
              bubbles: true,
              cancelable: true,
              key: 's',
              code: 'KeyS',
              ctrlKey: !macOS,
              metaKey: macOS,
            })
          )
      }
      if (!document.querySelector('.advBar .primary'))
        throw Error('Advanced PDF save event unavailable.')
      await shot('advanced')
      document.querySelector('.advBar .secondary').click()
      await wait(200)
      document.querySelector('.advancedPdf .dialog .secondary').click()
      await wait(400)
      log('ADVANCED PDF READY AND EXPORTED')
      if (m.name.startsWith('Advanced check')) {
        send('finish')
        return
      }
    }
    const doc = v.documents,
      form = v.get('form'),
      a = v.get('annotation'),
      stamp = v.get('stamp'),
      sign = v.get('signature'),
      sel = v.get('selection')
    const first = doc.getPage(0)
    log(
      'page',
      first,
      'fields',
      form.list().map((f) => [f.name, f.ref, form.getValue(f.ref)])
    )
    document.querySelector('.pdfTop .sign').click()
    await wait(600)
    log(
      'library',
      stamp.listLibraries().map((f) => [f.name, f.kind]),
      stamp.listAssets().map((f) => f.id)
    )
    await shot('signPanel')
    if (m.name.startsWith('Interaction test')) {
      const root = el.shadowRoot
      const press = (pattern, n = 0) => {
        const list = Array.from(root.querySelectorAll('button')).filter((b) =>
          pattern.test(b.textContent.trim())
        )
        const b = list[n]
        if (!b) throw Error('Missing button ' + pattern)
        b.click()
      }
      const set = (node, text) => {
        if (!node) throw Error('Missing input')
        node.value = text
        node.dispatchEvent(new Event('input', { bubbles: true }))
        node.dispatchEvent(new Event('change', { bubbles: true }))
      }
      press(/New signature/i)
      await wait(450)
      press(/^Type$/)
      await wait(380)
      set(root.querySelector('input[placeholder="Your name"]'), 'TEST ONLY')
      set(root.querySelector('input[placeholder="Type your name"]'), 'Sample')
      await wait(490)
      await shot('maker')
      press(/^Save$/)
      await wait(1300)
      log(
        'user library',
        stamp.listLibraries().map((l) => l.name),
        stamp.listAssets().map((a) => [a.id, a.kind])
      )
      await shot('savedLibrary')
      const lib = stamp.listLibraries().find((l) => l.name === 'TEST ONLY')
      if (!lib || !stamp.listAssets().some((a) => a.libraryId === lib.id && a.name === 'signature'))
        throw Error('The typed signature was not saved')
      const page = v.get('pageEdit')
      document.querySelector('.pdfTop [aria-label="Pages"]').click()
      await wait(300)
      await page.rotateBy([1], 90)
      await page.duplicate([1])
      await wait(300)
      log(
        'new pages',
        doc.listPages().map((p) => p.rotation)
      )
      await shot('pages')
      const saved = once('saved')
      document.querySelector('.pdfAction.savePdf').click()
      log('saved in place', await Promise.race([saved, wait(4000).then(() => null)]))
      log('Add text', await v.commands.execute('tool:free-text'))
      await wait(300)
      const prep = await doc.preparePrint()
      log('Print prepared', prep.pageCount, prep.quality)
      prep.destroy()
      log('INTERACTION TEST COMPLETE')
      send('finish')
      return
    }
    if (m.name.startsWith('Edited sample')) {
      if (!stamp.listAssets().some((item) => item.name === 'signature'))
        throw Error('Saved mark missing after relaunch')
      log(
        'REOPEN OK',
        form.list().map((f) => form.getValue(f.ref))
      )
      send('finish')
      return
    }
    document.querySelector('.pdfTop .sign').click()
    await wait(200)
    sel.select({ page: first.ref, start: 0, count: 7 })
    await wait(370)
    log('selection', await sel.readText(), sel.listRects(first.ref))
    const replaceButton = document.querySelector('[aria-label="Replace text"]')
    replaceButton.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))
    replaceButton.click()
    await wait(220)
    const rep = document.querySelector('.replacement')
    if (rep) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(rep, 'Friday')
      rep.dispatchEvent(new Event('input', { bubbles: true }))
      await wait(100)
      await shot('replacePDF')
      document.querySelector('.pdfReplace .primary').click()
      await wait(950)
      log(
        'replaced',
        document.querySelector('.pdfReplace [role=alert]')?.innerText,
        document.querySelector('.toast')?.innerText
      )
      if (document.querySelector('.pdfReplace')) document.querySelector('.pdfReplace .secondary').click()
    } else log('no replace dialog', document.querySelector('.toast')?.innerText)
    for (const f of form.list()) {
      const val = form.getValue(f.ref)
      if (val && 'checked' in val) await form.setValue(f.ref, { checked: true })
      if (val && 'value' in val) await form.setValue(f.ref, { value: 'QA Visitor' })
    }
    let asset = stamp.listAssets().find((s) => s.kind === 'signature')
    if (!asset) {
      const library =
        stamp.listLibraries().find((l) => l.kind === 'signatures') ||
        (await stamp.createLibrary('Folio QA', { kind: 'signatures' })).library
      const r = await stamp.createAsset({
        libraryId: library.id,
        name: 'signature',
        kind: 'signature',
        mark: {
          kind: 'text',
          text: 'TEST MARK',
          fontFamily: 'helvetica-oblique',
          fontSize: 28,
          color: '#173e68',
        },
      })
      asset = r.asset
    }
    log('created asset', asset.id)
    const result = await sign.placeMark(
      { assetId: asset.id },
      { page: 0, center: { x: 180, y: 438 }, targetWidth: 160 }
    )
    log('mark result', result)
    await wait(900)
    await shot('signed')
    const saved = once('saved')
    document.querySelector('.pdfAction.saveAs').click()
    const final = await Promise.race([saved, wait(4500).then(() => null)])
    log('saved', final, document.querySelector('.toast')?.innerText)
    await wait(450)
    send('finish')
  } catch (e) {
    log('ERROR', e.message, e.stack)
    send('finish')
  }
}
