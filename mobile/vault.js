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
// Keep the same database and keys for phones upgraded from earlier releases.
// A second key in the files store holds at most one previous manual save.
const previousKey = (id) => [id, 'previous']
const revision = (entry) => (entry ? entry.version || 'legacy-' + entry.time : null)

// Compare and modify within one transaction. The per-tab queue alone cannot
// detect a save or deletion in another window. Async crypto runs outside it.
async function checked(id, expected, mode, apply) {
  const database = await db()
  return new Promise((resolve, reject) => {
    const tx = database.transaction(['files', 'index'], mode)
    const index = tx.objectStore('index'),
      files = tx.objectStore('files')
    const request = index.get(id)
    let result, problem
    request.onsuccess = () => {
      const actual = request.result
      if (revision(actual) !== revision(expected)) {
        problem = new Error('This file changed in another window. Reopen it from the file list.')
        problem.name = 'VersionConflict'
        tx.abort()
        return
      }
      try {
        result = apply(index, files, actual)
      } catch (error) {
        problem = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(result?.result)
    tx.onabort = () => reject(problem || tx.error || Error('Storage unavailable'))
  })
}
export async function openCopy(record, previous = false) {
  const { id } = record
  const payload = await checked(id, record, 'readonly', (_, files) =>
    files.get(previous ? previousKey(id) : id)
  )
  return unlock('files', id, payload)
}
export async function writeCopy(record, name, data, draft, unchanged = false) {
  const id = record?.id || crypto.randomUUID()
  const sealed = await seal('files', id, data)
  const next = { id, name, time: Date.now(), size: data.byteLength, draft, version: crypto.randomUUID() }
  await checked(id, record, 'readwrite', (index, files, old) => {
    if (old && !old.draft && !unchanged) {
      // A series of autosaves must not rotate out the last intentional save.
      const last = files.get(id)
      last.onsuccess = () => {
        if (last.result) files.put(last.result, previousKey(id))
      }
      next.previous = { name: old.name, time: old.time, size: old.size }
    } else if (old?.previous) next.previous = old.previous
    files.put(sealed, id)
    index.put(next, id)
  })
  return next
}
export async function renameCopy(record, name) {
  const next = { ...record, name, version: crypto.randomUUID() }
  await checked(record.id, record, 'readwrite', (index) => index.put(next, record.id))
  return next
}
export async function removeCopy(record) {
  await checked(record.id, record, 'readwrite', (index, files) => {
    index.delete(record.id)
    files.delete(record.id)
    files.delete(previousKey(record.id))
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
