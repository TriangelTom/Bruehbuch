import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { RecipeInput } from '../lib/recipe'
import { db } from './db'
import { changedOriginal, deleteRecipe, getRecipe, listRecipes, restoreOriginal, saveRecipe, setFavorite } from './recipes'

const input: RecipeInput = {
  name: 'Zimt-Cappuccino', method: 'espresso', description: '', ingredients: ['Zimt'],
  steps: [{ text: 'Rühren', timerSeconds: null }], sourceBrewId: null,
}

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('Rezepte', () => {
  it('legt eigene an, ändert und löscht sie', async () => {
    const id = await saveRecipe(null, input)
    await saveRecipe(id, { ...input, name: 'Anders' })
    expect(await getRecipe(id)).toMatchObject({ name: 'Anders', builtIn: false })
    expect(await listRecipes()).toHaveLength(14)
    await deleteRecipe(id)
    expect(await getRecipe(id)).toBeNull()
    expect(await listRecipes()).toHaveLength(13)
  })
  it('speichert eigene Sirups', async () => {
    const id = await saveRecipe(null, { ...input, name: 'Lavendelsirup', method: 'syrup' })
    expect(await getRecipe(id)).toMatchObject({ method: 'syrup', builtIn: false })
  })
  it('zeigt Favoriten zuerst und behält sie beim Bearbeiten', async () => {
    const id = await saveRecipe(null, input)
    await setFavorite(id, true)
    await saveRecipe(id, input)
    expect((await listRecipes()).map((recipe) => recipe.name).slice(0, 2)).toEqual(['Zimt-Cappuccino', 'Affogato'])
  })
  it('stellt geänderte Startrezepte wieder her, löscht sie aber nie', async () => {
    const id = 'starter-espresso'
    await deleteRecipe(id)
    const original = (await getRecipe(id))!
    expect(changedOriginal(original)).toBeNull()
    await setFavorite(id, true)
    await saveRecipe(id, { ...input, name: 'Mein Espresso' })
    expect(changedOriginal((await getRecipe(id))!)?.name).toBe('Espresso')
    await restoreOriginal((await getRecipe(id))!)
    expect(await getRecipe(id)).toMatchObject({ name: 'Espresso', steps: original.steps, favorite: true, builtIn: true })
  })
})
