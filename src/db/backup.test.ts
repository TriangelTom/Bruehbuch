import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BackupError, countBackup, createBackup, mergeBackup, parseBackup, replaceWithBackup } from './backup'
import { type BeanInput, deleteBean, getBean, listBeans, saveBean } from './beans'
import { getBrew, getHome, getPrefill, listBrews, pinBrew, rateBrew, saveBrew } from './brews'
import { db } from './db'
import { SETTINGS_ID } from './defaults'
import { listRecipes, saveRecipe, setFavorite } from './recipes'

const bean = (name: string): BeanInput => ({
  name, roaster: 'Nord', origin: '', roastLevel: 'light', roastDate: '2026-12-01', packageGrams: 250, notes: 'ü ß 😀',
})
// Alle Bytewerte und größer als ein Verarbeitungsstück, wie bei einem echten Foto.
const photoBytes = Uint8Array.from({ length: 100_000 }, (_, index) => index % 256)

let clock = 1_000
const tick = () => vi.spyOn(Date, 'now').mockReturnValue((clock += 1_000))
/** Frisches, leeres Handy. */
async function newPhone() {
  await db.delete()
  await db.open()
}
async function addBrew(beanId: string) {
  tick()
  const id = await saveBrew(null, { ...(await getPrefill(beanId, 'espresso')), seconds: 28 })
  return id
}
const dump = async () => JSON.parse(await createBackup(0)).tables

beforeEach(async () => {
  vi.restoreAllMocks()
  await newPhone()
  tick()
})

describe('Export und Import', () => {
  it('stellt auf einem neuen Handy alles wieder her, auch Fotos', async () => {
    const beanId = await saveBean(null, bean('Haus'), new Blob([photoBytes], { type: 'image/jpeg' }))
    const brewId = await addBrew(beanId)
    await pinBrew((await getBrew(brewId))!)
    await setFavorite('starter-espresso', true)
    await db.settings.update(SETTINGS_ID, { machine: { name: 'Andere', temperatureLevels: 5 }, updatedAt: clock })
    const before = await dump()
    const file = await createBackup(123)

    await newPhone()
    const backup = parseBackup(file)
    expect(backup.exportedAt).toBe(123)
    expect(countBackup(backup)).toEqual({ beans: 1, brews: 1, recipes: 0, photos: 1 })
    await replaceWithBackup(backup)

    expect(await dump()).toEqual(before)
    const photo = (await db.photos.get((await getBean(beanId))!.photoId!))!.blob
    expect(photo.type).toBe('image/jpeg')
    expect(new Uint8Array(await photo.arrayBuffer())).toEqual(photoBytes)
    expect((await getHome()).best).toHaveLength(1)
  })

  it('ersetzt wirklich alles', async () => {
    const file = await createBackup()
    await saveBean(null, bean('Danach'))
    await replaceWithBackup(parseBackup(file))
    expect(await listBeans(false)).toEqual([])
  })

  it('behält Sirup-Rezepte, auch wenn das Backup sie noch nicht kennt', async () => {
    const file = JSON.parse(await createBackup())
    file.version = 1
    file.tables.recipes = file.tables.recipes.filter((recipe: { method: string }) => recipe.method !== 'syrup')
    await replaceWithBackup(parseBackup(JSON.stringify(file)))
    expect(await listRecipes()).toHaveLength(13)
  })
})

