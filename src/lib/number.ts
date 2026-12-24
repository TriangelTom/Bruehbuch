/** Liest Eingaben wie „18,5" oder „18.5". Ungültiges ergibt null. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(',', '.')
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(clean)) return null
  return Number(clean)
}

/** Zeigt Zahlen deutsch an, höchstens mit einer Nachkommastelle: 18,5 */
export function formatNumber(value: number): string {
  return value.toLocaleString('de-DE', { maximumFractionDigits: 1, useGrouping: false })
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Addiert ohne Rundungsreste wie 18.200000000000003. */
export function addStep(value: number, step: number): number {
  return Math.round((value + step) * 100) / 100
}

/** Sekunden als m:ss, zum Beispiel 2:30. */
export function formatSeconds(seconds: number): string {
  const total = Math.round(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

/**
 * Liest Zeiten als Minuten:Sekunden oder reine Sekunden: „2:45" und „165" ergeben 165.
 * Die Zahlentastatur am iPhone hat keinen Doppelpunkt, deshalb gilt auch „2,45".
 */
export function parseTime(text: string): number | null {
  const clean = text.trim()
  if (/^\d+$/.test(clean)) return Number(clean)
  const match = /^(\d+)[:.,]([0-5]\d)$/.exec(clean)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}
