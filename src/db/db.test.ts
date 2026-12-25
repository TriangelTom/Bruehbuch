import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { BrewDatabase } from './db'
import { DEFAULT_GRINDER_ID, SETTINGS_ID } from './defaults'

const name = 'test'
let database = new BrewDatabase(name)

afterEach(async () => {
  await database.delete()
  database = new BrewDatabase(name)
})

describe('Datenbank', () => {
  it('legt Mühle und Zielwerte beim ersten Start an', async () => {
    const grinder = await database.grinders.get(DEFAULT_GRINDER_ID)
    const settings = await database.settings.get(SETTINGS_ID)
    expect(grinder?.finerIs).toBe('lower')
    expect(settings?.targets.espresso.doseGrams).toBe(18)
  })

  it('behält Änderungen nach einem Neustart', async () => {
    await database.grinders.update(DEFAULT_GRINDER_ID, { name: 'Andere Mühle' })
    database.close()
    database = new BrewDatabase(name)
    expect((await database.grinders.get(DEFAULT_GRINDER_ID))?.name).toBe('Andere Mühle')
    expect(await database.grinders.count()).toBe(1)
  })

  it('bringt die Startrezepte mit', async () => {
    expect((await database.recipes.toArray()).map((recipe) => recipe.name).sort()).toEqual([
      'Affogato', 'Americano', 'Cappuccino', 'Espresso', 'Espresso Tonic',
      'Flat White', 'Iced Latte', 'Iced Pour Over', 'Karamellsirup', 'Latte Macchiato', 'Pour Over',
      'Vanillesirup', 'Zimtsirup',
    ])
  })

  it('ergänzt Rezepte auf Handys mit der ersten Version, ohne Daten zu verlieren', async () => {
    const old = new Dexie(name)
    old.version(1).stores({
      beans: 'id', photos: 'id', grinders: 'id', brews: 'id, brewedAt, [beanId+method+brewedAt]',
      pins: 'id, beanId', recipes: 'id, method', settings: 'id',
    })
    await old.table('beans').add({ id: 'alt', name: 'Meine Bohne' })
    await old.table('settings').add({ id: SETTINGS_ID, marker: true })
    old.close()

    expect(await database.recipes.count()).toBe(13)
    expect((await database.beans.get('alt'))?.name).toBe('Meine Bohne')
    expect(await database.settings.get(SETTINGS_ID)).toMatchObject({ marker: true })
  })

  it('reicht Sirups nach, behält eigene Änderungen und fragt beim Abgleich noch einmal nach allem', async () => {
    const old = new Dexie(name)
    old.version(3).stores({
      beans: 'id, updatedAt', photos: 'id, updatedAt', grinders: 'id, updatedAt',
      brews: 'id, brewedAt, updatedAt, [beanId+method+brewedAt]', pins: 'id, beanId, updatedAt',
      recipes: 'id, method, updatedAt', settings: 'id', sync: 'id',
    })
    await old.table('recipes').add({ id: 'starter-espresso', name: 'Mein Espresso', method: 'espresso', updatedAt: 5 })
    await old.table('sync').add({ id: 'state', key: 'k', rev: 42, synced: { 'recipes:starter-espresso': 5 } })
    old.close()

    expect(await database.recipes.where('method').equals('syrup').count()).toBe(3)
    expect((await database.recipes.get('starter-espresso'))?.name).toBe('Mein Espresso')
    expect(await database.sync.get('state')).toMatchObject({ key: 'k', rev: 0, synced: { 'recipes:starter-espresso': 5 } })
  })
})
