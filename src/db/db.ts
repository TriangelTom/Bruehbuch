import Dexie, { type EntityTable } from 'dexie'
import { defaultGrinder, defaultSettings } from './defaults'
import { starterRecipes } from './starterRecipes'
import type { Bean, Brew, Grinder, Photo, Pin, Recipe, Settings, SyncState } from './types'

export class BrewDatabase extends Dexie {
  beans!: EntityTable<Bean, 'id'>
  photos!: EntityTable<Photo, 'id'>
  grinders!: EntityTable<Grinder, 'id'>
  brews!: EntityTable<Brew, 'id'>
  pins!: EntityTable<Pin, 'id'>
  recipes!: EntityTable<Recipe, 'id'>
  settings!: EntityTable<Settings, 'id'>
  sync!: EntityTable<SyncState, 'id'>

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

    // Für den Abgleich: Änderungen finden, ohne jedes Mal alle Fotos zu laden.
    this.version(3).stores({
      beans: 'id, updatedAt',
      photos: 'id, updatedAt',
      grinders: 'id, updatedAt',
      brews: 'id, brewedAt, updatedAt, [beanId+method+brewedAt]',
      pins: 'id, beanId, updatedAt',
      recipes: 'id, method, updatedAt',
      sync: 'id',
    })

    // Sirup-Rezepte nachreichen. Die vorige Version hat Sirups vom anderen Handy übersprungen,
    // deshalb fragt der Abgleich danach einmal nach allem.
    this.version(4).upgrade(async (transaction) => {
      await transaction.table('recipes').bulkPut(starterRecipes().filter((recipe) => recipe.method === 'syrup'))
      await transaction.table('sync').toCollection().modify({ rev: 0 })
    })

    // Läuft genau einmal, wenn die Datenbank auf einem Gerät neu entsteht.
    this.on('populate', () => {
      void this.grinders.add(defaultGrinder())
      void this.settings.add(defaultSettings())
      void this.recipes.bulkAdd(starterRecipes())
    })
  }
}

export const db = new BrewDatabase()
