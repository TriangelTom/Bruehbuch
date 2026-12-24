import { describe, expect, it } from 'vitest'
import { defaultGrinder, defaultSettings } from '../db/defaults'
import type { Method, Taste } from '../db/types'
import { formatChange, getAdvice, getSpeed } from './dialIn'

const settings = defaultSettings()
const context = (method: Method, finerIs: 'lower' | 'higher' = 'lower') => ({
  target: settings.targets[method],
  grinder: { ...defaultGrinder(), finerIs },
  kettleTemperatures: settings.kettleTemperatures,
})
const espresso = { method: 'espresso' as const, grind: 15, doseGrams: 18, outGrams: 36, temperatureC: null }
const pourover = { method: 'pourover' as const, grind: 25, doseGrams: 18, outGrams: 300, temperatureC: 90 }

const ask = (
  base: typeof espresso | typeof pourover,
  taste: Taste | null,
  seconds: number | null,
  extra: Partial<Record<'grind' | 'outGrams' | 'temperatureC', number>> = {},
  finerIs: 'lower' | 'higher' = 'lower',
) => getAdvice({ ...base, taste, seconds, ...extra }, context(base.method, finerIs))

const FAST = 19
const OK = 27
const SLOW = 38

describe('Espresso', () => {
  it.each([
    ['sour', FAST, 'Mahlgrad 15 → 14'],
    ['sour', OK, 'Gramm raus 36 → 39 g'],
    ['sour', SLOW, null],
    ['bitter', FAST, null],
    ['bitter', OK, 'Gramm raus 36 → 33 g'],
    ['bitter', SLOW, 'Mahlgrad 15 → 16'],
    ['watery', FAST, 'Mahlgrad 15 → 14'],
    ['watery', OK, 'Gramm raus 36 → 33 g'],
    ['watery', SLOW, 'Gramm raus 36 → 33 g'],
  ] as const)('%s bei %i s: %s', (taste, seconds, expected) => {
    const advice = ask(espresso, taste, seconds)!
    expect(advice.change && formatChange(advice.change)).toBe(expected)
    expect(advice.kind).toBe(expected ? 'change' : 'technique')
  })

  it('zählt die Grenzen der Zielzeit noch als passend', () => {
    const target = settings.targets.espresso
    expect([24, 25, 30, 31].map((seconds) => getSpeed(seconds, target))).toEqual(['fast', 'ok', 'ok', 'slow'])
  })
})

describe('Pour Over', () => {
  it.each([
    ['sour', 120, 'Mahlgrad 25 → 24'],
    ['sour', 180, 'Mahlgrad 25 → 24'],
    ['sour', 240, 'Temperatur 90 → 100 °C'],
    ['bitter', 120, 'Temperatur 90 → 80 °C'],
    ['bitter', 180, 'Mahlgrad 25 → 26'],
    ['bitter', 240, 'Mahlgrad 25 → 26'],
    ['watery', 120, 'Mahlgrad 25 → 24'],
    ['watery', 180, 'Wasser 300 → 280 g'],
    ['watery', 240, 'Wasser 300 → 280 g'],
  ] as const)('%s bei %i s: %s', (taste, seconds, expected) => {
    expect(formatChange(ask(pourover, taste, seconds)!.change!)).toBe(expected)
  })

  it('nimmt bei eigener Temperatur die nächste Taste am Wasserkocher', () => {
    expect(ask(pourover, 'sour', 240, { temperatureC: 93 })!.change!.to).toBe(100)
    expect(ask(pourover, 'bitter', 120, { temperatureC: 93 })!.change!.to).toBe(90)
  })
  it('rät zur Technik, wenn das Wasser nicht heißer werden kann', () => {
    expect(ask(pourover, 'sour', 240, { temperatureC: 100 })!.kind).toBe('technique')
  })
})

describe('Skalenrichtung der Mühle', () => {
  it('dreht den Vorschlag um, wenn größere Zahlen feiner sind', () => {
    const finer = ask(espresso, 'sour', FAST, {}, 'higher')!
    expect(finer.title).toBe('Feiner mahlen')
    expect(finer.change).toMatchObject({ from: 15, to: 16 })
    expect(ask(espresso, 'bitter', SLOW, {}, 'higher')!.change).toMatchObject({ from: 15, to: 14 })
  })
  it('schlägt nie Werte außerhalb der Skala vor', () => {
    expect(ask(espresso, 'sour', FAST, { grind: 1 })!.change).toMatchObject({ field: 'outGrams', to: 39 })
    expect(ask(espresso, 'bitter', SLOW, { grind: 40 })!.change).toMatchObject({ field: 'outGrams', to: 33 })
    expect(ask(espresso, 'sour', FAST, { grind: 40 }, 'higher')!.change!.field).toBe('outGrams')
  })
})

describe('Sonderfälle', () => {
  it('wechselt zum Mahlgrad, wenn die Menge ausgereizt ist', () => {
    expect(ask(espresso, 'sour', OK, { outGrams: 54 })!.change).toMatchObject({ field: 'grind', to: 14 })
    expect(ask(espresso, 'bitter', OK, { outGrams: 27 })!.change).toMatchObject({ field: 'grind', to: 16 })
    expect(ask(espresso, 'watery', SLOW, { outGrams: 27 })!.kind).toBe('technique')
  })
  it('lässt ausgewogenen Kaffee in Ruhe, auch ohne Zeit', () => {
    expect(ask(espresso, 'balanced', SLOW)).toMatchObject({ kind: 'keep', change: null })
    expect(ask(espresso, 'balanced', null)!.kind).toBe('keep')
  })
  it('rät nichts ohne Geschmack und fragt nach fehlender Zeit', () => {
    expect(ask(espresso, null, FAST)).toBeNull()
    expect(ask(espresso, 'sour', null)!.kind).toBe('missing-time')
  })
  it('begründet mit der gemessenen Zeit und dem Ziel', () => {
    expect(ask(espresso, 'sour', FAST)!.reason).toContain('19 s ist schneller als dein Ziel (25–30 s).')
    expect(ask(pourover, 'bitter', 240)!.reason).toContain('4:00 min ist langsamer als dein Ziel (2:30–3:30 min).')
  })
})
