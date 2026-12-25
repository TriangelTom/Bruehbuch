import type { Bean, Brew, Grinder, Recipe, RecipeStep } from '../db/types'
import { formatTemperature } from './brew'
import { formatNumber, formatSeconds } from './number'

export type RecipeInput = Pick<
  Recipe,
  'name' | 'method' | 'description' | 'ingredients' | 'steps' | 'sourceBrewId'
>

/** Groß- und Kleinschreibung sowie Akzente spielen bei der Suche keine Rolle. */
export function normalize(text: string): string {
  return text.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

/** Alle eingegebenen Wörter müssen in Name, Beschreibung oder Zutaten vorkommen. */
export function matchesSearch(recipe: Pick<Recipe, 'name' | 'description' | 'ingredients'>, search: string): boolean {
  const text = normalize([recipe.name, recipe.description, ...recipe.ingredients].join(' '))
  return normalize(search).split(/\s+/).every((word) => text.includes(word))
}

export interface TimerPosition {
  index: number
  /** Sekunden im aktuellen Schritt. */
  elapsed: number
  /** Der letzte Timer der Kette ist abgelaufen. */
  done: boolean
}

/**
 * Wo steht der Timer? Haben Schritte direkt hintereinander einen Timer, läuft er ohne Tippen weiter.
 * So hat man beim Aufgießen die Hände frei.
 */
export function timerPosition(steps: RecipeStep[], startIndex: number, elapsed: number): TimerPosition {
  let index = startIndex
  let rest = elapsed
  while (rest >= (steps[index].timerSeconds ?? 0) && steps[index + 1]?.timerSeconds) {
    rest -= steps[index].timerSeconds ?? 0
    index += 1
  }
  return { index, elapsed: rest, done: rest >= (steps[index].timerSeconds ?? 0) }
}

/** Macht aus einem guten Bezug ein Rezept, das man vor dem Speichern noch anpassen kann. */
export function recipeFromBrew(brew: Brew, bean: Bean, grinder: Grinder | undefined): RecipeInput {
  const temperature = formatTemperature(brew)
  const grind = `Mahlgrad ${formatNumber(brew.grind)}${grinder ? ` (${grinder.name})` : ''}`
  const coffee = `${formatNumber(brew.doseGrams)} g ${bean.name}${bean.roaster ? ` (${bean.roaster})` : ''}`
  const shared = { method: brew.method, description: brew.notes, sourceBrewId: brew.id }

  if (brew.method === 'espresso') {
    return {
      ...shared,
      name: `${bean.name} Espresso`,
      ingredients: [coffee],
      steps: [
        ...(temperature ? [{ text: `Maschine auf Temperatur ${temperature} aufheizen.`, timerSeconds: null }] : []),
        { text: `${formatNumber(brew.doseGrams)} g mit ${grind} mahlen, verteilen und tampen.`, timerSeconds: null },
        { text: `Bezug starten und bei ${formatNumber(brew.outGrams)} g stoppen.`, timerSeconds: brew.seconds },
      ],
    }
  }
  return {
    ...shared,
    name: `${bean.name} Pour Over`,
    ingredients: [
      coffee,
      `${formatNumber(brew.outGrams)} g Wasser${temperature ? ` (${temperature})` : ''}`,
      '1 Papierfilter',
    ],
    steps: [
      { text: 'Filter einlegen, heiß spülen und das Wasser wegschütten.', timerSeconds: null },
      { text: `Kaffee mit ${grind} mahlen, einfüllen und die Waage auf null stellen.`, timerSeconds: null },
      ...pourSteps(brew),
    ],
  }
}

function pourSteps({ bloom, pours, outGrams, seconds }: Brew): RecipeStep[] {
  const parts: { at: number; text: string }[] = []
  if (bloom) parts.push({ at: 0, text: `Blooming: ${formatNumber(bloom.waterGrams)} g Wasser aufgießen und warten.` })
  if (pours.length > 0) {
    for (const pour of pours) {
      parts.push({ at: pour.atSeconds, text: `Bis ${formatNumber(pour.totalWaterGrams)} g aufgießen.` })
    }
  } else {
    parts.push({ at: bloom?.seconds ?? 0, text: `Langsam bis ${formatNumber(outGrams)} g aufgießen.` })
  }
  // Jeder Schritt dauert bis zum nächsten, der letzte bis zum Ende.
  return parts.map((part, index) => {
    const isLast = index === parts.length - 1
    const end = isLast ? seconds : parts[index + 1].at
    const duration = end === null ? 0 : end - part.at
    const total = isLast && seconds ? ` Durchlaufen lassen, insgesamt ${formatSeconds(seconds)} min.` : ''
    return { text: part.text + total, timerSeconds: duration > 0 ? duration : null }
  })
}
