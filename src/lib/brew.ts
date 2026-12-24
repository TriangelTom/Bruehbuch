import type { Brew, Grinder, Method, Settings } from '../db/types'
import { clamp, formatNumber, formatSeconds } from './number'

/** Alles, was man im Formular eingibt. */
export type BrewInput = Pick<
  Brew,
  | 'beanId'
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
>

/** Verhältnis Kaffee zu Getränk (Espresso) oder zu Wasser (Pour Over). 18 g und 36 g ergeben 2. */
export function brewRatio(doseGrams: number, outGrams: number): number | null {
  return doseGrams > 0 && outGrams > 0 ? outGrams / doseGrams : null
}

export function formatRatio(doseGrams: number, outGrams: number): string {
  const ratio = brewRatio(doseGrams, outGrams)
  return ratio === null ? '–' : `1:${formatNumber(ratio)}`
}

export function formatBrewTime(method: Method, seconds: number | null): string {
  if (seconds === null) return '–'
  return method === 'espresso' ? `${seconds} s` : `${formatSeconds(seconds)} min`
}

export function formatTemperature(brew: Pick<Brew, 'temperatureC' | 'temperatureLevel'>): string | null {
  if (brew.temperatureC !== null) return `${formatNumber(brew.temperatureC)} °C`
  if (brew.temperatureLevel !== null) return `Stufe ${brew.temperatureLevel}`
  return null
}

/**
 * Füllt das Formular vor: mit dem letzten Bezug oder, falls es keinen gibt, mit den Startwerten.
 * Bewertung, Geschmack und Notiz gehören zum einzelnen Bezug und bleiben immer leer.
 */
export function prefill(
  beanId: string,
  method: Method,
  last: Brew | undefined,
  settings: Settings,
  grinder: Grinder,
): BrewInput {
  const fresh = { beanId, method, rating: null, taste: null, notes: '' }
  if (last) {
    return {
      ...fresh,
      grind: last.grind,
      doseGrams: last.doseGrams,
      outGrams: last.outGrams,
      seconds: last.seconds,
      temperatureC: last.temperatureC,
      temperatureLevel: last.temperatureLevel,
      bloom: last.bloom,
      pours: last.pours,
    }
  }
  const target = settings.targets[method]
  return {
    ...fresh,
    grind: clamp(grinder.byMethod[method].start, grinder.min, grinder.max),
    doseGrams: target.doseGrams,
    outGrams: target.outGrams,
    seconds: null,
    temperatureC: method === 'pourover' ? 90 : null,
    temperatureLevel: null,
    bloom: null,
    pours: [],
  }
}
