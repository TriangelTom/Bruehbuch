import { useLiveQuery } from 'dexie-react-hooks'
import { Bean as BeanIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { db } from '../db/db'

/** Macht aus gespeicherten Bilddaten eine Adresse für <img> und gibt den Speicher wieder frei. */
export function useBlobUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob?.size) {
      setUrl(null)
      return
    }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return url
}

export function usePhoto(photoId: string | null | undefined): string | null {
  const photo = useLiveQuery(() => (photoId ? db.photos.get(photoId) : undefined), [photoId])
  return useBlobUrl(photoId ? photo?.blob : null)
}

export function BeanThumb({ photoId }: { photoId: string | null }) {
  const url = usePhoto(photoId)
  return url ? (
    <img src={url} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
  ) : (
    <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-surface text-muted">
      <BeanIcon size={26} aria-hidden />
    </span>
  )
}
