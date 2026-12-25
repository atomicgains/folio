// Local recovery and signature data. A non-exportable browser key prevents a
// copied payload alone being useful. Same-origin code and an unlocked session
// can still access this store. These are working copies, not durable backups.
const namespace = 'folio-v1:' + new URL('.', location.href).pathname
let opening
function db() {
  if (!opening)
    opening = new Promise((resolve, reject) => {
      const req = indexedDB.open(namespace, 1)
      req.onupgradeneeded = () => {
        for (const name of ['keys', 'index', 'files', 'marks']) req.result.createObjectStore(name)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  return opening
}
async function transact(names, mode, op) {
  const database = await db()
  return new Promise((resolve, reject) => {
    const tx = database.transaction(names, mode)
    const result = op((name) => tx.objectStore(name))
    tx.oncomplete = () => resolve(result?.result)
    tx.onabort = () => reject(tx.error || Error('Storage unavailable'))
  })
}
const read = (store, id) => transact(store, 'readonly', (s) => s(store).get(id))
async function deviceKey() {
  const key = await read('keys', 'local')
  if (key) return key
  const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
  try {
    await transact('keys', 'readwrite', (s) => s('keys').add(fresh, 'local'))
    return fresh
  } catch (error) {
    const other = await read('keys', 'local')
    if (other) return other
    throw error
  }
}
function algorithm(store, id, iv) {
  return { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(store + ':' + id) }
}
async function seal(store, id, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { iv, cipher: await crypto.subtle.encrypt(algorithm(store, id, iv), await deviceKey(), data) }
}
async function unlock(store, id, record) {
  if (!record) throw Error('This copy is no longer available.')
  return new Uint8Array(
    await crypto.subtle.decrypt(algorithm(store, id, record.iv), await deviceKey(), record.cipher)
  )
}
export async function recent() {
  const items = await transact('index', 'readonly', (s) => s('index').getAll())
  return items.sort((a, b) => b.time - a.time)
}
export async function openCopy(id) {
  return unlock('files', id, await read('files', id))
}
export async function writeCopy(id, name, data, draft) {
  const sealed = await seal('files', id, data)
  await transact(['files', 'index'], 'readwrite', (s) => {
    s('files').put(sealed, id)
    s('index').put({ id, name, time: Date.now(), size: data.length, draft }, id)
  })
}
export async function removeCopy(id) {
  await transact(['index', 'files'], 'readwrite', (s) => {
    s('index').delete(id)
    s('files').delete(id)
  })
}
export async function marks(action, id, data) {
  if (action === 'list') {
    const items = await transact('marks', 'readonly', (s) => s('marks').getAll())
    return Promise.all(
      items.map(async (item) => ({ id: item.id, bytes: await unlock('marks', item.id, item) }))
    )
  }
  if (typeof id !== 'string' || !id || id.length > 300) throw Error('Invalid signature ID')
  if (action === 'delete') return transact('marks', 'readwrite', (s) => s('marks').delete(id))
  if (action !== 'put' || !data?.length || data.length > 8 * 1024 * 1024)
    throw Error('Invalid or oversized signature')
  const sealed = await seal('marks', id, data)
  await transact('marks', 'readwrite', (s) => s('marks').put({ ...sealed, id }, id))
}
