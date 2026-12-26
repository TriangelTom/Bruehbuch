import { newId } from '../lib/id'
import { formatNumber } from '../lib/number'
import { normalize } from '../lib/recipe'
import { type Share, type SharedBrew, shortId } from '../lib/share'
import { listBeans } from './beans'
import { getSetup } from './brews'
import { db } from './db'
import type { Bean, Brew, Grinder } from './types'

// Aus der ID beim Absender abgeleitet: Zweimal öffnen legt nichts doppelt an, auch nicht auf zwei
// abgeglichenen Handys.
const PREFIX = 'shared-'
const sourceId = (id: string) => shortId(id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id)

/** Stellt eine Bohne mit den angegebenen Bezügen zum Verschicken zusammen. */
export async function createShare(bean: Bean, brews: Brew[]): Promise<Share> {
  const { settings, grinder } = await getSetup()
  return {
    bean: {
      id: sourceId(bean.id), name: bean.name, roaster: bean.roaster, origin: bean.origin, roastLevel: bean.roastLevel,
    },
    brews: await Promise.all(
      brews.map(async (brew): Promise<SharedBrew> => {
        const { method, grind, doseGrams, outGrams, seconds, temperatureC, temperatureLevel } = brew
        const { bloom, pours, rating, taste, notes } = brew
        const { name, min, max, finerIs } = (await db.grinders.get(brew.grinderId)) ?? grinder
        return {
          id: sourceId(brew.id), method, grind, doseGrams, outGrams, seconds, temperatureC, temperatureLevel,
          bloom, pours, rating, taste, notes, grinder: { name, min, max, finerIs }, machine: settings.machine.name,
        }
      }),
    ),
  }
}

/** Eine Bohne wird mit ihren angepinnten besten Setups geteilt. */
export async function createBeanShare(bean: Bean): Promise<Share> {
  const pins = await db.pins.filter((pin) => pin.beanId === bean.id && !pin.deletedAt).toArray()
  const brews = await db.brews.bulkGet(pins.map((pin) => pin.brewId))
  return createShare(bean, brews.filter((brew): brew is Brew => Boolean(brew && !brew.deletedAt)))
}

export interface IncomingBrew {
  brew: SharedBrew
  /** null: gleiche Mühle, der Wert gilt direkt. Sonst der eigene Startwert, weil Skalen nicht vergleichbar sind. */
  ownGrind: number | null
}

export interface Incoming {
  bean: Share['bean']
  /** Nur Bezüge, die es hier noch nicht gibt. */
  brews: IncomingBrew[]
  /** Gesetzt, wenn schon alles da ist. */
  knownBeanId: string | null
  /** Eigene Bohne, die vermutlich dieselbe ist. */
  match: string | null
  beans: Bean[]
  grinder: Grinder
}

function isSameGrinder(grinder: Grinder, other: SharedBrew['grinder']): boolean {
  return (
    normalize(grinder.name).trim() === normalize(other.name).trim() &&
    grinder.min === other.min &&
    grinder.max === other.max &&
    grinder.finerIs === other.finerIs
  )
}

/** Vergleicht etwas Geteiltes mit den eigenen Daten. Ändert noch nichts. */
export async function inspectShare(share: Share): Promise<Incoming> {
  const { settings, grinder } = await getSetup()
  const beans = await listBeans(false)

  const brews: IncomingBrew[] = []
  let knownBeanId: string | null = null
  for (const brew of share.brews) {
    const found = await findBrew(brew.id)
    if (found) {
      knownBeanId = found.beanId
      continue
    }
    brews.push({
      brew: brew.machine === settings.machine.name ? brew : { ...brew, temperatureLevel: null },
      ownGrind: isSameGrinder(grinder, brew.grinder) ? null : grinder.byMethod[brew.method].start,
    })
  }
  if (share.brews.length === 0) knownBeanId = (await findBean(share.bean.id))?.id ?? null

  const same = (a: string, b: string) => normalize(a).trim() === normalize(b).trim()
  const match =
    beans.find((bean) => sourceId(bean.id) === share.bean.id) ??
    beans.find((bean) => same(bean.name, share.bean.name) && same(bean.roaster, share.bean.roaster)) ??
    // Oft hat eine Seite die Rösterei einfach nicht eingetragen.
    beans.find((bean) => same(bean.name, share.bean.name) && (!bean.roaster || !share.bean.roaster))
  return {
    bean: share.bean,
    brews,
    knownBeanId: brews.length === 0 ? knownBeanId : null,
    match: match?.id ?? null,
    beans,
    grinder,
  }
}

/** Sucht nach dem Anfang der ID: unter der des Absenders (eigenes oder abgeglichenes) und unter der, die beim Übernehmen entsteht. */
async function findBean(id: string): Promise<Bean | undefined> {
  return db.beans.where('id').startsWithAnyOf(id, PREFIX + id).filter((bean) => !bean.deletedAt).first()
}
async function findBrew(id: string): Promise<Brew | undefined> {
  return db.brews.where('id').startsWithAnyOf(id, PREFIX + id).filter((brew) => !brew.deletedAt).first()
}

/**
 * Ergänzt Geteiltes und gibt die Bohne zurück. Vorhandene Bohnen, Bezüge und beste Setups bleiben unverändert.
 * `beanId` null legt die Bohne neu an, `grinds` enthält den eigenen Mahlgrad je Bezug bei einer anderen Mühle.
 */
export async function importShare(
  { bean, brews, grinder }: Incoming,
  beanId: string | null,
  grinds: Record<string, number> = {},
): Promise<string> {
  return db.transaction('rw', db.beans, db.brews, async () => {
    const now = Date.now()
    const base = { createdAt: now, updatedAt: now, deletedAt: null }
    let targetId = beanId
    if (!targetId) {
      targetId = (await findBean(bean.id)) ? newId() : PREFIX + bean.id
      await db.beans.put({
        ...bean, ...base, id: targetId, roastDate: null, packageGrams: null, photoId: null, notes: '', archivedAt: null,
      })
    }
    for (const { brew, ownGrind } of brews) {
      if (await findBrew(brew.id)) continue
      const { grinder: source, machine: _machine, ...values } = brew
      const original = `Original: Mahlgrad ${formatNumber(brew.grind)} auf ${source.name || 'einer anderen Mühle'}`
      await db.brews.put({
        ...values,
        ...base,
        id: PREFIX + brew.id,
        beanId: targetId,
        grinderId: grinder.id,
        brewedAt: now,
        grind: ownGrind === null ? brew.grind : (grinds[brew.id] ?? ownGrind),
        notes: ownGrind === null ? brew.notes : [brew.notes, original].filter(Boolean).join('\n'),
        person: null,
        shared: true,
      })
    }
    return targetId
  })
}
