import { db } from './db'
import { SETTINGS_ID } from './defaults'
import { decodePhoto, encodePhoto, isObject, isValid, TABLES, type Tables } from './records'
import { starterRecipes } from './starterRecipes'
import type { BaseRecord, Photo } from './types'

const FORMAT = 'bruehbuch-backup'
/** Version 2 kennt Sirup-Rezepte. Ältere Apps bitten dann um ein Update, statt einen Fehler zu melden. */
const VERSION = 2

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
      try {
        return [name, name === 'photos' ? rows.map(decodePhoto) : rows]
      } catch {
        throw new BackupError('Ein Foto im Backup ist beschädigt. Es wurde nichts geändert.')
      }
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
    // Ältere Backups kennen neuere Startrezepte noch nicht.
    const known = new Set(tables.recipes.map((row) => row.id))
    await db.recipes.bulkAdd(starterRecipes().filter((recipe) => !known.has(recipe.id)))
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
