import { useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Hinweis auf eine neue Version. Erscheint nie in Formularen, damit keine Eingabe verloren geht. */
export function UpdateBanner() {
  const watching = useRef(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration || watching.current) return
      watching.current = true
      // Apps auf dem Homescreen bleiben oft tagelang offen, deshalb bei jeder Rückkehr nachsehen.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') registration.update().catch(() => {})
      })
    },
  })
  if (!needRefresh) return null
  return (
    <div role="status" className="mb-6 flex items-center justify-between gap-3 rounded-2xl bg-surface py-2 pr-2 pl-4">
      <span>Neue Version verfügbar</span>
      <button
        type="button"
        className="h-12 rounded-xl bg-accent px-4 font-medium text-on-accent active:opacity-80"
        onClick={() => void updateServiceWorker(true)}
      >
        Aktualisieren
      </button>
    </div>
  )
}
