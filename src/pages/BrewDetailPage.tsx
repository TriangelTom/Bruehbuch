import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Pin, PinOff } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { AdviceCard, PourList, RatingChoice, SetupValues, Stars, TasteChoice } from '../components/brew'
import { ShareButton } from '../components/ShareButton'
import { BackHeader, buttonStyles, ConfirmDelete, EmptyState } from '../components/ui'
import { adviceFor, deleteBrew, getBrew, isPinned, pinBrew, rateBrew, unpinBrew } from '../db/brews'
import { db } from '../db/db'
import { createShare } from '../db/share'
import { formatMoment } from '../lib/date'
import { METHOD_LABELS, TASTE_LABELS } from '../lib/labels'

export function BrewDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const brew = await getBrew(id)
    if (!brew) return null
    const bean = await db.beans.get(brew.beanId)
    return {
      brew,
      bean,
      share: bean ? await createShare(bean, [brew]) : null,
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

  const { brew, bean, share, grinder, pinned, advice } = data
  const back = brew.shared ? `/bohnen/${brew.beanId}` : '/verlauf'
  return (
    <>
      <BackHeader
        to={back}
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
        {[METHOD_LABELS[brew.method], brew.shared ? 'Mit dir geteilt' : formatMoment(brew.brewedAt), brew.person].filter(Boolean).join(' · ')}
      </p>

      <div className="mb-8">
        <SetupValues brew={brew} />
      </div>

      <div className="mb-8">
        <PourList brew={brew} />
      </div>

      {brew.shared ? (
        <p className="mb-8 flex items-center gap-3 text-muted">
          {brew.taste && TASTE_LABELS[brew.taste]}
          {brew.rating !== null && <Stars value={brew.rating} />}
        </p>
      ) : (
        <div className="mb-8 space-y-6">
          <TasteChoice value={brew.taste} onChange={(taste) => void rateBrew(brew.id, { taste })} />
          {advice ? (
            <AdviceCard advice={advice} brewId={brew.id} />
          ) : (
            <p className="text-muted">Wähle den Geschmack, dann bekommst du einen Vorschlag für den nächsten Bezug.</p>
          )}
          <RatingChoice value={brew.rating} onChange={(rating) => void rateBrew(brew.id, { rating })} />
        </div>
      )}
      {brew.notes && <p className="mb-8 break-words whitespace-pre-wrap">{brew.notes}</p>}

      <div className="space-y-2">
        {brew.shared && (
          <Link to={`/bezug/neu?von=${brew.id}`} className={buttonStyles.primary}>
            Mit diesen Werten starten
          </Link>
        )}
        <button
          type="button"
          className={pinned || advice?.change || brew.shared ? buttonStyles.secondary : buttonStyles.primary}
          onClick={() => void (pinned ? unpinBrew(brew.id) : pinBrew(brew))}
        >
          {pinned ? <PinOff size={20} aria-hidden /> : <Pin size={20} aria-hidden />}
          {pinned ? 'Vom besten Setup lösen' : 'Als bestes Setup anpinnen'}
        </button>
        {!brew.shared && (
          <Link to={`/bezug/neu?von=${brew.id}`} className={buttonStyles.secondary}>
            Nochmal so
          </Link>
        )}
        <Link to={`/rezepte/neu?bezug=${brew.id}`} className={buttonStyles.secondary}>
          Als Rezept speichern
        </Link>
        {share && <ShareButton label="Bezug teilen" share={share} />}
        <ConfirmDelete
          label="Bezug löschen"
          question="Diesen Bezug löschen? Das lässt sich nicht rückgängig machen."
          onConfirm={async () => {
            await deleteBrew(brew.id)
            navigate(back, { replace: true })
          }}
        />
      </div>
      {grinder && <p className="mt-6 text-center text-sm text-muted">Mühle: {grinder.name}</p>}
    </>
  )
}
