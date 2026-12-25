import Dexie from 'dexie'
import { type BrewInput, prefill } from '../lib/brew'
import { type Advice, getAdvice } from '../lib/dialIn'
import { newId } from '../lib/id'
import { listBeans } from './beans'
import { db } from './db'
import { SETTINGS_ID } from './defaults'
import type { Bean, Brew, Grinder, Method, Pin, Settings } from './types'

export async function getSetup(): Promise<{ settings: Settings; grinder: Grinder }> {
  const settings = await db.settings.get(SETTINGS_ID)
  const grinder = settings && (await db.grinders.get(settings.defaultGrinderId))
  if (!settings || !grinder) throw new Error('Einstellungen fehlen')
  return { settings, grinder }
}

/** Vorschlag der Einstellhilfe, mit der Mühle des Bezugs und den aktuellen Zielwerten. */
export async function adviceFor(brew: Brew): Promise<Advice | null> {
  const { settings, grinder } = await getSetup()
  return getAdvice(brew, {
    target: settings.targets[brew.method],
    grinder: (await db.grinders.get(brew.grinderId)) ?? grinder,
    kettleTemperatures: settings.kettleTemperatures,
  })
}

/** Neue Bezüge bekommen aktuelle Zeit, Mühle und Person, bearbeitete behalten ihre. */
export async function saveBrew(id: string | null, input: BrewInput, person: string | null = null): Promise<string> {
  const { grinder } = await getSetup()
  return db.transaction('rw', db.brews, db.pins, async () => {
    const now = Date.now()
    const existing = id ? await db.brews.get(id) : undefined
    // Gehört der Bezug jetzt zu einer anderen Bohne oder Methode, passt der alte Pin nicht mehr.
    if (existing && (existing.beanId !== input.beanId || existing.method !== input.method)) {
      await unpinBrew(existing.id, now)
    }
    const brew: Brew = {
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      brewedAt: existing?.brewedAt ?? now,
      grinderId: existing?.grinderId ?? grinder.id,
      person: existing ? existing.person : person,
      deletedAt: null,
      ...input,
      pours: [...input.pours].sort((a, b) => a.atSeconds - b.atSeconds),
      updatedAt: now,
    }
    await db.brews.put(brew)
    return brew.id
  })
}

/** Bewertung und Geschmack lassen sich nach dem ersten Schluck nachtragen. */
export async function rateBrew(id: string, changes: Partial<Pick<Brew, 'rating' | 'taste'>>) {
  await db.brews.update(id, { ...changes, updatedAt: Date.now() })
}

export async function deleteBrew(id: string) {
  await db.transaction('rw', db.brews, db.pins, async () => {
    const now = Date.now()
    await db.brews.update(id, { deletedAt: now, updatedAt: now })
    await unpinBrew(id, now)
  })
}

export async function getBrew(id: string): Promise<Brew | null> {
  const brew = await db.brews.get(id)
  return brew && !brew.deletedAt ? brew : null
}

export async function getLastBrew(beanId: string, method: Method): Promise<Brew | undefined> {
  return db.brews
    .where('[beanId+method+brewedAt]')
    .between([beanId, method, Dexie.minKey], [beanId, method, Dexie.maxKey])
    .reverse()
    .filter((brew) => !brew.deletedAt)
    .first()
}

export async function getPrefill(beanId: string, method: Method): Promise<BrewInput> {
  const { settings, grinder } = await getSetup()
  return prefill(beanId, method, await getLastBrew(beanId, method), settings, grinder)
}

export const pinId = (beanId: string, method: Method) => `${beanId}:${method}`

/** Pinnt einen Bezug als bestes Setup an. Ein vorheriger Pin derselben Bohne und Methode wird ersetzt. */
export async function pinBrew(brew: Brew) {
  await db.transaction('rw', db.pins, async () => {
    const id = pinId(brew.beanId, brew.method)
    const now = Date.now()
    const existing = await db.pins.get(id)
    await db.pins.put({
      id,
      beanId: brew.beanId,
      method: brew.method,
      brewId: brew.id,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    })
  })
}

export async function unpinBrew(brewId: string, now = Date.now()) {
  await db.pins.filter((pin) => pin.brewId === brewId && !pin.deletedAt).modify({ deletedAt: now, updatedAt: now })
}

export async function isPinned(brewId: string): Promise<boolean> {
  return (await db.pins.filter((pin) => pin.brewId === brewId && !pin.deletedAt).count()) > 0
}

export interface BrewWithBean {
  brew: Brew
  bean: Bean
  pinned: boolean
}

async function withBeans(brews: Brew[]): Promise<BrewWithBean[]> {
  const beans = new Map((await db.beans.toArray()).map((bean) => [bean.id, bean]))
  const pinned = new Set((await db.pins.filter((pin) => !pin.deletedAt).toArray()).map((pin) => pin.brewId))
  return brews.flatMap((brew) => {
    const bean = beans.get(brew.beanId)
    return bean ? [{ brew, bean, pinned: pinned.has(brew.id) }] : []
  })
}

/** Neueste zuerst, optional nur eine Bohne oder Methode. */
export async function listBrews(filter: { beanId?: string; method?: Method } = {}): Promise<BrewWithBean[]> {
  const brews = await db.brews
    .orderBy('brewedAt')
    .reverse()
    .filter(
      (brew) =>
        !brew.deletedAt &&
        (!filter.beanId || brew.beanId === filter.beanId) &&
        (!filter.method || brew.method === filter.method),
    )
    .toArray()
  return withBeans(brews)
}

/** Alle besten Setups nicht archivierter Bohnen. Die zuletzt benutzte Bohne steht oben. */
export async function getHome() {
  const beans = await listBeans(false)
  const latest = await db.brews.orderBy('brewedAt').reverse().filter((brew) => !brew.deletedAt).first()
  const activeIds = new Set(beans.map((bean) => bean.id))
  const pins: Pin[] = await db.pins.filter((pin) => !pin.deletedAt && activeIds.has(pin.beanId)).toArray()
  const pinnedBrews = (await db.brews.bulkGet(pins.map((pin) => pin.brewId))).filter(
    (brew): brew is Brew => Boolean(brew && !brew.deletedAt),
  )
  const isCurrent = (brew: Brew) => Number(brew.beanId === latest?.beanId)
  pinnedBrews.sort((a, b) => isCurrent(b) - isCurrent(a) || b.brewedAt - a.brewedAt)
  return {
    hasBeans: beans.length > 0,
    best: await withBeans(pinnedBrews),
    advice: latest ? await adviceFor(latest) : null,
    last: latest ? ((await withBeans([latest]))[0] ?? null) : null,
  }
}

/** Womit das Formular startet, wenn nichts vorgegeben ist: wie beim letzten Bezug. */
export async function getDefaultChoice(): Promise<{ beanId: string; method: Method } | null> {
  const beans = await listBeans(false)
  if (beans.length === 0) return null
  const activeIds = new Set(beans.map((bean) => bean.id))
  const latest = await db.brews
    .orderBy('brewedAt')
    .reverse()
    .filter((brew) => !brew.deletedAt && activeIds.has(brew.beanId))
    .first()
  return { beanId: latest?.beanId ?? beans[0].id, method: latest?.method ?? 'espresso' }
}
