import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'

// The standalone build (open index.html from any folder, even by double-click)
// uses #/page addresses, because there is no server to answer /page.
const Router = import.meta.env.VITE_STANDALONE === '1' ? HashRouter : BrowserRouter
import '@fontsource-variable/unbounded'
import '@fontsource-variable/manrope'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './index.css'
import App from './App'

// Coming back from Google sign-in or an email-confirmation link (?code=…):
// the standalone build has one page, so open its #/login screen to finish.
if (import.meta.env.VITE_STANDALONE === '1') {
  const q = new URLSearchParams(window.location.search)
  if ((q.has('code') || q.has('error_description')) && !window.location.hash.startsWith('#/login')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/login')
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
)
