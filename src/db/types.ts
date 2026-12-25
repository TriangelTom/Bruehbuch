/** Felder, die jeder Eintrag hat. Damit lassen sich Daten zweier Geräte sauber zusammenführen. */
export interface BaseRecord {
  /** Weltweit eindeutige ID. */
  id: string
  createdAt: number
  updatedAt: number
  /** Gelöschte Einträge werden nur markiert, damit sie beim Zusammenführen nicht wieder auftauchen. */
  deletedAt: number | null
}

export type Method = 'espresso' | 'pourover'
/** Sirups sind Rezepte, aber keine Methode für einen Bezug. */
export type RecipeKind = Method | 'syrup'
export type Taste = 'sour' | 'balanced' | 'bitter' | 'watery'
export type RoastLevel = 'light' | 'medium' | 'dark'

export interface Bean extends BaseRecord {
  name: string
  roaster: string
  origin: string
  roastLevel: RoastLevel | null
  /** Datum als JJJJ-MM-TT, ohne Uhrzeit. */
  roastDate: string | null
  packageGrams: number | null
  photoId: string | null
  notes: string
  archivedAt: number | null
}

/** Fotos liegen getrennt, damit Listen schnell bleiben. */
export interface Photo extends BaseRecord {
  blob: Blob
}

export interface Grinder extends BaseRecord {
  name: string
  min: number
  max: number
  finerIs: 'lower' | 'higher'
  /** Startwert und Schrittweite je Methode. */
  byMethod: Record<Method, { start: number; step: number }>
}

export interface Pour {
  /** Sekunden seit Beginn. */
  atSeconds: number
  /** Wassermenge auf der Waage nach diesem Aufguss. */
  totalWaterGrams: number
}

export interface Brew extends BaseRecord {
  beanId: string
  grinderId: string
  method: Method
  brewedAt: number
  grind: number
  /** Kaffee rein, in Gramm. */
  doseGrams: number
  /** Espresso: Gramm in der Tasse. Pour Over: Gramm Wasser. */
  outGrams: number
  seconds: number | null
  temperatureC: number | null
  /** Für Maschinen mit Stufen statt Gradzahlen. */
  temperatureLevel: number | null
  bloom: { waterGrams: number; seconds: number } | null
  pours: Pour[]
  rating: number | null
  taste: Taste | null
  notes: string
  /** Wer den Bezug gemacht hat. Fehlt bei Bezügen aus Version 1. */
  person?: string | null
  /** Von jemand anderem geteilt: dient als Vorlage, zählt aber nicht als eigener Bezug. */
  shared?: boolean
}

/** Bestes Setup. Die ID ist `bohne:methode`, dadurch gibt es immer nur eines. */
export interface Pin extends BaseRecord {
  beanId: string
  method: Method
  brewId: string
}

export interface RecipeStep {
  text: string
  /** Wenn gesetzt, bekommt der Schritt einen Timer. */
  timerSeconds: number | null
}

export interface Recipe extends BaseRecord {
  name: string
  method: RecipeKind
  description: string
  ingredients: string[]
  steps: RecipeStep[]
  favorite: boolean
  /** Mitgeliefertes Startrezept. */
  builtIn: boolean
  sourceBrewId: string | null
}

export interface MethodTarget {
  doseGrams: number
  outGrams: number
  minSeconds: number
  maxSeconds: number
}

export interface Settings extends BaseRecord {
  defaultGrinderId: string
  targets: Record<Method, MethodTarget>
  machine: { name: string; temperatureLevels: number }
  kettleTemperatures: number[]
}

/** Stand des Abgleichs mit Home Assistant. Bleibt auf diesem Gerät und kommt nicht ins Backup. */
export interface SyncState {
  id: 'state'
  url: string
  key: string
  /** Kennung des Speichers in Home Assistant. */
  instance: string | null
  /** Bis zu dieser laufenden Nummer kennt das Gerät alles. */
  rev: number
  /** Zuletzt abgeglichene Fassung je Eintrag: „tabelle:id" → updatedAt. */
  synced: Record<string, number>
  lastSuccess: number | null
}
