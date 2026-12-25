// Report offline readiness only after the worker confirms a complete cache.
export async function prepareOffline() {
  if (!('serviceWorker' in navigator)) throw Error('Offline storage is unavailable in this browser.')
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
  const worker = reg.active || reg.installing || reg.waiting
  if (!worker) throw Error('Could not install offline support.')
  if (worker.state !== 'activated')
    await new Promise((resolve, reject) => {
      const changed = () => {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', changed)
          if (worker.state === 'activated') resolve()
          else reject(Error('Offline installation failed.'))
        }
      }
      worker.addEventListener('statechange', changed)
      changed()
    })
  return new Promise((resolve, reject) => {
    const pipe = new MessageChannel()
    const timer = setTimeout(() => {
      pipe.port1.close()
      reject(Error('Offline check timed out.'))
    }, 12000)
    pipe.port1.onmessage = (event) => {
      clearTimeout(timer)
      pipe.port1.close()
      resolve(event.data === true)
    }
    worker.postMessage('offline-check', [pipe.port2])
  })
}
