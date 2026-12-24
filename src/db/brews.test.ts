import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveBean, setArchived } from './beans'
import {
  deleteBrew, getBrew, getDefaultChoice, getHome, getLastBrew, getPrefill, isPinned, listBrews, pinBrew, saveBrew,
} from './brews'
import { db } from './db'
import type { Method } from './types'

const beanInput = {
  name: 'A', roaster: '', origin: '', roastLevel: null, roastDate: null, packageGrams: null, notes: '',
}
let beanA = ''
let beanB = ''
let clock = 1_000_000

async function brew(beanId: string, method: Method, grind: number) {
  vi.spyOn(Date, 'now').mockReturnValue((clock += 1000))
  return saveBrew(null, { ...(await getPrefill(beanId, method)), grind, seconds: 28 })
}

beforeEach(async () => {
  vi.restoreAllMocks()
  await db.delete()
  await db.open()
  beanA = await saveBean(null, beanInput)
  beanB = await saveBean(null, { ...beanInput, name: 'B' })
})

describe('Schnellerfassung', () => {
  it('füllt nur aus derselben Bohne und Methode vor', async () => {
    await brew(beanA, 'espresso', 12)
    await brew(beanA, 'espresso', 13)
    await brew(beanB, 'espresso', 9)
    await brew(beanA, 'pourover', 27)
    expect((await getPrefill(beanA, 'espresso')).grind).toBe(13)
    expect((await getPrefill(beanA, 'pourover')).grind).toBe(27)
    expect((await getPrefill(beanB, 'pourover')).grind).toBe(25)
  })

  it('startet mit der zuletzt benutzten Bohne, aber nie mit einer archivierten', async () => {
    await brew(beanB, 'espresso', 10)
    await brew(beanA, 'pourover', 26)
    expect(await getDefaultChoice()).toEqual({ beanId: beanA, method: 'pourover' })
    await setArchived(beanA, true)
    expect(await getDefaultChoice()).toEqual({ beanId: beanB, method: 'espresso' })
    await setArchived(beanB, true)
    expect(await getDefaultChoice()).toBeNull()
  })

  it('behält beim Bearbeiten Zeitpunkt und Reihenfolge', async () => {
    const first = await brew(beanA, 'espresso', 12)
    const second = await brew(beanA, 'espresso', 13)
    const before = (await getBrew(first))!
    await saveBrew(first, { ...before, notes: 'nachgetragen' })
    expect((await getBrew(first))!.brewedAt).toBe(before.brewedAt)
    expect((await getLastBrew(beanA, 'espresso'))!.id).toBe(second)
  })
})

describe('Bestes Setup', () => {
  it('hat je Bohne und Methode genau einen Pin', async () => {
    const first = await brew(beanA, 'espresso', 12)
    const second = await brew(beanA, 'espresso', 13)
    const filter = await brew(beanA, 'pourover', 27)
    for (const id of [first, second, filter]) await pinBrew((await getBrew(id))!)
    expect([await isPinned(first), await isPinned(second), await isPinned(filter)]).toEqual([false, true, true])
    expect((await getHome()).best).toHaveLength(2)
  })

  it('verschwindet mit dem Bezug und lässt sich neu setzen', async () => {
    const first = await brew(beanA, 'espresso', 12)
    const second = await brew(beanA, 'espresso', 13)
    await pinBrew((await getBrew(first))!)
    await deleteBrew(first)
    expect((await getHome()).best).toHaveLength(0)
    expect(await listBrews()).toHaveLength(1)
    await pinBrew((await getBrew(second))!)
    expect((await getHome()).best.map((entry) => entry.brew.id)).toEqual([second])
  })

  it('löst sich, wenn der Bezug zu einer anderen Bohne wandert', async () => {
    const id = await brew(beanA, 'espresso', 12)
    await pinBrew((await getBrew(id))!)
    await saveBrew(id, { ...(await getBrew(id))!, beanId: beanB })
    expect(await isPinned(id)).toBe(false)
  })

  it('zeigt die zuletzt benutzte Bohne zuerst und keine archivierten', async () => {
    const a = await brew(beanA, 'espresso', 12)
    const b = await brew(beanB, 'espresso', 9)
    await pinBrew((await getBrew(a))!)
    await pinBrew((await getBrew(b))!)
    await brew(beanA, 'espresso', 11)
    expect((await getHome()).best.map((entry) => entry.bean.id)).toEqual([beanA, beanB])
    await setArchived(beanA, true)
    expect((await getHome()).best.map((entry) => entry.bean.id)).toEqual([beanB])
  })
})

describe('Verlauf', () => {
  it('filtert und sortiert neueste zuerst', async () => {
    const one = await brew(beanA, 'espresso', 12)
    const two = await brew(beanB, 'espresso', 9)
    const three = await brew(beanA, 'pourover', 27)
    const ids = async (filter: Parameters<typeof listBrews>[0]) => (await listBrews(filter)).map((e) => e.brew.id)
    expect(await ids({})).toEqual([three, two, one])
    expect(await ids({ beanId: beanA })).toEqual([three, one])
    expect(await ids({ beanId: beanA, method: 'espresso' })).toEqual([one])
  })
})
