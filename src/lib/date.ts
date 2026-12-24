const DAY = 86_400_000

function dayNumber(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / DAY
}

/** Heutiges Datum am Gerät als JJJJ-MM-TT. */
export function todayIso(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** Kalendertage seit einem Datum. Zählt Tage, nicht Stunden, und ist dadurch unabhängig von der Sommerzeit. */
export function daysSince(isoDate: string, now = new Date()): number {
  const [year, month, day] = isoDate.split('-').map(Number)
  return dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate()) - dayNumber(year, month, day)
}

export function roastAge(isoDate: string, now = new Date()): string {
  const days = daysSince(isoDate, now)
  if (days < 0) return 'Röstdatum liegt in der Zukunft'
  if (days === 0) return 'Heute geröstet'
  if (days === 1) return 'Gestern geröstet'
  return `Vor ${days} Tagen geröstet`
}

export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')
  return `${Number(day)}.${Number(month)}.${year}`
}

/** Zeitpunkt für Listen: „Heute, 14:32", „Gestern, 8:05" oder „3.12.2026, 8:05". */
export function formatMoment(timestamp: number, now = new Date()): string {
  const date = new Date(timestamp)
  const iso = todayIso(date)
  const days = daysSince(iso, now)
  const time = `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
  const day = days === 0 ? 'Heute' : days === 1 ? 'Gestern' : formatDate(iso)
  return `${day}, ${time}`
}
