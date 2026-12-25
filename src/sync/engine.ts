import type { BrewDatabase } from '../db/db'
import { decodePhoto, encodePhoto, isValid, type StoredPhoto, TABLES, type TableName } from '../db/records'
import type { BaseRecord, Photo, SyncState } from '../db/types'

/** Zielwerte sind persönlich und bleiben auf dem Gerät. */
const SYNC_TABLES = TABLES.filter((name) => name !== 'settings')
const BATCH_BYTES = 3_000_000

export interface SyncRequest {
  instance: string | null
  since: number
  changes: { table: string; row: object }[]
}

export interface SyncResponse {
  instance: string
  reset: boolean
  rev: number
  more: boolean
  changes: { table: string; row: unknown }[]
}

export type Transport = (request: SyncRequest) => Promise<SyncResponse>

interface Dirty {
  table: TableName
  id: string
  updatedAt: number
}

export const newSyncState = (url: string, key: string): SyncState => ({
  id: 'state', url, key, instance: null, rev: 0, synced: {}, lastSuccess: null,
})

/** Alles, was hier anders ist als beim letzten Abgleich. Mitgelieferte, unveränderte Einträge zählen nicht. */
export async function findDirty(db: BrewDatabase, synced: SyncState['synced']): Promise<Dirty[]> {
  const dirty: Dirty[] = []
  for (const table of SYNC_TABLES) {
    await db
      .table(table)
      .where('updatedAt')
      .above(0)
      .eachKey((key, cursor) => {
        const id = String(cursor.primaryKey)
        const updatedAt = Number(key)
        if (synced[`${table}:${id}`] !== updatedAt) dirty.push({ table, id, updatedAt })
      })
  }
  return dirty
}

/**
 * Schickt eigene Änderungen und holt fremde, bis beide Seiten gleich sind.
 * Bei Konflikten gewinnt die zuletzt geänderte Fassung, genau wie beim Zusammenführen von Backups.
 */
export async function syncNow(db: BrewDatabase, send: Transport): Promise<void> {
  let resets = 0
  for (;;) {
    const state = await db.sync.get('state')
    if (!state) return

    const dirty = await findDirty(db, state.synced)
    const { changes, sent } = await loadBatch(db, dirty)
    const response = await send({ instance: state.instance, since: state.rev, changes })

    if (response.reset) {
      // Der Speicher in Home Assistant ist neu oder wiederhergestellt: einmal alles vergleichen.
      if (++resets > 2) throw new Error('Abgleich findet keinen gemeinsamen Stand')
      await updateState(db, state, { instance: response.instance, rev: 0, synced: {} })
      continue
    }

    const finished = !response.more && sent.length === dirty.length
    const applied = await apply(db, state, sent, response, finished)
    if (finished || !applied) return
  }
}

async function loadBatch(db: BrewDatabase, dirty: Dirty[]) {
  const changes: SyncRequest['changes'] = []
  const sent: Dirty[] = []
  let size = 0
  for (const entry of dirty) {
    if (size > BATCH_BYTES || sent.length >= 1000) break
    const row: BaseRecord | undefined = await db.table(entry.table).get(entry.id)
    if (row) {
      const data = entry.table === 'photos' ? await encodePhoto(row as Photo) : row
      size += entry.table === 'photos' ? (data as StoredPhoto).base64.length : 1000
      changes.push({ table: entry.table, row: data })
      // Seit der Suche kann der Eintrag geändert worden sein. Gemerkt wird, was wirklich verschickt wird.
      sent.push({ ...entry, updatedAt: row.updatedAt })
    } else {
      sent.push(entry)
    }
  }
  return { changes, sent }
}

/** Speichert Antwort und Merker gemeinsam: Bricht etwas ab, wird der Schritt einfach wiederholt. */
async function apply(db: BrewDatabase, before: SyncState, sent: Dirty[], response: SyncResponse, finished: boolean) {
  const incoming = response.changes.flatMap(({ table, row }) => {
    const name = SYNC_TABLES.find((candidate) => candidate === table)
    if (!name || !isValid(name, row)) return []
    try {
      return [{ name, row: name === 'photos' ? decodePhoto(row as StoredPhoto) : (row as BaseRecord) }]
    } catch {
      return []
    }
  })

  return db.transaction('rw', db.tables, async () => {
    const state = await db.sync.get('state')
    // Während der Anfrage getrennt oder neu verbunden: Antwort verwerfen.
    if (!state || state.key !== before.key || state.url !== before.url) return false

    const synced = { ...state.synced }
    for (const entry of sent) synced[`${entry.table}:${entry.id}`] = entry.updatedAt
    for (const { name, row } of incoming) {
      const local: BaseRecord | undefined = await db.table(name).get(row.id)
      if (!local || row.updatedAt > local.updatedAt) await db.table(name).put(row)
      // Ist die eigene Fassung neuer, unterscheidet sie sich vom Merker und wird als Nächstes verschickt.
      synced[`${name}:${row.id}`] = row.updatedAt
    }
    await db.sync.put({
      ...state,
      instance: response.instance,
      rev: response.rev,
      synced,
      lastSuccess: finished ? Date.now() : state.lastSuccess,
    })
    return true
  })
}

async function updateState(db: BrewDatabase, before: SyncState, changes: Partial<SyncState>) {
  await db.transaction('rw', db.sync, async () => {
    const state = await db.sync.get('state')
    if (state && state.key === before.key && state.url === before.url) await db.sync.put({ ...state, ...changes })
  })
}
