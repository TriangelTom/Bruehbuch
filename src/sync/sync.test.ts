import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BrewDatabase } from '../db/db'
import { DEFAULT_GRINDER_ID, SETTINGS_ID } from '../db/defaults'
import type { Bean, Photo } from '../db/types'
import { decodeAccess, encodeAccess, normalizeUrl } from './access'
import { findDirty, newSyncState, type SyncRequest, type SyncResponse, syncNow } from './engine'

// Läuft gegen den echten Speicher der Home-Assistant-Integration, damit beide Seiten sicher zusammenpassen.
const SERVER = `
import json, sys
sys.path.insert(0, "custom_components/bruehbuch")
from store import Store
print(json.dumps(Store(sys.argv[1]).sync(json.load(sys.stdin), int(sys.argv[2]))))
`
let folder = ''
let file = ''
let pageBytes = 3_000_000
let requests: SyncRequest[] = []
const send = async (request: SyncRequest): Promise<SyncResponse> => {
  requests.push(request)
  const output = execFileSync('python3', ['-c', SERVER, file, String(pageBytes)], { input: JSON.stringify(request) })
  return JSON.parse(output.toString())
}

let his: BrewDatabase
let hers: BrewDatabase
let clock = 1000

const bean = (id: string, name: string, extra: Partial<Bean> = {}): Bean => ({
  id, name, roaster: '', origin: '', roastLevel: null, roastDate: null, packageGrams: null, photoId: null, notes: '',
  archivedAt: null, createdAt: clock, updatedAt: (clock += 1000), deletedAt: null, ...extra,
})
const names = async (phone: BrewDatabase) =>
  (await phone.beans.filter((b) => !b.deletedAt).toArray()).map((b) => b.name).sort()
const connectPhone = (phone: BrewDatabase) => phone.sync.put(newSyncState('https://ha', 'key'))
const both = async () => {
  for (const phone of [his, hers, his]) await syncNow(phone, send)
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'bruehbuch-'))
  file = join(folder, 'store.db')
  pageBytes = 3_000_000
  requests = []
  his = new BrewDatabase('his')
  hers = new BrewDatabase('hers')
  await connectPhone(his)
  await connectPhone(hers)
})
afterEach(async () => {
  await his.delete()
  await hers.delete()
  rmSync(folder, { recursive: true })
})

