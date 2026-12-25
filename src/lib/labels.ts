import type { Method, RecipeKind, RoastLevel, Taste } from '../db/types'

export const ROAST_LABELS: Record<RoastLevel, string> = {
  light: 'Hell',
  medium: 'Mittel',
  dark: 'Dunkel',
}

export const METHOD_LABELS: Record<Method, string> = {
  espresso: 'Espresso',
  pourover: 'Pour Over',
}

export const METHOD_OPTIONS = [
  { value: 'espresso' as const, label: METHOD_LABELS.espresso },
  { value: 'pourover' as const, label: METHOD_LABELS.pourover },
]

export const RECIPE_KIND_LABELS: Record<RecipeKind, string> = { ...METHOD_LABELS, syrup: 'Sirup' }

export const RECIPE_KIND_OPTIONS = [...METHOD_OPTIONS, { value: 'syrup' as const, label: RECIPE_KIND_LABELS.syrup }]

export const TASTE_LABELS: Record<Taste, string> = {
  sour: 'Sauer',
  balanced: 'Ausgewogen',
  bitter: 'Bitter',
  watery: 'Wässrig',
}
