import { createWorker } from 'tesseract.js'
import { PDFDocument } from 'pdf-lib'
import { zipSync } from 'fflate'
import { pageList } from './pageRanges.mjs'

// Each extra input gets a short-lived isolated viewer. Never switch the main
// editor's active document, mutate its page history or reuse its PDF password.
async function withInput(file, action, signal) {
  const target = document.createElement('div')
  target.style.cssText =
    'position:fixed;left:-1200px;top:0;width:600px;height:650px;visibility:hidden;pointer-events:none'
  target.inert = true
  document.body.append(target)
  let timer
  try {
    const [lib, wasmBinary] = await Promise.all([
      import('./viewer.js'),
      fetch('embedpdf.wasm', { signal }).then((r) => r.arrayBuffer()),
    ])
    // Snapshot provider-backed files just as the regular viewer does.
    const input = new File([await file.arrayBuffer()], file.name, { type: 'application/pdf' })
    const viewer = await new Promise((resolve, reject) => {
      const refuse = () =>
        reject(Error('Cannot read ' + file.name + '. Check that it is an unprotected PDF.'))
      timer = setTimeout(refuse, 30000)
      lib.default.init({
        target,
        src: input,
        locale: 'en',
        warnBeforeLeaving: false,
        engine: {
          wasmBinary,
          worker: new URL('embedpdf-worker.js', location.href).href,
          encoderWorker: false,
        },
        features: { 'documents.open': false, 'documents.tabs': false },
        onReady(v) {
          v.documents.onOpenFailed(refuse)
          v.documents.onLocked(refuse)
          v.documents.onOpened(() => resolve(v))
        },
      })
    })
    clearTimeout(timer)
    signal.throwIfAborted()
    if (
      !viewer.documents.canDownload() ||
      !viewer.tryGet('selection')?.canCopy() ||
      !viewer.tryGet('pageEdit')?.canExtract() ||
      !viewer.tryGet('render')?.canRender()
    )
      throw Error('Copying is restricted in ' + file.name + '.')
    await viewer.tryGet('fonts')?.ensureLoaded()
    signal.throwIfAborted()
    return await action(viewer)
  } finally {
    clearTimeout(timer)
    target.replaceChildren()
    target.remove()
  }
}

export async function pageImage(viewer, index, density = 3) {
  const { width, height } = viewer.documents.getPage(index).size
  const scale = Math.min(density, (density === 3 ? 3000 : 2400) / Math.max(width, height))
  if (!(scale > 0 && Math.min(width, height) * scale >= 8)) throw Error('Unsupported page size.')
  const image = await viewer.get('render').renderPage(index, { scale, format: 'png' })
  return image.blob()
}

// Image cleanup applies only to the OCR working raster. No change reaches
// the original, even when the operation is cancelled between pages.
async function prepare(blob, cleanup, turn) {
  if (cleanup === 'none' && !turn) return blob
  const image = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    const sideways = turn % 180 !== 0
    canvas.width = sideways ? image.height : image.width
    canvas.height = sideways ? image.width : image.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((turn * Math.PI) / 180)
    ctx.drawImage(image, -image.width / 2, -image.height / 2)
    if (cleanup !== 'none') {
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height),
        pixels = data.data
      for (let k = 0; k < pixels.length; k += 4) {
        const y = (77 * pixels[k] + 150 * pixels[k + 1] + 29 * pixels[k + 2]) >> 8
        pixels[k] =
          pixels[k + 1] =
          pixels[k + 2] =
            cleanup === 'bw' ? (y < 158 ? 0 : 255) : (y - 128) * 1.4 + 128
      }
      ctx.putImageData(data, 0, 0)
    }
    return await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Could not prepare the scan.'))), 'image/png')
    )
  } finally {
    image.close()
  }
}

