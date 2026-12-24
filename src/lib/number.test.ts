import { describe, expect, it } from 'vitest'
import { addStep, clamp, formatNumber, formatSeconds, parseNumber } from './number'

describe('parseNumber', () => {
  it('versteht Komma und Punkt', () => {
    expect(parseNumber('18,5')).toBe(18.5)
    expect(parseNumber(' 18.5 ')).toBe(18.5)
    expect(parseNumber('18,')).toBe(18)
  })
  it('lehnt Ungültiges ab', () => {
    for (const text of ['', ',', 'abc', '1,2,3', '-4']) expect(parseNumber(text)).toBeNull()
  })
})

describe('Anzeige und Schritte', () => {
  it('formatiert deutsch', () => {
    expect(formatNumber(18.5)).toBe('18,5')
    expect(formatNumber(1000)).toBe('1000')
  })
  it('rechnet ohne Rundungsreste', () => {
    expect(addStep(18.1, 0.1)).toBe(18.2)
    expect(clamp(41, 1, 40)).toBe(40)
  })
  it('zeigt Zeiten als m:ss', () => {
    expect(formatSeconds(28)).toBe('0:28')
    expect(formatSeconds(150)).toBe('2:30')
    expect(formatSeconds(59.7)).toBe('1:00')
  })
})
