import { useLiveQuery } from 'dexie-react-hooks'
import { RefreshCw, Share } from 'lucide-react'
import { useState } from 'react'
import { db } from '../db/db'
import type { SyncState } from '../db/types'
import { formatMoment } from '../lib/date'
import { setPerson, usePerson } from '../lib/person'
import { decodeAccess, encodeAccess, normalizeUrl } from '../sync/access'
import { connect, disconnect, requestSync, SyncError, useSyncStatus } from '../sync/manager'
import { buttonStyles, Section, TextField, TextInput } from './ui'

export function SyncSection() {
  const person = usePerson()
  const state = useLiveQuery(async () => (await db.sync.get('state')) ?? null)
  return (
    <Section title="Abgleich" hint="Hält die Daten auf mehreren Handys über dein Home Assistant gleich.">
      <TextField label="Dein Name, steht an neuen Bezügen" value={person ?? ''} onChange={setPerson} />
      {state === null && <Connect />}
      {state && <Connected state={state} />}
    </Section>
  )
}

function Connect() {
  const [address, setAddress] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const invitation = decodeAccess(address)

  async function submit() {
    const url = normalizeUrl(address)
    const access = invitation ?? (url && key.trim() ? { url, key: key.trim() } : null)
    if (!access) {
      setError(url ? 'Der Schlüssel fehlt noch.' : 'Bitte gib eine Adresse ein, die mit https:// beginnt.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await connect(access)
    } catch (reason) {
      setError(reason instanceof SyncError ? reason.message : 'Das Verbinden hat nicht geklappt.')
      setBusy(false)
    }
  }

  return (
    <>
      <TextInput label="Adresse von Home Assistant oder Einladung" value={address} onChange={setAddress} />
      {invitation ? (
        <p className="text-muted">Einladung erkannt für {new URL(invitation.url).host}.</p>
      ) : (
        <TextInput label="Schlüssel" value={key} onChange={setKey} />
      )}
      <button type="button" className={buttonStyles.primary} disabled={busy} onClick={() => void submit()}>
        {busy ? 'Verbindet …' : 'Verbinden'}
      </button>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </>
  )
}

function Connected({ state }: { state: SyncState }) {
  const { running, error } = useSyncStatus()
  const [shared, setShared] = useState('')
  const [asking, setAsking] = useState(false)

  async function invite() {
    const text = encodeAccess(state)
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setShared('Einladung kopiert.')
      }
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) setShared(text)
    }
  }

  return (
    <div className="space-y-2">
      <p className="font-medium">Verbunden mit {new URL(state.url).host}</p>
      <p role="status" className="pb-2 text-muted">
        {running
          ? 'Gleicht ab …'
          : state.lastSuccess
            ? `Zuletzt abgeglichen: ${formatMoment(state.lastSuccess)}`
            : 'Noch nicht abgeglichen'}
      </p>
      {error && !running && (
        <p role="alert" className="pb-2">
          {error} Deine Änderungen sind auf dem Handy gespeichert und werden nachgeholt.
        </p>
      )}
      <button type="button" className={buttonStyles.secondary} disabled={running} onClick={() => void requestSync()}>
        <RefreshCw size={20} aria-hidden />
        Jetzt abgleichen
      </button>
      <button type="button" className={buttonStyles.secondary} onClick={() => void invite()}>
        <Share size={20} aria-hidden />
        Zweites Handy einladen
      </button>
      <p className="text-sm break-all text-muted">
        {shared || 'Wer die Einladung hat, kann eure Kaffeedaten sehen und ändern. Schick sie nur direkt.'}
      </p>
      {asking ? (
        <div role="group" aria-label="Trennen" className="rounded-xl border border-line p-4">
          <p className="mb-4 text-center">Abgleich beenden? Alle Daten bleiben auf diesem Handy.</p>
          <div className="flex gap-2">
            <button type="button" className={buttonStyles.secondary} onClick={() => setAsking(false)}>
              Abbrechen
            </button>
            <button type="button" className={buttonStyles.danger} onClick={() => void disconnect()}>
              Beenden
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={buttonStyles.danger} onClick={() => setAsking(true)}>
          Abgleich beenden
        </button>
      )}
    </div>
  )
}
