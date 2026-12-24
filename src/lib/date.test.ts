import { describe, expect, it } from 'vitest'
import { daysSince, formatDate, formatMoment, roastAge, todayIso } from './date'

describe('Röstalter', () => {
  const now = new Date(2026, 11, 24, 0, 5)

  it('zählt Kalendertage', () => {
    expect(daysSince('2026-12-23', now)).toBe(1)
    expect(daysSince('2026-12-10', new Date(2026, 11, 24, 23, 59))).toBe(14)
    expect(daysSince('2025-12-24', now)).toBe(365)
  })
  it('stimmt über die Zeitumstellung hinweg', () => {
    expect(daysSince('2026-03-28', new Date(2026, 2, 30, 0, 30))).toBe(2)
    expect(daysSince('2026-10-24', new Date(2026, 9, 26, 23, 30))).toBe(2)
  })
  it('formuliert das Alter', () => {
    expect(roastAge('2026-12-24', now)).toBe('Heute geröstet')
    expect(roastAge('2026-12-23', now)).toBe('Gestern geröstet')
    expect(roastAge('2026-12-10', now)).toBe('Vor 14 Tagen geröstet')
    expect(roastAge('2026-12-25', now)).toBe('Röstdatum liegt in der Zukunft')
  })
  it('formatiert Datumswerte', () => {
    expect(todayIso(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
    expect(formatDate('2026-01-05')).toBe('5.1.2026')
  })
  it('zeigt Zeitpunkte kurz an', () => {
    expect(formatMoment(new Date(2026, 11, 24, 0, 2).getTime(), now)).toBe('Heute, 0:02')
    expect(formatMoment(new Date(2026, 11, 23, 23, 58).getTime(), now)).toBe('Gestern, 23:58')
    expect(formatMoment(new Date(2026, 11, 3, 8, 5).getTime(), now)).toBe('3.12.2026, 8:05')
  })
})
