import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrewInput } from '../lib/brew'
import { decodeShare, encodeShare, type Share } from '../lib/share'
import { type BeanInput, deleteBean, getBean, listBeans, saveBean, setArchived } from './beans'
import {
  adviceFor, getBrew, getDefaultChoice, getHome, getPrefill, listBrews, listSharedBrews, pinBrew, saveBrew,
} from './brews'
import { db } from './db'
import { DEFAULT_GRINDER_ID, SETTINGS_ID } from './defaults'
import { createBeanShare, createShare, importShare, inspectShare } from './share'

const bean = (name: string, roaster = ''): BeanInput => ({
  name, roaster, origin: 'Peru', roastLevel: 'dark', roastDate: '2026-12-01', packageGrams: 250, notes: 'privat',
})
const input = (beanId: string, changes: Partial<BrewInput> = {}): BrewInput => ({
  beanId, method: 'espresso', grind: 12, doseGrams: 18, outGrams: 38, seconds: 29, temperatureC: null,
  temperatureLevel: 2, bloom: null, pours: [], rating: 5, taste: 'sour', notes: 'Lecker', ...changes,
})
let clock = 1_000
const tick = () => vi.spyOn(Date, 'now').mockReturnValue((clock += 1_000))
async function newPhone() {
  await db.delete()
  await db.open()
}
const send = (share: Share) => decodeShare(encodeShare(share))!

/** Legt beim Absender eine Bohne mit Bezug an, verschickt ihn und wechselt zum Empfänger. */
async function receive(changes: Partial<BrewInput> = {}): Promise<Share> {
  const beanId = await saveBean(null, bean('Hausmischung', 'Nord'))
  const brew = (await getBrew(await saveBrew(null, input(beanId, changes), 'Tom')))!
  const share = send(await createShare((await getBean(beanId))!, [brew]))
  await newPhone()
  tick()
  return share
}

beforeEach(async () => {
  tick()
  await newPhone()
})

describe('Teilen', () => {
  it('verrät weder Person noch Datum noch Notizen zur Packung', async () => {
    const text = JSON.stringify(await receive())
    for (const secret of ['Tom', 'privat', '2026-12-01', 'brewedAt']) expect(text).not.toContain(secret)
  })

  it('teilt eine Bohne mit ihren besten Setups, aber nicht mit allen Bezügen', async () => {
    const id = await saveBean(null, bean('Haus'))
    await saveBrew(null, input(id))
    expect((await createBeanShare((await getBean(id))!)).brews).toEqual([])
    await pinBrew((await getBrew(await saveBrew(null, input(id, { grind: 9 }))))!)
    expect((await createBeanShare((await getBean(id))!)).brews.map((brew) => brew.grind)).toEqual([9])
  })
})

describe('Übernehmen', () => {
  it('legt Bohne und Vorlage neu an', async () => {
    const incoming = await inspectShare(await receive())
    expect(incoming).toMatchObject({ match: null, knownBeanId: null })
    const beanId = await importShare(incoming, null)
    expect(await getBean(beanId)).toMatchObject({ name: 'Hausmischung', roaster: 'Nord', notes: '', roastDate: null })
    const [{ brew }] = await listSharedBrews(beanId)
    expect(brew).toMatchObject({ grind: 12, seconds: 29, temperatureLevel: 2, notes: 'Lecker', shared: true, person: null })
    expect(await getPrefill(beanId, 'espresso')).toMatchObject({ grind: 12, outGrams: 38, rating: null, notes: '' })
  })

  it('ergänzt die gleiche Bohne und verändert nichts Eigenes', async () => {
    const share = await receive()
    const mine = await saveBean(null, bean('hausmischung '))
    const own = (await getBrew(await saveBrew(null, input(mine, { grind: 20, taste: null }))))!
    await pinBrew(own)
    const before = { beans: await db.beans.toArray(), pins: await db.pins.toArray(), home: await getHome() }

    tick()
    const incoming = await inspectShare(share)
    expect(incoming.match).toBe(mine)
    expect(await importShare(incoming, mine)).toBe(mine)

    expect({ beans: await db.beans.toArray(), pins: await db.pins.toArray(), home: await getHome() }).toEqual(before)
    expect((await getPrefill(mine, 'espresso')).grind).toBe(20)
    expect((await listBrews()).map((entry) => entry.brew.id)).toEqual([own.id])
    expect(await listSharedBrews(mine)).toHaveLength(1)
  })

  it('zählt Geteiltes nicht als eigenen Bezug', async () => {
    const share = await receive()
    const other = await saveBean(null, bean('Andere'))
    await saveBrew(null, input(other))
    tick()
    const beanId = await importShare(await inspectShare(share), null)
    const [{ brew }] = await listSharedBrews(beanId)
    expect(await adviceFor(brew)).toBeNull()
    expect((await getDefaultChoice())!.beanId).toBe(other)
    expect((await getHome()).last!.bean.id).toBe(other)
    await saveBrew(brew.id, input(beanId, { grind: 13 }))
    expect(await getBrew(brew.id)).toMatchObject({ shared: true, grind: 13 })
  })

  it('rechnet Mahlgrade anderer Mühlen nicht um, sondern nutzt den eigenen und merkt sich das Original', async () => {
    const share = await receive()
    await db.grinders.update(DEFAULT_GRINDER_ID, { name: 'Eureka', max: 100, finerIs: 'higher' })
    await db.settings.update(SETTINGS_ID, { machine: { name: 'Andere', temperatureLevels: 5 } })
    const incoming = await inspectShare(share)
    expect(incoming.brews[0]).toMatchObject({ ownGrind: 15, brew: { temperatureLevel: null } })
    const beanId = await importShare(incoming, null, { [share.brews[0].id]: 42 })
    expect((await listSharedBrews(beanId))[0].brew).toMatchObject({
      grind: 42, notes: 'Lecker\nOriginal: Mahlgrad 12 auf Baratza Encore ESP',
    })
  })

  it('legt beim zweiten Mal nichts doppelt an und überschreibt keine Anpassung', async () => {
    const share = await receive()
    const first = await inspectShare(share)
    const beanId = await importShare(first, null)
    const id = (await listSharedBrews(beanId))[0].brew.id
    await saveBrew(id, input(beanId, { grind: 11 }))
    expect(await inspectShare(share)).toMatchObject({ brews: [], knownBeanId: beanId })
    await importShare(first, beanId)
    expect((await getBrew(id))!.grind).toBe(11)
    expect(await listBeans(false)).toHaveLength(1)

    // Nach dem Löschen lässt es sich wieder holen.
    await deleteBean(beanId)
    tick()
    expect((await inspectShare(share)).knownBeanId).toBeNull()
    await importShare(await inspectShare(share), null)
    expect(await listSharedBrews(beanId)).toHaveLength(1)
  })

  it('erkennt den eigenen Bezug und eine archivierte Bohne', async () => {
    const id = await saveBean(null, bean('Haus'))
    const brew = (await getBrew(await saveBrew(null, input(id))))!
    expect(await inspectShare(send(await createShare((await getBean(id))!, [brew])))).toMatchObject({ knownBeanId: id })

    const share = await receive()
    const old = await importShare(await inspectShare({ ...share, brews: [] }), null)
    await setArchived(old, true)
    const fresh = await importShare(await inspectShare(share), null)
    expect(fresh).not.toBe(old)
    expect(await getBean(old)).toMatchObject({ archivedAt: expect.any(Number) })
  })
})