describe('Abgleich zweier Handys', () => {
  it('bringt beide auf denselben Stand und ist danach ruhig', async () => {
    await his.beans.add(bean('1', 'Seine'))
    await hers.beans.add(bean('2', 'Ihre'))
    await both()
    expect(await names(his)).toEqual(['Ihre', 'Seine'])
    expect(await names(hers)).toEqual(['Ihre', 'Seine'])

    requests = []
    await both()
    expect(requests.map((request) => request.changes.length)).toEqual([0, 0, 0])
    expect((await his.sync.get('state'))!.lastSuccess).not.toBeNull()
  })

  it('schickt mitgelieferte Rezepte nicht herum und lässt Zielwerte auf dem Gerät', async () => {
    await his.settings.update(SETTINGS_ID, { updatedAt: 5 })
    expect(await findDirty(his, {})).toEqual([])
    await his.grinders.update(DEFAULT_GRINDER_ID, { name: 'Neue Mühle', updatedAt: 5 })
    await both()
    expect((await hers.grinders.get(DEFAULT_GRINDER_ID))!.name).toBe('Neue Mühle')
  })

  it('überträgt Fotos unverändert', async () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, index) => (index * 7) % 256)
    await his.photos.add({ id: 'p', createdAt: 1, updatedAt: 1, deletedAt: null, blob: new Blob([bytes], { type: 'image/jpeg' }) } as Photo)
    await both()
    const { blob } = (await hers.photos.get('p'))!
    expect(blob.type).toBe('image/jpeg')
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(bytes)
  })

  it('nimmt bei gleichzeitigen Änderungen die neuere, egal wer zuerst abgleicht', async () => {
    await his.beans.add(bean('1', 'Start'))
    await both()
    await his.beans.put(bean('1', 'Älter'))
    await hers.beans.put(bean('1', 'Neuer'))
    await syncNow(hers, send)
    await syncNow(his, send)
    expect(await names(his)).toEqual(['Neuer'])

    await hers.beans.put(bean('1', 'Wieder älter'))
    await his.beans.put(bean('1', 'Wieder neuer'))
    await syncNow(hers, send)
    await both()
    expect([await names(his), await names(hers)]).toEqual([['Wieder neuer'], ['Wieder neuer']])
  })

  it('überträgt Sirups, auch wenn ein Handy sie mit der alten Version übersprungen hatte', async () => {
    const syrup = { ...(await his.recipes.get('starter-vanilla-syrup'))!, id: 'meiner', name: 'Meiner', updatedAt: 7 }
    await his.recipes.add(syrup)
    await both()
    expect(await hers.recipes.get('meiner')).toEqual(syrup)

    // So sieht es nach dem Update aus: Eintrag fehlt, Zähler steht wieder auf null.
    await hers.recipes.delete('meiner')
    await hers.sync.update('state', { rev: 0 })
    await syncNow(hers, send)
    expect(await hers.recipes.get('meiner')).toEqual(syrup)
  })

  it('überträgt Löschungen', async () => {
    await his.beans.add(bean('1', 'Weg'))
    await both()
    await hers.beans.put(bean('1', 'Weg', { deletedAt: clock }))
    await syncNow(hers, send)
    await syncNow(his, send)
    expect(await names(his)).toEqual([])
  })

  it('kommt mit großen Mengen in mehreren Teilen zurecht', async () => {
    await his.beans.bulkAdd(Array.from({ length: 1200 }, (_, index) => bean(String(index), `Bohne ${index}`)))
    pageBytes = 100_000
    await syncNow(his, send)
    await syncNow(hers, send)
    expect(await hers.beans.count()).toBe(1200)
    expect(await findDirty(hers, (await hers.sync.get('state'))!.synced)).toEqual([])
  })

  it('holt nach einem Verbindungsabbruch alles nach', async () => {
    await his.beans.add(bean('1', 'Offline'))
    await expect(syncNow(his, async () => Promise.reject(new Error('weg')))).rejects.toThrow('weg')
    // Angekommen, aber die Antwort ging verloren.
    await expect(syncNow(his, async (request) => { await send(request); throw new Error('weg') })).rejects.toThrow('weg')
    await both()
    expect([await names(his), await names(hers)]).toEqual([['Offline'], ['Offline']])
  })

  it('verliert keine Änderung, die während des Abgleichs passiert', async () => {
    await his.beans.add(bean('1', 'Vorher'))
    await syncNow(his, async (request) => {
      const response = await send(request)
      if (requests.length === 1) await his.beans.put(bean('1', 'Währenddessen'))
      return response
    })
    await both()
    expect([await names(his), await names(hers)]).toEqual([['Währenddessen'], ['Währenddessen']])
  })

  it('füllt einen neuen Speicher in Home Assistant wieder auf', async () => {
    await his.beans.add(bean('1', 'Bleibt'))
    await both()
    file = join(folder, 'neu.db')
    await both()
    expect([await names(his), await names(hers)]).toEqual([['Bleibt'], ['Bleibt']])
    file = join(folder, 'noch-einer.db')
    await syncNow(hers, send)
    expect(requests.at(-1)!.changes).toHaveLength(1)
  })

  it('ignoriert unbrauchbare Einträge und verwirft Antworten nach dem Trennen', async () => {
    await send({ instance: null, since: 0, changes: [
      { table: 'beans', row: { id: 'kaputt', updatedAt: 1 } },
      { table: 'zukunft', row: { id: 'x', updatedAt: 1 } },
      { table: 'beans', row: bean('gut', 'Gut') },
    ] })
    await syncNow(his, send)
    expect(await names(his)).toEqual(['Gut'])

    await syncNow(hers, async (request) => {
      const response = await send(request)
      await hers.sync.delete('state')
      return response
    })
    expect(await names(hers)).toEqual([])
    expect(await hers.sync.count()).toBe(0)
  })
})

describe('Zugang', () => {
  it('räumt Adressen auf und lehnt http ab', () => {
    expect(normalizeUrl(' abc.ui.nabu.casa/lovelace/0 ')).toBe('https://abc.ui.nabu.casa')
    expect(normalizeUrl('https://ha.example.ts.net:8443/')).toBe('https://ha.example.ts.net:8443')
    for (const text of ['', 'http://homeassistant.local:8123', 'https://', 'ftp://x']) expect(normalizeUrl(text)).toBeNull()
  })
  it('verpackt Einladungen und erkennt sie auch in einer Nachricht', () => {
    const access = { url: 'https://abc.ts.net', key: 'a-b_c/ü'.replace('ü', 'u') }
    expect(decodeAccess(encodeAccess(access))).toEqual(access)
    expect(decodeAccess(`Hier: ${encodeAccess(access)} bis gleich`)).toEqual(access)
    for (const text of ['', 'bruehbuch:', 'bruehbuch:%%%', 'bruehbuch:YWJj', 'https://abc.ts.net']) expect(decodeAccess(text)).toBeNull()
  })
})
