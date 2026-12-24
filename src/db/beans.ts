import { newId } from '../lib/id'
import { db } from './db'
import type { Bean } from './types'

export type BeanInput = Pick<
  Bean,
  'name' | 'roaster' | 'origin' | 'roastLevel' | 'roastDate' | 'packageGrams' | 'notes'
>

/** undefined: Foto bleibt, null: Foto entfernen, Blob: neues Foto. */
export type PhotoChange = Blob | null | undefined

/** Speichert eine neue oder vorhandene Bohne samt Foto. Entweder klappt alles oder nichts. */
export async function saveBean(id: string | null, input: BeanInput, photo?: PhotoChange): Promise<string> {
  return db.transaction('rw', db.beans, db.photos, async () => {
    const now = Date.now()
    const existing = id ? await db.beans.get(id) : undefined
    let photoId = existing?.photoId ?? null

    if (photo !== undefined) {
      if (photoId) await removePhoto(photoId, now)
      photoId = null
      if (photo) {
        photoId = newId()
        await db.photos.add({ id: photoId, blob: photo, createdAt: now, updatedAt: now, deletedAt: null })
      }
    }

    const bean: Bean = {
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      deletedAt: null,
      archivedAt: existing?.archivedAt ?? null,
      ...input,
      photoId,
      updatedAt: now,
    }
    await db.beans.put(bean)
    return bean.id
  })
}

export async function setArchived(id: string, archived: boolean) {
  const now = Date.now()
  await db.beans.update(id, { archivedAt: archived ? now : null, updatedAt: now })
}

/** Löscht eine Bohne mit Foto, Bezügen und bestem Setup. */
export async function deleteBean(id: string) {
  await db.transaction('rw', db.beans, db.photos, db.brews, db.pins, async () => {
    const now = Date.now()
    const deleted = { deletedAt: now, updatedAt: now }
    const bean = await db.beans.get(id)
    if (!bean) return
    if (bean.photoId) await removePhoto(bean.photoId, now)
    await db.brews.filter((brew) => brew.beanId === id).modify(deleted)
    await db.pins.where('beanId').equals(id).modify(deleted)
    await db.beans.update(id, { ...deleted, photoId: null })
  })
}

/** Die Bilddaten verschwinden sofort, nur der Löschvermerk bleibt. */
async function removePhoto(id: string, now: number) {
  await db.photos.update(id, { blob: new Blob(), deletedAt: now, updatedAt: now })
}

export async function listBeans(archived: boolean): Promise<Bean[]> {
  const beans = await db.beans.filter((bean) => !bean.deletedAt && Boolean(bean.archivedAt) === archived).toArray()
  return beans.sort((a, b) => b.createdAt - a.createdAt)
}

/** null, wenn es die Bohne nicht (mehr) gibt. */
export async function getBean(id: string): Promise<Bean | null> {
  const bean = await db.beans.get(id)
  return bean && !bean.deletedAt ? bean : null
}
