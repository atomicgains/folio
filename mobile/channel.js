// No window.postMessage listener. Only this bundle can address the browser host.
const listeners = new Set()
let receive
export const channel = {
  connect(fn) {
    receive = fn
    return () => {
      receive = undefined
    }
  },
  postMessage(message) {
    receive?.(message)
  },
  subscribe(fn) {
    listeners.add(fn)
    return () => listeners.delete(fn)
  },
  dispatch(message) {
    for (const fn of listeners) fn(message)
  },
}
