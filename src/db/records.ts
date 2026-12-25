import type { BaseRecord, Photo } from './types'

export const TABLES = ['beans', 'photos', 'grinders', 'brews', 'pins', 'recipes', 'settings'] as const
export type TableName = (typeof TABLES)[number]
export type Tables = Record<TableName, BaseRecord[]>

/** Fotos als Text (Base64), so wie sie im Backup und beim Abgleich stehen. */
export type StoredPhoto = Omit<Photo, 'blob'> & { type: string; base64: string }

export async function encodePhoto({ blob, ...rest }: Photo): Promise<StoredPhoto> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  // In Stücken, weil sehr lange Argumentlisten den Browser überfordern.
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000))
  }
  return { ...rest, type: blob.type, base64: btoa(binary) }
}

/** Wirft einen Fehler, wenn die Bilddaten beschädigt sind. */
export function decodePhoto({ type, base64, ...rest }: StoredPhoto): Photo {
  const binary = atob(base64)
  return { ...rest, blob: new Blob([Uint8Array.from(binary, (char) => char.charCodeAt(0))], { type }) }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isText = (value: unknown) => typeof value === 'string'
const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
const isMethod = (value: unknown) => value === 'espresso' || value === 'pourover'
const isRecipeKind = (value: unknown) => isMethod(value) || value === 'syrup'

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
  recipes: { name: isText, method: isRecipeKind, ingredients: Array.isArray, steps: Array.isArray },
  settings: { defaultGrinderId: isText, targets: isObject, machine: isObject, kettleTemperatures: Array.isArray },
}

/** Prüft einen Eintrag aus einer Datei oder vom Server. */
export function isValid(name: TableName, row: unknown): boolean {
  return (
    isObject(row) &&
    isText(row.id) &&
    isNumber(row.createdAt) &&
    isNumber(row.updatedAt) &&
    (row.deletedAt === null || isNumber(row.deletedAt)) &&
    Object.entries(REQUIRED[name]).every(([field, check]) => check(row[field]))
  )
}
