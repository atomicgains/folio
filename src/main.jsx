import React, { useState, useEffect, useCallback, useRef } from 'react'
import { createRoot } from 'react-dom/client'

import './folio.css'
import Home from './Home'
const PdfEditor = React.lazy(() => import('./PdfEditor'))
import './pdf.css'
import './slides.css'
import './phrases.css'
// Keep large layout engines out of the start screen. esbuild emits shared chunks for React.
function lazyEngine(css, load) {
  return React.lazy(async () => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = css
    const ready = new Promise((ok, fail) => {
      link.onload = ok
      link.onerror = () => fail(Error('Cannot load editor styles.'))
    })
    document.head.append(link)
    const [module] = await Promise.all([load(), ready])
    return module
  })
}
const Editor = lazyEngine('word.css', () => import('./Editor'))
const Slides = lazyEngine('deck.css', () => import('./Slides'))
import { send, listen, fromBase64 } from './bridge'
if (__QA__) require('../test/qa')
class Guard extends React.Component {
  state = { error: null }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidCatch(error) {
    if (__QA__) send('log', { text: error.stack })
  }
  render() {
    return this.state.error ? (
      <div className="starting">
        <strong>Folio couldn’t display this file.</strong>
        <span>{this.state.error.message}</span>
        <button className="primary" onClick={() => send('home')}>
          Open another window
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
function App() {
  const [page, setPage] = useState(null),
    [message, setMessage] = useState('')
  const timer = useRef(null)
  const toast = useCallback((text) => {
    setMessage(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMessage(''), 5600)
  }, [])
  useEffect(() => {
    const stop = listen((m) => {
      if (m.type === 'home') setPage(m)
      if (m.type === 'doc') {
        const data = fromBase64(m.bytes)
        setPage({ ...m, data, bytes: undefined })
      }
      if (m.type === 'toast') toast(m.text)
    })
    send('ready')
    return () => {
      stop()
      clearTimeout(timer.current)
    }
  }, [toast])
  return (
    <Guard>
      <React.Suspense fallback={<div className="starting">Opening editor…</div>}>
        {!page ? (
          <div className="starting">
            <img src="logo.png" width="46" height="46" alt="" />
            Opening Folio…
          </div>
        ) : page.type === 'home' ? (
          <Home data={page} />
        ) : page.isPptx ? (
          <Slides file={page} toast={toast} />
        ) : page.isPdf ? (
          <PdfEditor file={page} toast={toast} />
        ) : (
          <Editor file={page} toast={toast} />
        )}
      </React.Suspense>
      {message && (
        <button className="toast" role="status" onClick={() => setMessage('')}>
          {message}
        </button>
      )}
    </Guard>
  )
}
const root = createRoot(document.querySelector('#app'))
if (__MOBILE__) {
  const Mobile = require('../mobile/Mobile').default
  root.render(<Mobile editors={{ docx: Editor, pptx: Slides, pdf: PdfEditor }} />)
} else root.render(<App />)
