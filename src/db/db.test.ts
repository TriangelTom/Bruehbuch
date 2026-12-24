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

  it('bringt die zehn Startrezepte mit', async () => {
    expect((await database.recipes.toArray()).map((recipe) => recipe.name).sort()).toEqual([
      'Affogato', 'Americano', 'Cappuccino', 'Espresso', 'Espresso Tonic',
      'Flat White', 'Iced Latte', 'Iced Pour Over', 'Latte Macchiato', 'Pour Over',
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

    expect(await database.recipes.count()).toBe(10)
    expect((await database.beans.get('alt'))?.name).toBe('Meine Bohne')
    expect(await database.settings.get(SETTINGS_ID)).toMatchObject({ marker: true })
  })
})
