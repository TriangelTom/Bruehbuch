import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { App } from './App'
import './index.css'
import { initTheme } from './lib/theme'
import { startAutoSync } from './sync/manager'

initTheme()
// Bittet den Browser, die Daten nicht von selbst aufzuräumen.
void navigator.storage?.persist?.()
startAutoSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Adressen mit # funktionieren auf jedem einfachen Webserver ohne Einrichtung. */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