export async function recognize({
  viewer,
  range,
  pages,
  files,
  cleanup,
  turn,
  progress,
  maxBytes,
  signal,
}) {
  const many = files.length > 0
  const list = many ? [] : pageList(range, pages)
  if (files.length > 30 || files.reduce((sum, f) => sum + f.size, 0) > maxBytes)
    throw Error('Choose up to 30 PDFs totaling at most ' + maxBytes / 1048576 + ' MiB.')
  const limit = __MOBILE__ ? 25 : 100
  let processed = 0,
    totalBytes = 0,
    confidence = 0,
    stage = 'Preparing English OCR',
    captured = []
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
      if (m.status === 'recognizing text') progress(stage + ' · ' + Math.round(m.progress * 100) + '%')
    },
  })
  async function scan(v, indices, label) {
    if (!indices.length || processed + indices.length > limit)
      throw Error('Select up to ' + limit + ' pages in a batch.')
    const combined = await PDFDocument.create()
    for (const [i, index] of indices.entries()) {
      signal.throwIfAborted()
      stage = label + ' · Page ' + (i + 1) + ' of ' + indices.length
      progress(stage)
      const picture = await prepare(await pageImage(v, index), cleanup, turn)
      signal.throwIfAborted()
      let { data } = await worker.recognize(picture, {}, { text: true, pdf: true })
      signal.throwIfAborted()
      if (!data.text.trim()) {
        // Sparse pages can be missed as a single text block. Render at a
        // different density and look for individual lines before giving up.
        const retry = await prepare(
          await pageImage(v, index, 2),
          cleanup === 'none' ? 'gray' : cleanup,
          turn
        )
        signal.throwIfAborted()
        const second = await worker.recognize(
          retry,
          { tessedit_pageseg_mode: '11' },
          { text: true, pdf: true }
        )
        if (second.data.text.trim()) data = second.data
        signal.throwIfAborted()
      }
      if (!data.pdf?.length || (totalBytes += data.pdf.length) > maxBytes)
        throw Error('The OCR result is too large. Use fewer pages.')
      processed++
      confidence += data.confidence || 0
      captured.push(
        (many || indices.length > 1 ? label + ' · Page ' + (index + 1) + '\n' : '') +
          (data.text.trim() ? data.text : '[No text recognized on this page. Check the scan.]')
      )
      // Tesseract infers DPI from pixels and can turn Letter into a 26-inch sheet.
      // Scale both the raster and its invisible text back into PDF points, including
      // single-page exports. Only parse the worker's own freshly generated PDF.
      const original = await PDFDocument.load(data.pdf)
      const [page] = await combined.copyPages(original, [0])
      const { width, height } = v.documents.getPage(index).size
      const sideways = turn % 180 !== 0
      page.scale(
        (sideways ? height : width) / page.getWidth(),
        (sideways ? width : height) / page.getHeight()
      )
      combined.addPage(page)
    }
    return combined.save()
  }
  try {
    let output
    if (many) {
      const entries = {}
      for (const [i, file] of files.entries()) {
        signal.throwIfAborted()
        const name =
          String(i + 1).padStart(2, '0') +
          '-' +
          file.name
            .replace(/\.pdf$/i, '')
            .replace(/[^\p{L}\p{N} _-]/gu, '_')
            .slice(0, 84)
        entries[name + '-searchable.pdf'] = await withInput(
          file,
          (v) => {
            const n = v.documents.getActive().pageCount
            if (!n || n > limit - processed)
              throw Error('Choose up to ' + limit + ' pages across all the files.')
            return scan(
              v,
              Array.from({ length: n }, (_, k) => k),
              file.name
            )
          },
          signal
        )
      }
      output = [zipSync(entries, { level: 0 }), 'application/zip', 'Folio-searchable-files.zip']
    } else {
      const data = await scan(viewer, list, 'Current PDF')
      output = [
        data,
        'application/pdf',
        'Folio-searchable-' + (list.length === 1 ? list[0] + 1 : 'pages') + '.pdf',
      ]
    }
    return { output, text: captured.join('\n\n'), confidence: Math.round(confidence / processed) }
  } finally {
    await worker.terminate()
  }
}
