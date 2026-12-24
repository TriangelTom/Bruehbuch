import Dexie, { type EntityTable } from 'dexie'
import { defaultGrinder, defaultSettings } from './defaults'
import { starterRecipes } from './starterRecipes'
import type { Bean, Brew, Grinder, Photo, Pin, Recipe, Settings } from './types'

export class BrewDatabase extends Dexie {
  beans!: EntityTable<Bean, 'id'>
  photos!: EntityTable<Photo, 'id'>
  grinders!: EntityTable<Grinder, 'id'>
  brews!: EntityTable<Brew, 'id'>
  pins!: EntityTable<Pin, 'id'>
  recipes!: EntityTable<Recipe, 'id'>
  settings!: EntityTable<Settings, 'id'>

  constructor(name = 'bruehbuch') {
    super(name)
    // Hier stehen nur die Felder, nach denen gesucht wird. Alle anderen speichert Dexie trotzdem.
    this.version(1).stores({
      beans: 'id',
      photos: 'id',
      grinders: 'id',
      brews: 'id, brewedAt, [beanId+method+brewedAt]',
      pins: 'id, beanId',
      recipes: 'id, method',
      settings: 'id',
    })
    // Handys, auf denen die App schon lief, bekommen die Startrezepte nachträglich dazu.
    this.version(2).upgrade((transaction) => transaction.table('recipes').bulkPut(starterRecipes()))

    // Läuft genau einmal, wenn die Datenbank auf einem Gerät neu entsteht.
    this.on('populate', () => {
      void this.grinders.add(defaultGrinder())
      void this.settings.add(defaultSettings())
      void this.recipes.bulkAdd(starterRecipes())
    })
  }
}

export const db = new BrewDatabase()
