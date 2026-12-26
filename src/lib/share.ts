import type { Bean, Brew, Grinder, Method } from '../db/types'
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

const VERSION = 2
const MAX_TEXT = 200
const MAX_NOTES = 2_000
/** Lange Notizen machen den Link so lang, dass Messenger ihn abschneiden. */
const MAX_LINK_NOTES = 200
const MAX_POURS = 30
const MAX_BREWS = 10
/** WhatsApp erkennt sehr lange Stücke ohne Schrägstrich nicht mehr als Teil des Links. */
const SEGMENT = 40

// Fehlen Mühle oder Maschine im Link, sind diese gemeint. Die Werte dürfen sich deshalb nie ändern.
const USUAL_GRINDER: SharedBrew['grinder'] = { name: 'Baratza Encore ESP', min: 1, max: 40, finerIs: 'lower' }
const USUAL_MACHINE = 'De’Longhi Dedica EC 685'

const METHODS = { e: 'espresso', p: 'pourover' } as const
const ROASTS = { l: 'light', m: 'medium', d: 'dark' } as const
const TASTES = { s: 'sour', b: 'balanced', t: 'bitter', w: 'watery' } as const

function letterFor(letters: Record<string, string>, value: string | null) {
  return Object.keys(letters).find((letter) => letters[letter] === value) ?? 0
}

/** Der Anfang einer ID genügt, um einen Eintrag wiederzuerkennen. */
export const shortId = (id: string) => id.slice(0, 8)

/**
 * Packt alles in den Link selbst, es liegt also nirgends auf einem Server.
 * Kurz halten: Listen statt benannter Felder, und Seltenes steht nur drin, wenn es gebraucht wird.
 * Die Reihenfolge darf sich deshalb nicht mehr ändern.
 */
export function encodeShare({ bean, brews }: Share): string {
  // Gleiche Grenzen wie beim Lesen, sonst entstünde ein Link, den niemand öffnen kann.
  const short = (value: string) => value.slice(0, MAX_TEXT)
  const json = JSON.stringify([
    VERSION, shortId(bean.id), short(bean.name), short(bean.roaster), short(bean.origin),
    letterFor(ROASTS, bean.roastLevel),
    ...brews.map((brew) => {
      const { grinder, bloom, pours, notes } = brew
      const usualGrinder = (Object.keys(USUAL_GRINDER) as (keyof typeof grinder)[]).every(
        (key) => grinder[key] === USUAL_GRINDER[key],
      )
      const extras = {
        ...(brew.temperatureC !== null && { c: brew.temperatureC }),
        ...(brew.temperatureLevel !== null && { l: brew.temperatureLevel }),
        ...(brew.temperatureLevel !== null && brew.machine !== USUAL_MACHINE && { m: short(brew.machine) }),
        ...(bloom && { b: [bloom.waterGrams, bloom.seconds] }),
        ...(pours.length > 0 && {
          p: pours.slice(0, MAX_POURS).map((pour) => [pour.atSeconds, pour.totalWaterGrams]),
        }),
        ...(notes && { n: notes.length > MAX_LINK_NOTES ? `${notes.slice(0, MAX_LINK_NOTES - 1)}…` : notes }),
        ...(!usualGrinder && { g: [short(grinder.name), grinder.min, grinder.max, Number(grinder.finerIs === 'higher')] }),
      }
      return [
        shortId(brew.id), letterFor(METHODS, brew.method), brew.grind, brew.doseGrams, brew.outGrams,
        brew.seconds ?? -1, brew.rating ?? 0, letterFor(TASTES, brew.taste),
        ...(Object.keys(extras).length > 0 ? [extras] : []),
      ]
    }),
  ])
  const binary = Array.from(new TextEncoder().encode(json), (byte) => String.fromCharCode(byte)).join('')
  const code = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
  return code.match(new RegExp(`.{1,${SEGMENT}}`, 'g'))!.join('/')
}

/** Findet den Code auch mitten in einer kopierten Nachricht. */
export function findShareCode(text: string): string | null {
  return /geteilt\/([\w/-]*\w)/.exec(text)?.[1] ?? null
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
    const binary = atob(code.replaceAll('/', '').replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const data = list(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), 6 + MAX_BREWS)
    if (data[0] === 1) return readVersion1(data)
    if (data[0] !== VERSION) return null
    const [, beanId, beanName, roaster, origin, roast, ...brews] = data
    return {
      bean: {
        id: id(beanId),
        name: name(beanName),
        roaster: text(roaster),
        origin: text(origin),
        roastLevel: letter(roast, ROASTS),
      },
      brews: brews.map(readBrew),
    }
  } catch {
    return null
  }
}

