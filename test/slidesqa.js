import { wait, send } from '../src/bridge'
// Drives real controls in an isolated QA build. Always use generated fixture files.
export async function slidesRun(m, { log, shot, once, key }) {
  try {
    for (let i = 0; i < 140 && window.folioSlides?.snapshot().status !== 'ready'; i++) await wait(100)
    const ed = window.folioSlides
    if (!ed || ed.snapshot().status !== 'ready')
      throw Error('Load failed: ' + document.body.innerText.slice(0, 320))
    await wait(750)
    const snap = ed.snapshot()
    log(
      'DECK OPEN',
      m.name,
      snap.slides.length,
      snap.slideWidth,
      snap.slideHeight,
      snap.notes,
      document.querySelector('.slideName')?.innerText
    )
    await shot('slides')
    if (m.name.startsWith('Edited slides')) {
      if (snap.slides.length !== 4 || snap.notes !== 'Synthetic speaker notes')
        throw Error('Edits missing after reopening')
      log('DECK REOPEN OK')
      return
    }
    if (snap.slides.length === 1) {
      document.querySelector('[title="New slide"]').click()
      await wait(450)
      if (ed.snapshot().slides.length !== 2) throw Error('New slide failed')
      const tools = () => document.querySelector('button[title^="Slide tools"]').click()
      tools()
      await wait(200)
      await shot('tools')
      document.querySelector('.deckTools .primary').click()
      await wait(240)
      if (document.querySelector('.deckTools')) throw Error('Transition command failed')
      tools()
      await wait(250)
      document.querySelector('.deckTools .secondary').click()
      await wait(390)
      if (document.querySelector('.deckTools')) throw Error('Chart insertion failed')
      await shot('chart')
      const saved = once('saved')
      key('s')
      await saved
      log('BLANK AND CHART OK')
      return
    }
    log('TEXT', ed.exec({ type: 'replaceAll', query: 'Project name', replacement: 'Coastal survey' }))
    log('NOTES', ed.exec({ type: 'setNotes', index: 0, text: 'Synthetic speaker notes' }))
    log('DUPLICATE', ed.exec({ type: 'duplicateSlide', index: 1 }))
    await wait(400)
    if (ed.snapshot().slides.length !== 4) throw Error('Slide count')
    await shot('slidesEdited')
    document.querySelector('.slideHeader button[title*="Find and replace"]').click()
    await wait(370)
    await shot('slideFind')
    if (!document.querySelector('.slideSurface input:not([type=hidden]):not([type=file])'))
      throw Error('Find control unavailable')
    key('Escape', false)
    await wait(200)
    const saved = once('saved')
    key('s', true, true)
    log('DECK SAVED', await saved)
    document.querySelector('[title="Export current slide to PNG"]').click()
    await wait(1300)
    const done = once('printDone')
    document.querySelector('[title="Export all slides to PDF as images"]').click()
    await Promise.race([
      done,
      wait(17000).then(() => {
        throw Error('No PDF saved. ' + document.body.innerText.slice(-300))
      }),
    ])
    await wait(350)
    log('DECK PDF OK')
    document.querySelector('.present').click()
    await wait(700)
    await shot('present')
    if (
      !document.querySelector('.pptx-show') ||
      document.querySelector('.toast')?.getClientRects().length
    )
      throw Error('Slide show did not cover the editing UI')
    log('PRESENT OK')
    log('DECK COMPLETE')
  } catch (e) {
    log('FAILED', e.stack)
  } finally {
    send('finish')
  }
}
