import { Share, X } from 'lucide-react'
import { useState } from 'react'

const KEY = 'install-hint-hidden'

function shouldShow(): boolean {
  const installed =
    matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true)
  return !installed && matchMedia('(pointer: coarse)').matches && !localStorage.getItem(KEY)
}

/** Erklärt die Installation, solange die App nur im Browser läuft. */
export function InstallHint() {
  const [visible, setVisible] = useState(shouldShow)
  if (!visible) return null
  return (
    <section aria-label="Installation" className="mb-10 rounded-2xl bg-surface p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">Als App installieren</h2>
        <button
          type="button"
          aria-label="Hinweis ausblenden"
          className="-mt-2.5 -mr-3 grid size-12 shrink-0 place-items-center rounded-full text-muted active:bg-line"
          onClick={() => {
            localStorage.setItem(KEY, '1')
            setVisible(false)
          }}
        >
          <X size={20} aria-hidden />
        </button>
      </div>
      <p className="mt-1">
        Tippe in Safari auf Teilen <Share size={18} aria-hidden className="inline align-text-bottom" /> und dann auf „Zum
        Home-Bildschirm“.
      </p>
      <p className="mt-2 text-sm text-muted">
        Die installierte App hat einen eigenen Speicher. Was du hier schon eingetragen hast, nimmst du über
        Einstellungen, Backup mit.
      </p>
    </section>
  )
}
