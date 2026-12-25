import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Pin, PinOff } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { AdviceCard, RatingChoice, SetupValues, TasteChoice } from '../components/brew'
import { BackHeader, buttonStyles, ConfirmDelete, EmptyState } from '../components/ui'
import { adviceFor, deleteBrew, getBrew, isPinned, pinBrew, rateBrew, unpinBrew } from '../db/brews'
import { db } from '../db/db'
import { formatMoment } from '../lib/date'
import { METHOD_LABELS } from '../lib/labels'
import { formatNumber, formatSeconds } from '../lib/number'

export function BrewDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const brew = await getBrew(id)
    if (!brew) return null
    return {
      brew,
      bean: await db.beans.get(brew.beanId),
      grinder: await db.grinders.get(brew.grinderId),
      pinned: await isPinned(id),
      advice: await adviceFor(brew),
    }
  }, [id])

  if (data === undefined) return <BackHeader to="/verlauf" title="" />
  if (data === null) {
    return (
      <>
        <BackHeader to="/verlauf" title="Bezug" />
        <EmptyState title="Nicht gefunden">Diesen Bezug gibt es nicht mehr.</EmptyState>
      </>
    )
  }

  const { brew, bean, grinder, pinned, advice } = data
  return (
    <>
      <BackHeader
        to="/verlauf"
        title={bean?.name ?? 'Bezug'}
        action={
          <Link
            to={`/bezug/${brew.id}/bearbeiten`}
            aria-label="Bearbeiten"
            className="-mr-3 grid size-12 shrink-0 place-items-center rounded-full text-muted active:bg-surface"
          >
            <Pencil size={22} aria-hidden />
          </Link>
        }
      />
      <p className="-mt-6 mb-6 text-muted">
        {[METHOD_LABELS[brew.method], formatMoment(brew.brewedAt), brew.person].filter(Boolean).join(' · ')}
      </p>

      <div className="mb-8">
        <SetupValues brew={brew} />
      </div>

      {(brew.bloom || brew.pours.length > 0) && (
        <ol className="mb-8 divide-y divide-line">
          {brew.bloom && (
            <li className="flex justify-between py-3">
              <span>Blooming</span>
              <span className="tabular-nums">
                {formatNumber(brew.bloom.waterGrams)} g, {brew.bloom.seconds} s
              </span>
            </li>
          )}
          {brew.pours.map((pour, index) => (
            <li key={index} className="flex justify-between py-3">
              <span>Aufguss bei {formatSeconds(pour.atSeconds)}</span>
              <span className="tabular-nums">bis {formatNumber(pour.totalWaterGrams)} g</span>
            </li>
          ))}
        </ol>
      )}

      <div className="mb-8 space-y-6">
        <TasteChoice value={brew.taste} onChange={(taste) => void rateBrew(brew.id, { taste })} />
        {advice ? (
          <AdviceCard advice={advice} brewId={brew.id} />
        ) : (
          <p className="text-muted">Wähle den Geschmack, dann bekommst du einen Vorschlag für den nächsten Bezug.</p>
        )}
        <RatingChoice value={brew.rating} onChange={(rating) => void rateBrew(brew.id, { rating })} />
      </div>
      {brew.notes && <p className="mb-8 break-words whitespace-pre-wrap">{brew.notes}</p>}

      <div className="space-y-2">
        <button
          type="button"
          className={pinned || advice?.change ? buttonStyles.secondary : buttonStyles.primary}
          onClick={() => void (pinned ? unpinBrew(brew.id) : pinBrew(brew))}
        >
          {pinned ? <PinOff size={20} aria-hidden /> : <Pin size={20} aria-hidden />}
          {pinned ? 'Vom besten Setup lösen' : 'Als bestes Setup anpinnen'}
        </button>
        <Link to={`/bezug/neu?von=${brew.id}`} className={buttonStyles.secondary}>
          Nochmal so
        </Link>
        <Link to={`/rezepte/neu?bezug=${brew.id}`} className={buttonStyles.secondary}>
          Als Rezept speichern
        </Link>
        <ConfirmDelete
          label="Bezug löschen"
          question="Diesen Bezug löschen? Das lässt sich nicht rückgängig machen."
          onConfirm={async () => {
            await deleteBrew(brew.id)
            navigate('/verlauf', { replace: true })
          }}
        />
      </div>
      {grinder && <p className="mt-6 text-center text-sm text-muted">Mühle: {grinder.name}</p>}
    </>
  )
}
