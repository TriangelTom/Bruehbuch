import { Pin, Star } from 'lucide-react'
import { Link } from 'react-router'
import type { BrewWithBean } from '../db/brews'
import type { Brew, Taste } from '../db/types'
import { formatBrewTime, formatRatio, formatTemperature } from '../lib/brew'
import { formatMoment } from '../lib/date'
import { type Advice, formatChange } from '../lib/dialIn'
import { METHOD_LABELS, TASTE_LABELS } from '../lib/labels'
import { formatNumber, formatSeconds } from '../lib/number'
import { buttonStyles } from './ui'

const TASTES: Taste[] = ['sour', 'balanced', 'bitter', 'watery']

/** Nochmal antippen nimmt die Auswahl zurück. */
export function TasteChoice({ value, onChange }: { value: Taste | null; onChange: (value: Taste | null) => void }) {
  return (
    <div role="group" aria-label="Geschmack">
      <p className="mb-1.5">Geschmack</p>
      <div className="grid grid-cols-2 gap-2">
        {TASTES.map((taste) => (
          <button
            key={taste}
            type="button"
            aria-pressed={value === taste}
            onClick={() => onChange(value === taste ? null : taste)}
            className="h-13 rounded-xl bg-surface aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-on-accent"
          >
            {TASTE_LABELS[taste]}
          </button>
        ))}
      </div>
    </div>
  )
}

export function RatingChoice({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  return (
    <div role="group" aria-label="Bewertung">
      <p>Bewertung</p>
      <div className="-mx-2 flex justify-between">
        {[1, 2, 3, 4, 5].map((stars) => (
          <button
            key={stars}
            type="button"
            aria-label={stars === 1 ? '1 Stern' : `${stars} Sterne`}
            aria-pressed={value === stars}
            onClick={() => onChange(value === stars ? null : stars)}
            className="grid h-14 flex-1 place-items-center rounded-xl active:bg-surface"
          >
            <Star
              size={30}
              aria-hidden
              className={value !== null && stars <= value ? 'fill-accent text-accent' : 'text-muted'}
              strokeWidth={1.5}
            />
          </button>
        ))}
      </div>
    </div>
  )
}

export function Stars({ value }: { value: number }) {
  return (
    <span role="img" aria-label={`${value} von 5 Sternen`} className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={14}
          aria-hidden
          strokeWidth={1.5}
          className={star <= value ? 'fill-accent text-accent' : 'text-muted'}
        />
      ))}
    </span>
  )
}

type SetupBrew = Pick<
  Brew,
  'method' | 'grind' | 'seconds' | 'doseGrams' | 'outGrams' | 'temperatureC' | 'temperatureLevel'
>

/** Die Werte zum Nachmachen, groß genug, um sie von der Mühle aus zu lesen. */
export function SetupValues({ brew }: { brew: SetupBrew }) {
  const temperature = formatTemperature(brew)
  const values = [
    ['Mahlgrad', formatNumber(brew.grind)],
    ['Zeit', formatBrewTime(brew.method, brew.seconds)],
    [brew.method === 'espresso' ? 'Rein' : 'Kaffee', `${formatNumber(brew.doseGrams)} g`],
    [brew.method === 'espresso' ? 'Raus' : 'Wasser', `${formatNumber(brew.outGrams)} g`],
    ['Ratio', formatRatio(brew.doseGrams, brew.outGrams)],
    ...(temperature ? [['Temperatur', temperature]] : []),
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Blooming und Aufgüsse. Zeigt nichts, wenn es keine gibt. */
export function PourList({ brew: { bloom, pours } }: { brew: Pick<Brew, 'bloom' | 'pours'> }) {
  if (!bloom && pours.length === 0) return null
  return (
    <ol className="divide-y divide-line">
      {bloom && (
        <li className="flex justify-between py-3">
          <span>Blooming</span>
          <span className="tabular-nums">
            {formatNumber(bloom.waterGrams)} g, {bloom.seconds} s
          </span>
        </li>
      )}
      {pours.map((pour, index) => (
        <li key={index} className="flex justify-between py-3">
          <span>Aufguss bei {formatSeconds(pour.atSeconds)}</span>
          <span className="tabular-nums">bis {formatNumber(pour.totalWaterGrams)} g</span>
        </li>
      ))}
    </ol>
  )
}

export function BrewRow({ entry: { brew, bean, pinned } }: { entry: BrewWithBean }) {
  const arrow = brew.method === 'espresso' ? '→' : '+'
  const facts = [
    `Mahlgrad ${formatNumber(brew.grind)}`,
    `${formatNumber(brew.doseGrams)} ${arrow} ${formatNumber(brew.outGrams)} g`,
    ...(brew.seconds === null ? [] : [formatBrewTime(brew.method, brew.seconds)]),
  ]
  return (
    <Link to={`/verlauf/${brew.id}`} className="block rounded-2xl p-3 active:bg-surface">
      <span className="flex items-center justify-between gap-3">
        <span className="truncate text-lg font-medium">{bean.name}</span>
        {pinned && <Pin size={18} role="img" aria-label="Bestes Setup" className="shrink-0 fill-accent text-accent" />}
      </span>
      <span className="block tabular-nums">{facts.join(' · ')}</span>
      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-muted">
        <span>{brew.shared ? 'Geteilt' : formatMoment(brew.brewedAt)}</span>
        <span>{METHOD_LABELS[brew.method]}</span>
        {brew.person && <span>{brew.person}</span>}
        {brew.taste && <span>{TASTE_LABELS[brew.taste]}</span>}
        {brew.rating !== null && <Stars value={brew.rating} />}
      </span>
    </Link>
  )
}

/** Ein Vorschlag der Einstellhilfe mit Begründung. */
export function AdviceCard({ advice, brewId }: { advice: Advice; brewId: string }) {
  return (
    <section aria-label="Einstellhilfe" className="rounded-2xl border border-line p-5">
      <h2 className="text-sm text-muted">Nächster Versuch</h2>
      <p className="mt-1 text-xl font-semibold tracking-tight">{advice.title}</p>
      {advice.change && <p className="mt-1 text-lg tabular-nums">{formatChange(advice.change)}</p>}
      <p className="mt-3 text-muted">{advice.reason}</p>
      {advice.change && (
        <>
          <p className="mt-2 text-muted">Alles andere lässt du gleich, dann siehst du, was die Änderung bringt.</p>
          <Link to={`/bezug/neu?von=${brewId}&tipp=1`} className={`${buttonStyles.primary} mt-5`}>
            Mit Vorschlag starten
          </Link>
        </>
      )}
      {advice.kind === 'missing-time' && (
        <Link to={`/bezug/${brewId}/bearbeiten`} className={`${buttonStyles.secondary} mt-5`}>
          Zeit nachtragen
        </Link>
      )}
    </section>
  )
}
