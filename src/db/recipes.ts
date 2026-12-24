import { newId } from '../lib/id'
import type { RecipeInput } from '../lib/recipe'
import { db } from './db'
import { starterRecipes } from './starterRecipes'
import type { Recipe } from './types'

/** Favoriten zuerst, dann alphabetisch. */
export async function listRecipes(): Promise<Recipe[]> {
  const recipes = await db.recipes.filter((recipe) => !recipe.deletedAt).toArray()
  return recipes.sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.name.localeCompare(b.name, 'de'))
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  const recipe = await db.recipes.get(id)
  return recipe && !recipe.deletedAt ? recipe : null
}

export async function saveRecipe(id: string | null, input: RecipeInput): Promise<string> {
  return db.transaction('rw', db.recipes, async () => {
    const now = Date.now()
    const existing = id ? await db.recipes.get(id) : undefined
    const recipe: Recipe = {
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      deletedAt: null,
      favorite: existing?.favorite ?? false,
      builtIn: existing?.builtIn ?? false,
      ...input,
      updatedAt: now,
    }
    await db.recipes.put(recipe)
    return recipe.id
  })
}

export async function setFavorite(id: string, favorite: boolean) {
  await db.recipes.update(id, { favorite, updatedAt: Date.now() })
}

/** Startrezepte lassen sich ändern, aber nicht löschen. So kann man immer zum Original zurück. */
export async function deleteRecipe(id: string) {
  const recipe = await db.recipes.get(id)
  if (!recipe || recipe.builtIn) return
  const now = Date.now()
  await db.recipes.update(id, { deletedAt: now, updatedAt: now })
}

const content = ({ name, method, description, ingredients, steps }: Recipe) =>
  JSON.stringify([name, method, description, ingredients, steps.map((step) => [step.text, step.timerSeconds])])

/** Das Original eines bearbeiteten Startrezepts, sonst null. */
export function changedOriginal(recipe: Recipe): Recipe | null {
  const original = starterRecipes().find((starter) => starter.id === recipe.id)
  return original && content(original) !== content(recipe) ? original : null
}

export async function restoreOriginal(recipe: Recipe) {
  const original = changedOriginal(recipe)
  if (original) await db.recipes.put({ ...original, favorite: recipe.favorite, updatedAt: Date.now() })
}
