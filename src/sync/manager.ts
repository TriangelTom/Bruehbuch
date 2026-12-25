import { liveQuery } from 'dexie'
import { useSyncExternalStore } from 'react'
import { db } from '../db/db'
import type { Access } from './access'
import { findDirty, newSyncState, syncNow, type SyncResponse, type Transport } from './engine'

/** Fehler mit einer Meldung, die man so anzeigen kann. */
export class SyncError extends Error {}

interface Status {
  running: boolean
  error: string
}

let status: Status = { running: false, error: '' }
const listeners = new Set<() => void>()

function setStatus(next: Status) {
  status = next
  listeners.forEach((notify) => notify())
}

export function useSyncStatus(): Status {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => status,
  )
}

function transport({ url, key }: Access): Transport {
  return async (request) => {
    let response: Response
    try {
      response = await fetch(`${url}/api/bruehbuch/sync`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(60_000),
      })
    } catch {
      throw new SyncError('Home Assistant ist gerade nicht erreichbar, oder die Brühbuch-Integration fehlt dort noch.')
    }
    if (response.status === 401) throw new SyncError('Der Schlüssel stimmt nicht.')
    if (response.status === 503) throw new SyncError('Brühbuch ist in Home Assistant nicht eingerichtet.')
    if (!response.ok) throw new SyncError(`Home Assistant hat den Abgleich abgelehnt (Fehler ${response.status}).`)
    try {
      const body: SyncResponse = await response.json()
      if (typeof body.rev === 'number' && Array.isArray(body.changes)) return body
    } catch {
      // Fällt unten in dieselbe Meldung.
    }
    throw new SyncError('Unter dieser Adresse antwortet kein Brühbuch.')
  }
}

let current: Promise<void> | null = null
let again = false

/** Läuft schon ein Abgleich, folgt danach genau ein weiterer. */
export function requestSync(): Promise<void> {
  if (current) {
    again = true
    return current
  }
  current = run().finally(() => {
    current = null
    if (again) {
      again = false
      void requestSync()
    }
  })
  return current
}

async function run() {
  const state = await db.sync.get('state')
  if (!state) return
  setStatus({ running: true, error: '' })
  try {
    await syncNow(db, transport(state))
    setStatus({ running: false, error: '' })
  } catch (reason) {
    setStatus({
      running: false,
      error: reason instanceof SyncError ? reason.message : 'Der Abgleich hat nicht geklappt. Er wird wiederholt.',
    })
  }
}

/** Prüft Adresse und Schlüssel, verbindet erst danach und gleicht sofort ab. */
export async function connect(access: Access) {
  // Mit einer unmöglich hohen Nummer antwortet der Speicher nur kurz und schickt noch keine Daten.
  await transport(access)({ instance: null, since: Number.MAX_SAFE_INTEGER, changes: [] })
  await db.sync.put(newSyncState(access.url, access.key))
  void requestSync()
}

/** Die Daten bleiben auf dem Handy und in Home Assistant, sie laufen ab jetzt nur getrennt weiter. */
export async function disconnect() {
  await db.sync.delete('state')
  setStatus({ running: false, error: '' })
}

/** Gleicht beim Öffnen, nach jeder Änderung und jede Minute ab, solange die App zu sehen ist. */
export function startAutoSync() {
  const whenVisible = () => {
    if (document.visibilityState === 'visible') void requestSync()
  }
  whenVisible()
  document.addEventListener('visibilitychange', whenVisible)
  window.addEventListener('online', whenVisible)
  setInterval(whenVisible, 60_000)

  let timer: ReturnType<typeof setTimeout> | undefined
  liveQuery(async () => {
    const state = await db.sync.get('state')
    return state ? (await findDirty(db, state.synced)).length : 0
  }).subscribe((count) => {
    clearTimeout(timer)
    if (count > 0) timer = setTimeout(() => void requestSync(), 1500)
  })
}
