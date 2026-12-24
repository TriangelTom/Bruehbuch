import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, X } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useBlobUrl, usePhoto } from '../components/BeanPhoto'
import { BackHeader, buttonStyles, Choice, EmptyState, TextInput } from '../components/ui'
import { getBean, type PhotoChange, saveBean } from '../db/beans'
import type { Bean, RoastLevel } from '../db/types'
import { todayIso } from '../lib/date'
import { shrinkPhoto } from '../lib/image'
import { ROAST_LABELS } from '../lib/labels'
import { formatNumber, parseNumber } from '../lib/number'

export function BeanFormPage() {
  const { id } = useParams()
  const bean = useLiveQuery(async () => (id ? await getBean(id) : 'new'), [id])

  if (bean === undefined) return null
  if (bean === null) {
    return (
      <>
        <BackHeader to="/bohnen" title="Bohne" />
        <EmptyState title="Nicht gefunden">Diese Bohne gibt es nicht mehr.</EmptyState>
      </>
    )
  }
  return bean === 'new' ? <BeanForm key="new" bean={null} /> : <BeanForm key={bean.id} bean={bean} />
}

function BeanForm({ bean }: { bean: Bean | null }) {
  const navigate = useNavigate()
  const [name, setName] = useState(bean?.name ?? '')
  const [roaster, setRoaster] = useState(bean?.roaster ?? '')
  const [origin, setOrigin] = useState(bean?.origin ?? '')
  const [roastLevel, setRoastLevel] = useState<RoastLevel | 'unknown'>(bean?.roastLevel ?? 'unknown')
  const [roastDate, setRoastDate] = useState(bean?.roastDate ?? '')
  const [grams, setGrams] = useState(bean?.packageGrams ? formatNumber(bean.packageGrams) : '')
  const [notes, setNotes] = useState(bean?.notes ?? '')
  const [photo, setPhoto] = useState<PhotoChange>(undefined)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const parsedGrams = parseNumber(grams)
  const nameError = name.trim() ? '' : 'Bitte gib einen Namen ein.'
  const gramsError = grams.trim() && !parsedGrams ? 'Bitte gib eine Zahl ein, zum Beispiel 250.' : ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (nameError || gramsError || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const id = await saveBean(
        bean?.id ?? null,
        {
          name: name.trim(),
          roaster: roaster.trim(),
          origin: origin.trim(),
          roastLevel: roastLevel === 'unknown' ? null : roastLevel,
          roastDate: roastDate || null,
          packageGrams: parsedGrams,
          notes: notes.trim(),
        },
        photo,
      )
      navigate(`/bohnen/${id}`, { replace: true })
    } catch {
      setSaveError('Speichern hat nicht geklappt. Vielleicht ist der Speicher auf dem Handy voll.')
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <BackHeader to={bean ? `/bohnen/${bean.id}` : '/bohnen'} title={bean ? 'Bohne bearbeiten' : 'Neue Bohne'} />
      <div className="space-y-6">
        <TextInput label="Name" value={name} onChange={setName} error={tried ? nameError : ''} />
        <TextInput label="Rösterei" value={roaster} onChange={setRoaster} />
        <PhotoField savedPhotoId={bean?.photoId ?? null} change={photo} onChange={setPhoto} />
        <TextInput label="Röstdatum" type="date" max={todayIso()} value={roastDate} onChange={setRoastDate} />
        <Choice
          label="Röstgrad"
          value={roastLevel}
          onChange={setRoastLevel}
          options={[
            { value: 'light', label: ROAST_LABELS.light },
            { value: 'medium', label: ROAST_LABELS.medium },
            { value: 'dark', label: ROAST_LABELS.dark },
            { value: 'unknown', label: 'Unbekannt' },
          ]}
        />
        <TextInput label="Herkunft" value={origin} onChange={setOrigin} />
        <TextInput
          label="Packungsgröße in Gramm"
          inputMode="decimal"
          value={grams}
          onChange={setGrams}
          error={tried ? gramsError : ''}
        />
        <TextInput label="Notizen" multiline value={notes} onChange={setNotes} />
      </div>

      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-lg px-5 py-3">
          {saveError && (
            <p role="alert" className="mb-2 text-sm text-danger">
              {saveError}
            </p>
          )}
          <button type="submit" className={buttonStyles.primary} disabled={saving}>
            {saving ? 'Speichert …' : 'Speichern'}
          </button>
        </div>
      </div>
    </form>
  )
}

interface PhotoFieldProps {
  savedPhotoId: string | null
  change: PhotoChange
  onChange: (change: PhotoChange) => void
}

function PhotoField({ savedPhotoId, change, onChange }: PhotoFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  const savedUrl = usePhoto(savedPhotoId)
  const newUrl = useBlobUrl(change)
  const url = change === undefined ? savedUrl : newUrl

  async function pick(file: File | undefined) {
    if (!file) return
    setState('busy')
    try {
      onChange(await shrinkPhoto(file))
      setState('idle')
    } catch {
      setState('failed')
    }
  }

  return (
    <div>
      <p className="mb-1.5">Foto</p>
      {/* Ohne „capture" bietet das iPhone Kamera und Mediathek zur Auswahl an. */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Foto auswählen"
        className="hidden"
        onChange={(event) => {
          void pick(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {url && <img src={url} alt="Vorschau" className="mb-2 max-h-64 w-full rounded-2xl object-cover" />}
      <div className="flex gap-2">
        <button
          type="button"
          className={buttonStyles.secondary}
          disabled={state === 'busy'}
          onClick={() => input.current?.click()}
        >
          <Camera size={20} aria-hidden />
          {state === 'busy' ? 'Lädt …' : url ? 'Foto ändern' : 'Foto hinzufügen'}
        </button>
        {url && (
          <button
            type="button"
            aria-label="Foto entfernen"
            className="grid size-14 shrink-0 place-items-center rounded-xl bg-surface active:bg-line"
            onClick={() => onChange(savedPhotoId ? null : undefined)}
          >
            <X size={20} aria-hidden />
          </button>
        )}
      </div>
      {state === 'failed' && (
        <p role="alert" className="mt-1.5 text-sm text-danger">
          Dieses Bild konnte nicht gelesen werden. Versuch ein anderes.
        </p>
      )}
    </div>
  )
}
