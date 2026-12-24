import { describe, expect, it } from 'vitest'
import { defaultGrinder, defaultSettings } from '../db/defaults'
import type { Brew } from '../db/types'
import { brewRatio, formatBrewTime, formatRatio, formatTemperature, prefill } from './brew'
import { parseTime } from './number'

describe('Brew Ratio', () => {
  it('rechnet Espresso und Pour Over', () => {
    expect(brewRatio(18, 36)).toBe(2)
    expect(formatRatio(18, 36)).toBe('1:2')
    expect(formatRatio(18, 40)).toBe('1:2,2')
    expect(formatRatio(18, 300)).toBe('1:16,7')
  })
  it('teilt nie durch null', () => {
    expect(brewRatio(0, 36)).toBeNull()
    expect(formatRatio(18, 0)).toBe('–')
  })
})

describe('Zeiten und Temperatur', () => {
  it('liest Zeiten, auch mit Komma von der iPhone-Tastatur', () => {
    expect(parseTime('2:45')).toBe(165)
    expect(parseTime('2,45')).toBe(165)
    expect(parseTime('165')).toBe(165)
    for (const text of ['', '2:75', '2,5', 'abc', '-3']) expect(parseTime(text)).toBeNull()
  })
  it('zeigt je Methode die passende Einheit', () => {
    expect(formatBrewTime('espresso', 28)).toBe('28 s')
    expect(formatBrewTime('pourover', 165)).toBe('2:45 min')
    expect(formatTemperature({ temperatureC: 90, temperatureLevel: null })).toBe('90 °C')
    expect(formatTemperature({ temperatureC: null, temperatureLevel: 2 })).toBe('Stufe 2')
  })
})

describe('Vorausfüllen', () => {
  it('nimmt Startwerte, wenn es noch keinen Bezug gibt', () => {
    const espresso = prefill('b', 'espresso', undefined, defaultSettings(), defaultGrinder())
    expect(espresso).toMatchObject({ grind: 15, doseGrams: 18, outGrams: 36, seconds: null, temperatureC: null })
    const pourover = prefill('b', 'pourover', undefined, defaultSettings(), defaultGrinder())
    expect(pourover).toMatchObject({ grind: 25, outGrams: 300, temperatureC: 90 })
  })
  it('übernimmt den letzten Bezug, aber nie Bewertung, Geschmack und Notiz', () => {
    const last = {
      grind: 13, doseGrams: 18, outGrams: 38, seconds: 27, temperatureC: null, temperatureLevel: 2,
      bloom: null, pours: [], rating: 5, taste: 'balanced', notes: 'super',
    } as unknown as Brew
    expect(prefill('b', 'espresso', last, defaultSettings(), defaultGrinder())).toMatchObject({
      grind: 13, outGrams: 38, seconds: 27, temperatureLevel: 2, rating: null, taste: null, notes: '',
    })
  })
})
