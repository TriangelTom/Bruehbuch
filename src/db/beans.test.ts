import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { type BeanInput, deleteBean, getBean, listBeans, saveBean, setArchived } from './beans'
import { db } from './db'
import type { Brew } from './types'

const input: BeanInput = {
  name: 'Hausmischung',
  roaster: 'Rösterei Nord',
  origin: 'Brasilien',
  roastLevel: 'medium',
  roastDate: '2026-12-10',
  packageGrams: 250,
  notes: '',
}
const photo = (text: string) => new Blob([text], { type: 'image/jpeg' })

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('Bohnen', () => {
  it('speichert und ändert eine Bohne, ohne sie zu verdoppeln', async () => {
    const id = await saveBean(null, input)
    const created = (await getBean(id))!.createdAt
    expect(await saveBean(id, { ...input, name: 'Neu' })).toBe(id)
    expect(await getBean(id)).toMatchObject({ name: 'Neu', packageGrams: 250, createdAt: created })
    expect(await listBeans(false)).toHaveLength(1)
  })

  it('behält, ersetzt und entfernt das Foto', async () => {
    const id = await saveBean(null, input, photo('eins'))
    const first = (await getBean(id))!.photoId!
    expect(await (await db.photos.get(first))!.blob.text()).toBe('eins')

    await saveBean(id, input)
    expect((await getBean(id))!.photoId).toBe(first)

    await saveBean(id, input, photo('zwei'))
    const second = (await getBean(id))!.photoId!
    expect(second).not.toBe(first)
    expect((await db.photos.get(first))!.blob.size).toBe(0)

    await saveBean(id, input, null)
    expect((await getBean(id))!.photoId).toBeNull()
    expect((await db.photos.get(second))!.deletedAt).not.toBeNull()
  })

  it('archiviert, bleibt beim Bearbeiten archiviert und lässt sich zurückholen', async () => {
    const id = await saveBean(null, input)
    await setArchived(id, true)
    await saveBean(id, { ...input, notes: 'war gut' })
    expect(await listBeans(false)).toHaveLength(0)
    expect(await listBeans(true)).toHaveLength(1)
    await setArchived(id, false)
    expect(await listBeans(false)).toHaveLength(1)
  })

  it('löscht nur die gewählte Bohne und deren Bezüge', async () => {
    const id = await saveBean(null, input, photo('eins'))
    const other = await saveBean(null, input)
    await db.brews.bulkAdd([
      { id: 'a', beanId: id, method: 'espresso', brewedAt: 1, deletedAt: null } as Brew,
      { id: 'b', beanId: other, method: 'espresso', brewedAt: 2, deletedAt: null } as Brew,
    ])
    await deleteBean(id)
    expect(await getBean(id)).toBeNull()
    expect((await listBeans(false)).map((bean) => bean.id)).toEqual([other])
    expect((await db.brews.get('a'))!.deletedAt).not.toBeNull()
    expect((await db.brews.get('b'))!.deletedAt).toBeNull()
  })
})
