import Dexie, { type EntityTable } from 'dexie'
import { defaultGrinder, defaultSettings } from './defaults'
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
    // Läuft genau einmal, wenn die Datenbank auf einem Gerät neu entsteht.
    this.on('populate', () => {
      void this.grinders.add(defaultGrinder())
      void this.settings.add(defaultSettings())
    })
  }
}

export const db = new BrewDatabase()
