import 'fake-indexeddb/auto'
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
})
