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
