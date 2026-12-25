// The upstream page-host protocol uses DOM events on one canvas. Keep it
// confined to this local frame. No window messages or native bridge are needed.
const frame = window.frameElement
const canvas = document.querySelector('#pdfcraft')
if (frame) {
  const relay = (type, detail) => frame.dispatchEvent(new CustomEvent('folio:' + type, { detail }))
  for (const type of ['ready', 'dirty', 'failed', 'save'])
    canvas.addEventListener('pdfcraft:' + type, (event) => relay(type, event.detail))
  frame.addEventListener(
    'folio:open',
    (e) => {
      // wasm-bindgen checks the JavaScript realm of the incoming buffer.
      // Construct the copy in this frame and wait for its ready callback to return.
      const detail = { name: e.detail.name, bytes: new Uint8Array(e.detail.bytes).slice().buffer }
      setTimeout(() => {
        canvas.dispatchEvent(new CustomEvent('pdfcraft:open', { detail }))
        canvas.focus()
      }, 0)
    },
    { once: true }
  )
  try {
    const [{ default: init }, response] = await Promise.all([
      import('./craft.js'),
      fetch('./craft.deflate'),
    ])
    if (!response.ok) throw Error('PDF module unavailable')
    const stream = response.body.pipeThrough(new DecompressionStream('deflate'))
    await init({
      module_or_path: new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }),
    })
  } catch (error) {
    relay('failed', { error: String(error) })
  }
}
