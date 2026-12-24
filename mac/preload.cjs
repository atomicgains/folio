// Only the top-level, packaged editor gets this narrow message port. Never pass IPC event objects to a renderer.
const { contextBridge, ipcRenderer } = require('electron')
if (process.isMainFrame) {
  const listeners = new Set()
  ipcRenderer.on('reply', (_event, data) => {
    for (const listener of listeners) listener(data)
  })
  contextBridge.exposeInMainWorld('folioHost', {
    postMessage: (message) => ipcRenderer.send('editor', message),
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  })
}
