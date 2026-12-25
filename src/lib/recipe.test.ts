import { describe, expect, it } from 'vitest'
import { defaultGrinder } from '../db/defaults'
import { starterRecipes } from '../db/starterRecipes'
import type { Bean, Brew } from '../db/types'
import { matchesSearch, recipeFromBrew, timerPosition } from './recipe'

const find = (search: string) => starterRecipes().filter((recipe) => matchesSearch(recipe, search)).map((r) => r.name)

describe('Suche', () => {
  it('findet nach Name und Zutat, egal wie geschrieben', () => {
    expect(find('TONIC')).toEqual(['Espresso Tonic'])
    expect(find('vanilleeis')).toEqual(['Affogato'])
    expect(find('eiswurfel milch')).toEqual(['Iced Latte'])
    expect(find('  ')).toHaveLength(13)
    expect(find('tee')).toEqual([])
  })
})

describe('Rezept-Timer', () => {
  const steps = [null, 40, 35, 45, null, 28].map((timerSeconds) => ({ text: '', timerSeconds }))
  it('läuft durch aufeinanderfolgende Timer von selbst weiter', () => {
    expect(timerPosition(steps, 1, 0)).toEqual({ index: 1, elapsed: 0, done: false })
    expect(timerPosition(steps, 1, 39)).toEqual({ index: 1, elapsed: 39, done: false })
    expect(timerPosition(steps, 1, 40)).toEqual({ index: 2, elapsed: 0, done: false })
    expect(timerPosition(steps, 1, 80)).toEqual({ index: 3, elapsed: 5, done: false })
  })
  it('bleibt nach dem letzten Timer stehen und zählt weiter', () => {
    expect(timerPosition(steps, 1, 125)).toEqual({ index: 3, elapsed: 50, done: true })
    expect(timerPosition(steps, 5, 28)).toEqual({ index: 5, elapsed: 28, done: true })
  })
  it('passt bei den mitgelieferten Rezepten zur Zielzeit', () => {
    for (const recipe of starterRecipes().filter((r) => r.name === 'Pour Over')) {
      expect(recipe.steps.reduce((sum, s) => sum + (s.timerSeconds ?? 0), 0)).toBe(180)
    }
  })
})

describe('Bezug als Rezept', () => {
  const bean = { name: 'Haus', roaster: 'Nord' } as Bean
  const base = {
    id: 'b1', grind: 14, doseGrams: 18, temperatureC: null, temperatureLevel: null, bloom: null, pours: [], notes: 'rund',
  }
  it('übernimmt einen Espresso', () => {
    const recipe = recipeFromBrew({ ...base, method: 'espresso', outGrams: 38, seconds: 27, temperatureLevel: 2 } as unknown as Brew, bean, defaultGrinder())
    expect(recipe).toMatchObject({ name: 'Haus Espresso', sourceBrewId: 'b1', description: 'rund', ingredients: ['18 g Haus (Nord)'] })
    expect(recipe.steps.map((s) => s.text)).toEqual([
      'Maschine auf Temperatur Stufe 2 aufheizen.',
      '18 g mit Mahlgrad 14 (Baratza Encore ESP) mahlen, verteilen und tampen.',
      'Bezug starten und bei 38 g stoppen.',
    ])
    expect(recipe.steps[2].timerSeconds).toBe(27)
  })
  it('teilt Pour Over in Schritte, deren Timer zusammen die Gesamtzeit ergeben', () => {
    const brew = {
      ...base, method: 'pourover', outGrams: 300, seconds: 170, temperatureC: 90,
      bloom: { waterGrams: 45, seconds: 40 },
      pours: [{ atSeconds: 45, totalWaterGrams: 150 }, { atSeconds: 80, totalWaterGrams: 300 }],
    } as unknown as Brew
    const recipe = recipeFromBrew(brew, bean, undefined)
    expect(recipe.ingredients[1]).toBe('300 g Wasser (90 °C)')
    expect(recipe.steps.slice(2).map((s) => s.timerSeconds)).toEqual([45, 35, 90])
    expect(recipe.steps.at(-1)!.text).toBe('Bis 300 g aufgießen. Durchlaufen lassen, insgesamt 2:50 min.')
  })
  it('kommt ohne Zeit und Aufgüsse aus', () => {
    const recipe = recipeFromBrew({ ...base, method: 'pourover', outGrams: 300, seconds: null } as unknown as Brew, bean, undefined)
    expect(recipe.steps.at(-1)).toEqual({ text: 'Langsam bis 300 g aufgießen.', timerSeconds: null })
  })
})
