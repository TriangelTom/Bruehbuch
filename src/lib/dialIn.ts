import type { Brew, Grinder, MethodTarget } from '../db/types'
import { brewRatio, formatBrewTime } from './brew'
import { addStep, formatNumber, formatSeconds } from './number'

type ChangeField = 'grind' | 'outGrams' | 'temperatureC'

/** Genau eine Änderung, alles andere bleibt gleich. */
export interface Change {
  field: ChangeField
  /** Name des Felds, wie er auch im Formular steht. */
  label: string
  from: number
  to: number
}

export interface Advice {
  kind: 'change' | 'technique' | 'keep' | 'missing-time'
  title: string
  reason: string
  change: Change | null
}

export interface AdviceContext {
  target: MethodTarget
  grinder: Grinder
  kettleTemperatures: number[]
}

type AdviceBrew = Pick<Brew, 'method' | 'grind' | 'doseGrams' | 'outGrams' | 'seconds' | 'temperatureC' | 'taste'>
type Speed = 'fast' | 'ok' | 'slow'

// Außerhalb dieser Verhältnisse hilft es kaum noch, die Menge zu ändern. Dann ist der Mahlgrad dran.
const RATIO_LIMITS = {
  espresso: { min: 1.5, max: 3 },
  pourover: { min: 13, max: 18 },
}

export function getSpeed(seconds: number, target: MethodTarget): Speed {
  if (seconds < target.minSeconds) return 'fast'
  return seconds > target.maxSeconds ? 'slow' : 'ok'
}

/**
 * Einstellhilfe: feste Regeln, ein Vorschlag.
 * Sauer heißt, es wurde zu wenig aus dem Kaffee gelöst, bitter heißt zu viel.
 * null, solange kein Geschmack angegeben ist.
 */
export function getAdvice(brew: AdviceBrew, context: AdviceContext): Advice | null {
  const { taste, seconds } = brew
  if (!taste) return null
  if (taste === 'balanced') {
    return {
      kind: 'keep',
      title: 'Nichts ändern',
      reason: 'Der Kaffee war ausgewogen. Wiederhole genau diese Werte.',
      change: null,
    }
  }
  if (seconds === null) {
    return {
      kind: 'missing-time',
      title: 'Zeit fehlt noch',
      reason: 'Ob du feiner oder gröber mahlen solltest, hängt davon ab, wie schnell der Kaffee gelaufen ist.',
      change: null,
    }
  }

  const speed = getSpeed(seconds, context.target)
  const time = describeTime(brew, seconds, speed, context.target)
  const options = brew.method === 'espresso' ? espressoRules(brew, speed, context) : pourOverRules(brew, speed, context)
  // Die erste Regel, die sich umsetzen lässt, gewinnt. Mühle am Anschlag heißt zum Beispiel: nächste Regel.
  const match = options.find((option) => option !== null) ?? technique(brew)
  return { ...match, reason: `${time} ${match.reason}` }
}

type Option = Advice | null

function espressoRules(brew: AdviceBrew, speed: Speed, context: AdviceContext): Option[] {
  const { finer, coarser, more, less } = moves(brew, context)
  if (brew.taste === 'sour') {
    if (speed === 'fast') return [finer(), more()]
    if (speed === 'ok') return [more(), finer()]
    return [technique(brew)]
  }
  if (brew.taste === 'bitter') {
    if (speed === 'slow') return [coarser(), less()]
    if (speed === 'ok') return [less(), coarser()]
    return [technique(brew)]
  }
  return speed === 'fast' ? [finer(), less()] : [less(), speed === 'ok' ? finer() : null]
}

function pourOverRules(brew: AdviceBrew, speed: Speed, context: AdviceContext): Option[] {
  const { finer, coarser, less, hotter, cooler } = moves(brew, context)
  if (brew.taste === 'sour') return speed === 'slow' ? [hotter()] : [finer(), hotter()]
  if (brew.taste === 'bitter') return speed === 'fast' ? [cooler()] : [coarser(), cooler()]
  return speed === 'fast' ? [finer(), less()] : [less(), speed === 'ok' ? finer() : null]
}

