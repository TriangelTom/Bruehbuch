import type { Bean, Brew, Grinder, RoastLevel, Taste } from '../db/types'
import { formatBrewTime } from './brew'
import { METHOD_LABELS } from './labels'
import { formatNumber } from './number'

/** Ein Bezug zum Verschicken: ohne Datum und ohne Namen der Person. */
export type SharedBrew = Pick<
  Brew,
  | 'id'
  | 'method'
  | 'grind'
  | 'doseGrams'
  | 'outGrams'
  | 'seconds'
  | 'temperatureC'
  | 'temperatureLevel'
  | 'bloom'
  | 'pours'
  | 'rating'
  | 'taste'
  | 'notes'
> & {
  /** Ein Mahlgrad sagt nur zusammen mit der Mühle etwas aus. */
  grinder: Pick<Grinder, 'name' | 'min' | 'max' | 'finerIs'>
  /** Das Gleiche gilt für Temperaturstufen und die Maschine. */
  machine: string
}

export interface Share {
  bean: Pick<Bean, 'id' | 'name' | 'roaster' | 'origin' | 'roastLevel'>
  brews: SharedBrew[]
}

const VERSION = 1
const MAX_TEXT = 200
const MAX_NOTES = 2_000
const MAX_POURS = 30

/**
 * Packt alles in den Link selbst, es liegt also nirgends auf einem Server.
 * Listen statt benannter Felder halten den Link kurz. Die Reihenfolge darf sich deshalb nicht mehr ändern.
 */
export function encodeShare({ bean, brews }: Share): string {
  // Gleiche Grenzen wie beim Lesen, sonst entstünde ein Link, den niemand öffnen kann.
  const short = (value: string) => value.slice(0, MAX_TEXT)
  const json = JSON.stringify([
    VERSION,
    [bean.id, short(bean.name), short(bean.roaster), short(bean.origin), bean.roastLevel],
    brews.map((brew) => [
      brew.id, brew.method, brew.grind, brew.doseGrams, brew.outGrams, brew.seconds, brew.temperatureC,
      brew.temperatureLevel, brew.bloom && [brew.bloom.waterGrams, brew.bloom.seconds],
      brew.pours.slice(0, MAX_POURS).map((pour) => [pour.atSeconds, pour.totalWaterGrams]), brew.rating, brew.taste,
      brew.notes.slice(0, MAX_NOTES),
      [short(brew.grinder.name), brew.grinder.min, brew.grinder.max, brew.grinder.finerIs], short(brew.machine),
    ]),
  ])
  const binary = Array.from(new TextEncoder().encode(json), (byte) => String.fromCharCode(byte)).join('')
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

/** Findet den Code auch mitten in einer kopierten Nachricht. */
export function findShareCode(text: string): string | null {
  return /geteilt\/([\w-]+)/.exec(text)?.[1] ?? null
}

class Invalid extends Error {}

function check<T>(ok: boolean, value: unknown): T {
  if (!ok) throw new Invalid()
  return value as T
}
const text = (value: unknown, max = MAX_TEXT) => check<string>(typeof value === 'string' && value.length <= max, value)
const name = (value: unknown) => check<string>(text(value).trim().length > 0, value)
const id = (value: unknown) => check<string>(/^[\w-]{1,80}$/.test(text(value)), value)
const number = (value: unknown, min = 0, max = 100_000) =>
  check<number>(typeof value === 'number' && value >= min && value <= max, value)
const list = (value: unknown, max: number) => check<unknown[]>(Array.isArray(value) && value.length <= max, value)
const oneOf = <T extends string>(value: unknown, options: readonly T[]) =>
  check<T>((options as readonly unknown[]).includes(value), value)
const optional = <T>(value: unknown, read: (value: unknown) => T) => (value === null ? null : read(value))

/** Liest einen Code. Er kommt von außen, deshalb wird jedes Feld geprüft. null, wenn etwas nicht stimmt. */
export function decodeShare(code: string): Share | null {
  if (code.length > 50_000) return null
  try {
    const binary = atob(code.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const [version, bean, brews] = list(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), 3)
    if (version !== VERSION) return null
    const [beanId, beanName, roaster, origin, roastLevel] = list(bean, 5)
    return {
      bean: {
        id: id(beanId),
        name: name(beanName),
        roaster: text(roaster),
        origin: text(origin),
        roastLevel: optional(roastLevel, (value) => oneOf<RoastLevel>(value, ['light', 'medium', 'dark'])),
      },
      brews: list(brews, 10).map(readBrew),
    }
  } catch {
    return null
  }
}

function readBrew(value: unknown): SharedBrew {
  const [
    brewId, method, grind, dose, out, seconds, temperatureC, temperatureLevel, bloom, pours, rating, taste, notes,
    grinder, machine,
  ] = list(value, 15)
  const [grinderName, min, max, finerIs] = list(grinder, 4)
  return {
    id: id(brewId),
    method: oneOf(method, ['espresso', 'pourover']),
    grind: number(grind),
    doseGrams: number(dose),
    outGrams: number(out),
    seconds: optional(seconds, (value) => number(value)),
    temperatureC: optional(temperatureC, (value) => number(value)),
    temperatureLevel: optional(temperatureLevel, (value) => number(value)),
    bloom: optional(bloom, (pair) => {
      const [waterGrams, bloomSeconds] = list(pair, 2)
      return { waterGrams: number(waterGrams), seconds: number(bloomSeconds) }
    }),
    pours: list(pours, MAX_POURS).map((pair) => {
      const [atSeconds, totalWaterGrams] = list(pair, 2)
      return { atSeconds: number(atSeconds), totalWaterGrams: number(totalWaterGrams) }
    }),
    rating: optional(rating, (stars) => check<number>(Number.isInteger(number(stars, 1, 5)), stars)),
    taste: optional(taste, (word) => oneOf<Taste>(word, ['sour', 'balanced', 'bitter', 'watery'])),
    notes: text(notes, MAX_NOTES),
    grinder: { name: text(grinderName), min: number(min), max: number(max), finerIs: oneOf(finerIs, ['lower', 'higher']) },
    machine: text(machine),
  }
}

/** Die Nachricht nennt die Werte auch im Klartext, damit sie ohne die App etwas nützt. */
export function shareMessage(share: Share, appUrl: string): string {
  const { bean, brews } = share
  const lines = brews.map((brew) => {
    const facts = [
      `Mahlgrad ${formatNumber(brew.grind)} (${brew.grinder.name})`,
      `${formatNumber(brew.doseGrams)} g Kaffee`,
      `${formatNumber(brew.outGrams)} g ${brew.method === 'espresso' ? 'in der Tasse' : 'Wasser'}`,
      ...(brew.seconds === null ? [] : [formatBrewTime(brew.method, brew.seconds)]),
    ]
    return `${METHOD_LABELS[brew.method]}: ${facts.join(', ')}`
  })
  const title = [bean.name, bean.roaster].filter(Boolean).join(', ')
  return [title, ...lines, '', `In Brühbuch öffnen: ${appUrl}#/geteilt/${encodeShare(share)}`].join('\n')
}
