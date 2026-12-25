import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Settings } from 'lucide-react'
import { Link } from 'react-router'
import { BrewRow, SetupValues } from '../components/brew'
import { InstallHint } from '../components/InstallHint'
import { buttonStyles, EmptyState, PageHeader } from '../components/ui'
import { type BrewWithBean, getHome } from '../db/brews'
import { roastAge } from '../lib/date'
import { formatChange } from '../lib/dialIn'
import { METHOD_LABELS } from '../lib/labels'

export function HomePage() {
  const home = useLiveQuery(getHome)
  return (
    <>
      <PageHeader
        title="Brühbuch"
        action={
          <Link
            to="/einstellungen"
            aria-label="Einstellungen"
            className="-mr-3 grid size-12 place-items-center rounded-full text-muted active:bg-surface"
          >
            <Settings size={24} aria-hidden />
          </Link>
        }
      />
      <InstallHint />
      {home && <HomeContent {...home} />}
    </>
  )
}

function HomeContent({ hasBeans, best, last, advice }: Awaited<ReturnType<typeof getHome>>) {
  if (!hasBeans && !last) {
    return (
      <>
        <EmptyState title="Willkommen">Leg zuerst deine Bohne an. Danach erfasst du Bezüge in wenigen Sekunden.</EmptyState>
        <Link to="/bohnen/neu" className={buttonStyles.primary}>
          Erste Bohne anlegen
        </Link>
      </>
    )
  }
  return (
    <>
      <section className="mb-10">
        <h2 className="mb-3 text-lg font-semibold">Bestes Setup</h2>
        {best.length > 0 ? (
          <ul className="space-y-3">
            {best.map((entry) => (
              <BestSetup key={entry.brew.id} entry={entry} />
            ))}
          </ul>
        ) : (
          <p className="text-muted">
            {last
              ? 'Öffne einen Bezug, der dir geschmeckt hat, und tippe auf „Als bestes Setup anpinnen“.'
              : 'Sobald ein Bezug richtig gut war, kannst du ihn hier anpinnen.'}
          </p>
        )}
      </section>
      {last && (
        <section>
          <h2 className="mb-1 text-lg font-semibold">Letzter Bezug</h2>
          <div className="-mx-3">
            <BrewRow entry={last} />
          </div>
          {advice?.change && (
            <Link
              to={`/bezug/neu?von=${last.brew.id}&tipp=1`}
              className="mt-2 flex min-h-14 items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3 active:bg-line"
            >
              <span>
                <span className="block text-sm text-muted">Nächster Versuch: {advice.title}</span>
                <span className="block font-medium tabular-nums">{formatChange(advice.change)}</span>
              </span>
              <ChevronRight size={20} aria-hidden className="shrink-0 text-muted" />
            </Link>
          )}
        </section>
      )}
    </>
  )
}

function BestSetup({ entry: { brew, bean } }: { entry: BrewWithBean }) {
  return (
    <li className="rounded-2xl border border-line p-5">
      <Link to={`/verlauf/${brew.id}`} className="mb-4 block">
        <span className="block truncate text-lg font-medium">{bean.name}</span>
        <span className="block text-sm text-muted">
          {METHOD_LABELS[brew.method]}
          {bean.roastDate && ` · ${roastAge(bean.roastDate)}`}
        </span>
      </Link>
      <SetupValues brew={brew} />
      <Link to={`/bezug/neu?von=${brew.id}`} className={`${buttonStyles.secondary} mt-5`}>
        Nochmal so
      </Link>
    </li>
  )
}