/** Alle möglichen Änderungen. Jede liefert null, wenn sie nicht mehr geht. */
function moves(brew: AdviceBrew, { grinder, kettleTemperatures }: AdviceContext) {
  const isEspresso = brew.method === 'espresso'
  const drink = isEspresso ? 'Gramm raus' : 'Wasser'

  function grind(direction: 'finer' | 'coarser', reason: string): Option {
    // Hier zählt die Skalenrichtung der Mühle: Bei „kleiner ist feiner" geht feiner nach unten.
    const sign = (direction === 'finer') === (grinder.finerIs === 'lower') ? -1 : 1
    const to = addStep(brew.grind, sign * grinder.byMethod[brew.method].step)
    if (to < grinder.min || to > grinder.max) return null
    return change('grind', 'Mahlgrad', brew.grind, to, direction === 'finer' ? 'Feiner mahlen' : 'Gröber mahlen', reason)
  }

  function out(sign: 1 | -1, reason: string): Option {
    const step = isEspresso ? Math.max(1, Math.round(brew.doseGrams * 0.15)) : 20
    const to = addStep(brew.outGrams, sign * step)
    const ratio = brewRatio(brew.doseGrams, to)
    const limits = RATIO_LIMITS[brew.method]
    if (ratio === null || (sign < 0 ? ratio < limits.min : ratio > limits.max)) return null
    return change('outGrams', drink, brew.outGrams, to, sign > 0 ? `Mehr ${drink}` : `Weniger ${drink}`, reason)
  }

  function temperature(sign: 1 | -1, reason: string): Option {
    const from = brew.temperatureC
    if (from === null) return null
    const candidates = kettleTemperatures.filter((value) => (value - from) * sign > 0)
    if (candidates.length === 0) return null
    const to = sign > 0 ? Math.min(...candidates) : Math.max(...candidates)
    return change('temperatureC', 'Temperatur', from, to, sign > 0 ? 'Heißeres Wasser' : 'Kühleres Wasser', reason)
  }

  return {
    finer: () =>
      grind(
        'finer',
        brew.taste === 'watery'
          ? 'Feiner gemahlen läuft das Wasser langsamer durch, und der Kaffee wird kräftiger.'
          : 'Es wurde zu wenig aus dem Kaffee gelöst. Feiner gemahlen löst sich mehr, das nimmt die Säure.',
      ),
    coarser: () =>
      grind('coarser', 'Es wurde zu viel aus dem Kaffee gelöst. Gröber gemahlen löst sich weniger, das nimmt die Bitterkeit.'),
    more: () => out(1, 'Lass etwas mehr durchlaufen: Es löst sich mehr Süße, die die Säure ausgleicht.'),
    less: () =>
      out(
        -1,
        brew.taste === 'watery'
          ? 'Weniger Wasser auf dieselbe Menge Kaffee macht ihn kräftiger.'
          : 'Stoppe etwas früher: Die bitteren Stoffe kommen vor allem am Ende.',
      ),
    hotter: () => temperature(1, 'Heißeres Wasser löst mehr aus dem Kaffee, das nimmt die Säure.'),
    cooler: () => temperature(-1, 'Kühleres Wasser löst weniger aus dem Kaffee, das nimmt die Bitterkeit.'),
  }
}

function change(field: ChangeField, label: string, from: number, to: number, title: string, reason: string): Advice {
  return { kind: 'change', title, reason, change: { field, label, from, to } }
}

function technique(brew: AdviceBrew): Advice {
  return brew.method === 'espresso'
    ? {
        kind: 'technique',
        title: 'Verteilen und Tampen prüfen',
        reason:
          'Bei diesem Geschmack ist das ungewöhnlich. Oft sucht sich das Wasser dann einen Weg durch Risse im Kaffee. Am bodenlosen Siebträger erkennst du das an Spritzern. Verteile den Kaffee gleichmäßig, tampe gerade und lass alle Werte gleich.',
        change: null,
      }
    : {
        kind: 'technique',
        title: 'Gleichmäßiger aufgießen',
        reason:
          'Bei diesem Geschmack ist das ungewöhnlich. Oft wird dann nicht der ganze Kaffee gleich nass. Gieß langsam in Kreisen und lass alle Werte gleich.',
        change: null,
      }
}

function describeTime(brew: AdviceBrew, seconds: number, speed: Speed, target: MethodTarget): string {
  const range =
    brew.method === 'espresso'
      ? `${target.minSeconds}–${target.maxSeconds} s`
      : `${formatSeconds(target.minSeconds)}–${formatSeconds(target.maxSeconds)} min`
  const time = formatBrewTime(brew.method, seconds)
  if (speed === 'fast') return `${time} ist schneller als dein Ziel (${range}).`
  if (speed === 'slow') return `${time} ist langsamer als dein Ziel (${range}).`
  return `${time} liegt im Ziel (${range}).`
}

const FIELD_UNITS: Record<ChangeField, string> = { grind: '', outGrams: ' g', temperatureC: ' °C' }

/** Zum Beispiel „Mahlgrad 15 → 14". */
export function formatChange({ field, label, from, to }: Change): string {
  return `${label} ${formatNumber(from)} → ${formatNumber(to)}${FIELD_UNITS[field]}`
}