describe('Zusammenführen', () => {
  it('behält die eigenen Daten und ergänzt die fremden ohne Doppelte', async () => {
    const his = await saveBean(null, bean('Seine'))
    await addBrew(his)
    const file = await createBackup()

    await newPhone()
    const hers = await saveBean(null, bean('Ihre'))
    await addBrew(hers)
    expect(await mergeBackup(parseBackup(file))).toEqual({ added: 2, updated: 0 })
    expect((await listBeans(false)).map((b) => b.name).sort()).toEqual(['Ihre', 'Seine'])
    expect(await listBrews()).toHaveLength(2)
    expect(await listRecipes()).toHaveLength(13)

    expect(await mergeBackup(parseBackup(file))).toEqual({ added: 0, updated: 0 })
    expect(await listBrews()).toHaveLength(2)
  })

  it('nimmt bei Konflikten die neuere Fassung, egal auf welcher Seite', async () => {
    const id = await saveBean(null, bean('Alt'))
    const oldFile = await createBackup()
    tick()
    await saveBean(id, bean('Neu'))
    const newFile = await createBackup()

    await mergeBackup(parseBackup(oldFile))
    expect((await getBean(id))!.name).toBe('Neu')

    await replaceWithBackup(parseBackup(oldFile))
    expect(await mergeBackup(parseBackup(newFile))).toEqual({ added: 0, updated: 1 })
    expect((await getBean(id))!.name).toBe('Neu')
  })

  it('bringt Gelöschtes nicht zurück und übernimmt Löschungen', async () => {
    const id = await saveBean(null, bean('Weg'))
    const before = await createBackup()
    tick()
    await deleteBean(id)
    const after = await createBackup()
    await mergeBackup(parseBackup(before))
    expect(await getBean(id)).toBeNull()

    await replaceWithBackup(parseBackup(before))
    await mergeBackup(parseBackup(after))
    expect(await getBean(id)).toBeNull()
  })

  it('lässt eigene Zielwerte in Ruhe, füllt aber unberührte', async () => {
    const change = async (name: string) => {
      tick()
      await db.settings.update(SETTINGS_ID, { machine: { name, temperatureLevels: 3 }, updatedAt: Date.now() })
    }
    const machine = async () => (await db.settings.get(SETTINGS_ID))!.machine.name
    await change('Meine')
    const mine = await createBackup()
    await change('Seine')
    const his = await createBackup()

    await replaceWithBackup(parseBackup(mine))
    await mergeBackup(parseBackup(his))
    expect(await machine()).toBe('Meine')

    await newPhone()
    await mergeBackup(parseBackup(his))
    expect(await machine()).toBe('Seine')
  })

  it('übernimmt nachgetragene Bewertungen und eigene Rezepte', async () => {
    const brewId = await addBrew(await saveBean(null, bean('Haus')))
    const old = await createBackup()
    tick()
    await rateBrew(brewId, { rating: 5 })
    await saveRecipe(null, {
      name: 'Eigenes', method: 'espresso', description: '', ingredients: [], steps: [], sourceBrewId: null,
    })
    const current = await createBackup()
    await replaceWithBackup(parseBackup(old))
    expect(await mergeBackup(parseBackup(current))).toEqual({ added: 1, updated: 1 })
    expect((await getBrew(brewId))!.rating).toBe(5)
  })
})

describe('Kaputte Dateien', () => {
  it('werden abgelehnt, ohne etwas zu ändern', async () => {
    await saveBean(null, bean('Haus'), new Blob(['x']))
    const good = JSON.parse(await createBackup())
    const variant = (change: (file: typeof good) => void) => {
      const copy = structuredClone(good)
      change(copy)
      return JSON.stringify(copy)
    }
    const broken = [
      '', 'kein json', '[]', 'null', '{"format":"anderes"}',
      variant((file) => (file.version = 99)),
      variant((file) => delete file.tables.brews),
      variant((file) => (file.tables.beans[0].name = 5)),
      variant((file) => delete file.tables.beans[0].updatedAt),
      variant((file) => (file.tables.photos[0].base64 = '%%%')),
      JSON.stringify(good).slice(0, -20),
    ]
    for (const text of broken) expect(() => parseBackup(text)).toThrow(BackupError)
    expect(() => parseBackup(broken[5])).toThrow(/neueren Version/)
    expect(await listBeans(false)).toHaveLength(1)
  })
})
