import { db } from './db'
import { SETTINGS_ID } from './defaults'
import type { BaseRecord, Photo } from './types'

const FORMAT = 'bruehbuch-backup'
const VERSION = 1

const TABLES = ['beans', 'photos', 'grinders', 'brews', 'pins', 'recipes', 'settings'] as const
type TableName = (typeof TABLES)[number]
type Tables = Record<TableName, BaseRecord[]>

/** Fotos stehen in der Datei als Text (Base64), damit alles in eine einzige Datei passt. */
type StoredPhoto = Omit<Photo, 'blob'> & { type: string; base64: string }

export interface Backup {
  exportedAt: number
  tables: Tables
}

export interface ImportResult {
  added: number
  updated: number
}

/** Fehler mit einer Meldung, die man so anzeigen kann. */
export class BackupError extends Error {}

export async function createBackup(now = Date.now()): Promise<string> {
  // Erst alles in einem Rutsch lesen, damit die Datei einen einheitlichen Stand hat.
  const tables = await db.transaction('r', db.tables, async () => {
    const entries = await Promise.all(TABLES.map(async (name) => [name, await db.table(name).toArray()] as const))
    return Object.fromEntries(entries) as Tables
  })
  const photos = await Promise.all((tables.photos as Photo[]).map(encodePhoto))
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now, tables: { ...tables, photos } })
}

/** Prüft die Datei vollständig, bevor irgendetwas gespeichert wird. */
export function parseBackup(text: string): Backup {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    throw new BackupError('Diese Datei ist kein Brühbuch-Backup oder sie ist beschädigt.')
  }
  if (!isObject(file) || file.format !== FORMAT || typeof file.version !== 'number' || !isObject(file.tables)) {
    throw new BackupError('Diese Datei ist kein Brühbuch-Backup.')
  }
  if (file.version > VERSION) {
    throw new BackupError('Das Backup stammt aus einer neueren Version. Aktualisiere zuerst die App.')
  }
  const source = file.tables
  const tables = Object.fromEntries(
    TABLES.map((name) => {
      const rows = source[name]
      if (!Array.isArray(rows) || !rows.every((row) => isValid(name, row))) {
        throw new BackupError('Das Backup ist unvollständig oder beschädigt. Es wurde nichts geändert.')
      }
      return [name, name === 'photos' ? rows.map(decodePhoto) : rows]
    }),
  ) as Tables
  return { exportedAt: typeof file.exportedAt === 'number' ? file.exportedAt : 0, tables }
}

/**
 * Führt ein Backup mit den Daten auf diesem Gerät zusammen.
 * Gibt es einen Eintrag auf beiden Seiten, gewinnt der zuletzt geänderte.
 */
export async function mergeBackup({ tables }: Backup): Promise<ImportResult> {
  const result: ImportResult = { added: 0, updated: 0 }
  await db.transaction('rw', db.tables, async () => {
    for (const name of TABLES) {
      const incoming = tables[name]
      const existing = await db.table<BaseRecord>(name).bulkGet(incoming.map((row) => row.id))
      const winners = incoming.filter((row, index) => {
        const local = existing[index]
        if (!local) return true
        // Zielwerte sind persönlich: nur übernehmen, wenn hier noch nie etwas eingestellt wurde.
        if (row.id === SETTINGS_ID && name === 'settings') return local.updatedAt === 0 && row.updatedAt > 0
        return row.updatedAt > local.updatedAt
      })
      await db.table(name).bulkPut(winners)

      if (name === 'beans' || name === 'brews' || name === 'recipes') {
        const known = new Set(existing.flatMap((row) => (row ? [row.id] : [])))
        for (const row of winners) {
          if (known.has(row.id)) result.updated += 1
          else if (!row.deletedAt) result.added += 1
        }
      }
    }
  })
  return result
}

/** Ersetzt alles auf diesem Gerät. Klappt etwas nicht, bleibt der alte Stand erhalten. */
export async function replaceWithBackup({ tables }: Backup) {
  await db.transaction('rw', db.tables, async () => {
    for (const name of TABLES) {
      await db.table(name).clear()
      await db.table(name).bulkPut(tables[name])
    }
  })
}

export function countBackup({ tables }: Backup) {
  const alive = (rows: BaseRecord[]) => rows.filter((row) => !row.deletedAt)
  return {
    beans: alive(tables.beans).length,
    brews: alive(tables.brews).length,
    recipes: alive(tables.recipes).filter((row) => !('builtIn' in row && row.builtIn)).length,
    photos: alive(tables.photos).length,
  }
}

async function encodePhoto({ blob, ...rest }: Photo): Promise<StoredPhoto> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  // In Stücken, weil sehr lange Argumentlisten den Browser überfordern.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  }
  return { ...rest, type: blob.type, base64: btoa(binary) }
}

function decodePhoto({ type, base64, ...rest }: StoredPhoto): Photo {
  let binary: string
  try {
    binary = atob(base64)
  } catch {
    throw new BackupError('Ein Foto im Backup ist beschädigt. Es wurde nichts geändert.')
  }
  return { ...rest, blob: new Blob([Uint8Array.from(binary, (char) => char.charCodeAt(0))], { type }) }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isText = (value: unknown) => typeof value === 'string'
const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
const isMethod = (value: unknown) => value === 'espresso' || value === 'pourover'

/** Felder, ohne die die App nicht arbeiten könnte. */
const REQUIRED: Record<TableName, Record<string, (value: unknown) => boolean>> = {
  beans: { name: isText },
  photos: { type: isText, base64: isText },
  grinders: { name: isText, min: isNumber, max: isNumber, finerIs: isText, byMethod: isObject },
  brews: {
    beanId: isText, method: isMethod, brewedAt: isNumber, grind: isNumber,
    doseGrams: isNumber, outGrams: isNumber, pours: Array.isArray,
  },
  pins: { beanId: isText, method: isMethod, brewId: isText },
  recipes: { name: isText, method: isMethod, ingredients: Array.isArray, steps: Array.isArray },
  settings: { defaultGrinderId: isText, targets: isObject, machine: isObject, kettleTemperatures: Array.isArray },
}

function isValid(name: TableName, row: unknown): boolean {
  return (
    isObject(row) &&
    isText(row.id) &&
    isNumber(row.createdAt) &&
    isNumber(row.updatedAt) &&
    (row.deletedAt === null || isNumber(row.deletedAt)) &&
    Object.entries(REQUIRED[name]).every(([field, check]) => check(row[field]))
  )
}
