import { Share as ShareIcon } from 'lucide-react'
import { useState } from 'react'
import { sendText } from '../lib/send'
import { type Share, shareMessage } from '../lib/share'
import { buttonStyles } from './ui'

/** Die Daten müssen beim Antippen fertig sein, sonst öffnet das iPhone den Teilen-Dialog nicht. */
export function ShareButton({ label, share }: { label: string; share: Share }) {
  const [message, setMessage] = useState('')
  return (
    <>
      <button
        type="button"
        className={buttonStyles.secondary}
        onClick={() =>
          void sendText(shareMessage(share, window.location.origin + window.location.pathname)).then(setMessage)
        }
      >
        <ShareIcon size={20} aria-hidden />
        {label}
      </button>
      {message && (
        <p role="status" className="py-1 text-center text-sm break-words whitespace-pre-wrap text-muted">
          {message}
        </p>
      )}
    </>
  )
}
