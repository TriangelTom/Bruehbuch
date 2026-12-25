import { useLiveQuery } from 'dexie-react-hooks'
import { Archive, ArchiveRestore, History, Pencil, Plus } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { usePhoto } from '../components/BeanPhoto'
import { BrewRow } from '../components/brew'
import { ShareButton } from '../components/ShareButton'
import { BackHeader, buttonStyles, ConfirmDelete, EmptyState } from '../components/ui'
import { deleteBean, getBean, setArchived } from '../db/beans'
import { listSharedBrews } from '../db/brews'
import { createBeanShare } from '../db/share'
import { formatDate, roastAge } from '../lib/date'
import { ROAST_LABELS } from '../lib/labels'
import { formatNumber } from '../lib/number'

export function BeanDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const bean = await getBean(id)
    return { bean, shared: await listSharedBrews(id), share: bean && (await createBeanShare(bean)) }
  }, [id])
  const bean = data?.bean
  const photoUrl = usePhoto(bean?.photoId)

  if (data === undefined) return <BackHeader to="/bohnen" title="" />
  if (!bean) {
    return (
      <>
        <BackHeader to="/bohnen" title="Bohne" />
        <EmptyState title="Nicht gefunden">Diese Bohne gibt es nicht mehr.</EmptyState>
      </>
    )
  }

  const { shared, share } = data
  const facts = [
    ['Rösterei', bean.roaster],
    ['Herkunft', bean.origin],
    ['Röstgrad', bean.roastLevel && ROAST_LABELS[bean.roastLevel]],
    ['Röstdatum', bean.roastDate && formatDate(bean.roastDate)],
    ['Packung', bean.packageGrams && `${formatNumber(bean.packageGrams)} g`],
  ].filter(([, value]) => value)

  return (
    <>
      <BackHeader
        to="/bohnen"
        title={bean.name}
        action={
          <Link
            to={`/bohnen/${bean.id}/bearbeiten`}
            aria-label="Bearbeiten"
            className="-mr-3 grid size-12 shrink-0 place-items-center rounded-full text-muted active:bg-surface"
          >
            <Pencil size={22} aria-hidden />
          </Link>
        }
      />

      {photoUrl && (
        <img src={photoUrl} alt={`Foto von ${bean.name}`} className="mb-6 max-h-80 w-full rounded-2xl object-cover" />
      )}
      {bean.archivedAt && <p className="mb-2 text-muted">Archiviert</p>}
      {bean.roastDate && <p className="mb-6 text-xl font-medium">{roastAge(bean.roastDate)}</p>}

      {facts.length > 0 && (
        <dl className="mb-8 divide-y divide-line">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6 py-3">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 text-right break-words">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {bean.notes && <p className="mb-8 break-words whitespace-pre-wrap">{bean.notes}</p>}

      {shared.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-1 text-lg font-semibold">Mit dir geteilt</h2>
          <ul className="-mx-3">
            {shared.map((entry) => (
              <li key={entry.brew.id}>
                <BrewRow entry={entry} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="space-y-2">
        {!bean.archivedAt && (
          <Link to={`/bezug/neu?bohne=${bean.id}`} className={buttonStyles.primary}>
            <Plus size={20} aria-hidden />
            Neuer Bezug
          </Link>
        )}
        <Link to={`/verlauf?bohne=${bean.id}`} className={buttonStyles.secondary}>
          <History size={20} aria-hidden />
          Bezüge ansehen
        </Link>
        {share && (
          <ShareButton label={share.brews.length > 0 ? 'Bohne mit bestem Setup teilen' : 'Bohne teilen'} share={share} />
        )}
        <button
          type="button"
          className={buttonStyles.secondary}
          onClick={() => void setArchived(bean.id, !bean.archivedAt)}
        >
          {bean.archivedAt ? <ArchiveRestore size={20} aria-hidden /> : <Archive size={20} aria-hidden />}
          {bean.archivedAt ? 'Aus dem Archiv holen' : 'Packung leer, archivieren'}
        </button>
        <ConfirmDelete
          label="Bohne löschen"
          question="Bohne und alle ihre Bezüge löschen? Das lässt sich nicht rückgängig machen."
          onConfirm={async () => {
            await deleteBean(bean.id)
            navigate('/bohnen', { replace: true })
          }}
        />
      </div>
    </>
  )
}