function readBrew(value: unknown): SharedBrew {
  const [brewId, method, grind, dose, out, seconds, rating, taste, extras = {}] = list(value, 9)
  const { c = null, l = null, m = USUAL_MACHINE, b = null, p = [], n = '', g } = check<Record<string, unknown>>(
    typeof extras === 'object' && extras !== null && !Array.isArray(extras),
    extras,
  )
  return {
    id: id(brewId),
    method: check<Method>(letter(method, METHODS) !== null, letter(method, METHODS)),
    grind: number(grind),
    doseGrams: number(dose),
    outGrams: number(out),
    seconds: seconds === -1 ? null : number(seconds),
    temperatureC: optional(c, (value) => number(value)),
    temperatureLevel: optional(l, (value) => number(value)),
    bloom: optional(b, readBloom),
    pours: list(p, MAX_POURS).map(readPour),
    rating: rating === 0 ? null : readRating(rating),
    taste: letter(taste, TASTES),
    notes: text(n, MAX_NOTES),
    grinder: g === undefined ? USUAL_GRINDER : readGrinder(g),
    machine: l === null ? '' : text(m),
  }
}

/** 0 steht für „nicht angegeben", alles andere muss einer der Buchstaben sein. */
function letter<T extends string>(value: unknown, letters: Record<string, T>): T | null {
  if (value === 0) return null
  return letters[check<string>(typeof value === 'string' && Object.hasOwn(letters, value), value)]
}

function readBloom(pair: unknown) {
  const [waterGrams, seconds] = list(pair, 2)
  return { waterGrams: number(waterGrams), seconds: number(seconds) }
}

function readPour(pair: unknown) {
  const [atSeconds, totalWaterGrams] = list(pair, 2)
  return { atSeconds: number(atSeconds), totalWaterGrams: number(totalWaterGrams) }
}

const readRating = (stars: unknown) => check<number>(Number.isInteger(number(stars, 1, 5)), stars)

function readGrinder(value: unknown): SharedBrew['grinder'] {
  const [grinderName, min, max, higher] = list(value, 4)
  return {
    name: text(grinderName),
    min: number(min),
    max: number(max),
    finerIs: check<number>(higher === 0 || higher === 1, higher) ? 'higher' : 'lower',
  }
}

/** Links aus Version 1.3.0 der App, die schon verschickt wurden. */
function readVersion1([, bean, brews]: unknown[]): Share {
  const [beanId, beanName, roaster, origin, roastLevel] = list(bean, 5)
  return {
    bean: {
      id: shortId(id(beanId)),
      name: name(beanName),
      roaster: text(roaster),
      origin: text(origin),
      roastLevel: optional(roastLevel, (value) => oneOf(value, Object.values(ROASTS))),
    },
    brews: list(brews, MAX_BREWS).map((value): SharedBrew => {
      const [
        brewId, method, grind, dose, out, seconds, temperatureC, temperatureLevel, bloom, pours, rating, taste, notes,
        grinder, machine,
      ] = list(value, 15)
      const [grinderName, min, max, finerIs] = list(grinder, 4)
      return {
        id: shortId(id(brewId)),
        method: oneOf(method, Object.values(METHODS)),
        grind: number(grind),
        doseGrams: number(dose),
        outGrams: number(out),
        seconds: optional(seconds, (value) => number(value)),
        temperatureC: optional(temperatureC, (value) => number(value)),
        temperatureLevel: optional(temperatureLevel, (value) => number(value)),
        bloom: optional(bloom, readBloom),
        pours: list(pours, MAX_POURS).map(readPour),
        rating: optional(rating, readRating),
        taste: optional(taste, (value) => oneOf(value, Object.values(TASTES))),
        notes: text(notes, MAX_NOTES),
        grinder: {
          name: text(grinderName), min: number(min), max: number(max), finerIs: oneOf(finerIs, ['lower', 'higher']),
        },
        machine: text(machine),
      }
    }),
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
  return [title, ...lines, '', 'In Brühbuch öffnen:', `${appUrl}#/geteilt/${encodeShare(share)}`].join('\n')
}

/** Der Code aus einer Nachricht, wenn er vollständig ist. */
export function readableCode(message: string): string | null {
  const code = findShareCode(message)
  return code && decodeShare(code) ? code : null
}
