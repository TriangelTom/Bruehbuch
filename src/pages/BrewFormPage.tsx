import { ChevronDown, Play, Plus, Square, X } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { RatingChoice, TasteChoice } from '../components/brew'
import {
  BackHeader, buttonStyles, Choice, EmptyState, NumberField, SAVE_ERROR, SaveBar, SelectField, TextInput,
} from '../components/ui'
import { getBean, listBeans } from '../db/beans'
import { adviceFor, getBrew, getDefaultChoice, getLastBrew, getSetup, saveBrew } from '../db/brews'
import type { Bean, Brew, Grinder, Method, Settings } from '../db/types'
import { type BrewInput, formatRatio, prefill } from '../lib/brew'
import type { Change } from '../lib/dialIn'
import { METHOD_OPTIONS } from '../lib/labels'
import { formatNumber, formatSeconds } from '../lib/number'
import { getPerson } from '../lib/person'
import { useStopwatch } from '../lib/stopwatch'

interface FormData {
  /** Gesetzt, wenn ein vorhandener Bezug bearbeitet wird. */
  brewId: string | null
  initial: BrewInput
  /** Vorschlag der Einstellhilfe zum Bezug, von dem vorausgefüllt wurde. */
  tip: Change | null
  beans: Bean[]
  settings: Settings
  grinder: Grinder
}

function toInput(brew: Brew): BrewInput {
  const { beanId, method, grind, doseGrams, outGrams, seconds, temperatureC, temperatureLevel } = brew
  const { bloom, pours, rating, taste, notes } = brew
  return {
    beanId, method, grind, doseGrams, outGrams, seconds, temperatureC, temperatureLevel,
    bloom, pours, rating, taste, notes,
  }
}

const tipFor = async (brew: Brew | undefined) => (brew ? ((await adviceFor(brew))?.change ?? null) : null)

async function loadForm(editId: string | undefined, params: URLSearchParams): Promise<FormData | 'no-beans' | 'not-found'> {
  const { settings, grinder } = await getSetup()
  const beans = await listBeans(false)

  // Auch archivierte Bohnen bleiben wählbar, wenn der Bezug zu ihnen gehört.
  async function withBean(beanId: string) {
    if (beans.some((bean) => bean.id === beanId)) return beans
    const bean = await getBean(beanId)
    return bean ? [...beans, bean] : beans
  }

  if (editId) {
    const brew = await getBrew(editId)
    if (!brew) return 'not-found'
    return { brewId: brew.id, initial: toInput(brew), tip: null, beans: await withBean(brew.beanId), settings, grinder }
  }

  const template = await getBrew(params.get('von') ?? '')
  if (template) {
    const initial = prefill(template.beanId, template.method, template, settings, grinder)
    const tip = await tipFor(template)
    if (tip && params.has('tipp')) Object.assign(initial, { [tip.field]: tip.to })
    return { brewId: null, initial, tip, beans: await withBean(template.beanId), settings, grinder }
  }

  const choice = await getDefaultChoice()
  if (!choice) return 'no-beans'
  const wanted = params.get('bohne')
  const beanId = beans.find((bean) => bean.id === wanted)?.id ?? choice.beanId
  const wantedMethod = params.get('methode')
  const method = wantedMethod === 'espresso' || wantedMethod === 'pourover' ? wantedMethod : choice.method
  const last = await getLastBrew(beanId, method)
  const initial = prefill(beanId, method, last, settings, grinder)
  return { brewId: null, initial, tip: await tipFor(last), beans, settings, grinder }
}

export function BrewFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const [data, setData] = useState<Awaited<ReturnType<typeof loadForm>> | null>(null)

  // Bewusst nur einmal laden: Spätere Änderungen in der Datenbank sollen keine Eingaben überschreiben.
  useEffect(() => {
    let active = true
    setData(null)
    void loadForm(id, params).then((result) => active && setData(result))
    return () => {
      active = false
    }
  }, [id, params])

  if (data === null) return null
  if (data === 'not-found') {
    return (
      <>
        <BackHeader to="/verlauf" title="Bezug" />
        <EmptyState title="Nicht gefunden">Diesen Bezug gibt es nicht mehr.</EmptyState>
      </>
    )
  }
  if (data === 'no-beans') {
    return (
      <>
        <BackHeader to="/" title="Neuer Bezug" />
        <EmptyState title="Erst eine Bohne">Ein Bezug gehört immer zu einer Bohne. Der Name reicht für den Anfang.</EmptyState>
        <Link to="/bohnen/neu" className={buttonStyles.primary}>
          Bohne anlegen
        </Link>
      </>
    )
  }
  return <BrewForm {...data} />
}

function BrewForm({ brewId, initial, tip: initialTip, beans, settings, grinder }: FormData) {
  const navigate = useNavigate()
  const [draft, setDraft] = useState(initial)
  // Immer der neueste Stand, auch wenn ein Feld erst beim Tippen auf „Speichern" verlassen wird.
  const latest = useRef(draft)
  // false: Die Zeit stammt noch vom letzten Bezug.
  const [timeIsFresh, setTimeIsFresh] = useState(brewId !== null)
  const [tip, setTip] = useState(initialTip)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const watch = useStopwatch()

  const isEspresso = draft.method === 'espresso'
  const target = settings.targets[draft.method]

  function update(changes: Partial<BrewInput>) {
    latest.current = { ...latest.current, ...changes }
    setDraft(latest.current)
  }

  function setSeconds(seconds: number) {
    setTimeIsFresh(true)
    update({ seconds })
  }

  /** Andere Bohne oder Methode: neu vorausfüllen, aber schon Gemessenes und Bewertetes behalten. */
  async function switchTo(beanId: string, method: Method) {
    if (brewId) {
      update({ beanId, method })
      return
    }
    const last = await getLastBrew(beanId, method)
    const next = prefill(beanId, method, last, settings, grinder)
    setTip(await tipFor(last))
    const { seconds, rating, taste, notes } = latest.current
    update({ ...next, rating, taste, notes, seconds: timeIsFresh ? seconds : next.seconds })
  }

  /** Kurzer Hinweis direkt am betroffenen Feld. */
  function tipHint(field: Change['field']): string | undefined {
    if (tip?.field !== field) return undefined
    if (draft[field] === tip.from) return `Tipp: ${formatNumber(tip.to)}`
    return draft[field] === tip.to ? `Tipp, vorher ${formatNumber(tip.from)}` : undefined
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (watch.running) setSeconds(watch.stop())
    setSaving(true)
    setSaveError('')
    try {
      const id = await saveBrew(brewId, latest.current, getPerson())
      navigate(`/verlauf/${id}`, { replace: true })
    } catch {
      setSaveError(SAVE_ERROR)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <BackHeader to={brewId ? `/verlauf/${brewId}` : '/'} title={brewId ? 'Bezug bearbeiten' : 'Neuer Bezug'} />
      <div className="-mt-4 space-y-4">
        <SelectField
          label="Bohne"
          hideLabel
          value={draft.beanId}
          onChange={(beanId) => void switchTo(beanId, draft.method)}
          options={beans.map((bean) => ({ value: bean.id, label: bean.name }))}
        />
        <Choice
          label="Methode"
          hideLabel
          value={draft.method}
          onChange={(method) => void switchTo(draft.beanId, method)}
          options={METHOD_OPTIONS}
        />

        <button
          type="button"
          className={`flex h-20 w-full items-center justify-between rounded-2xl px-6 ${
            watch.running ? 'bg-accent text-on-accent' : 'bg-surface active:bg-line'
          }`}
          onClick={() => (watch.running ? setSeconds(watch.stop()) : watch.start())}
        >
          <span className="flex items-center gap-3 text-lg font-medium">
            {watch.running ? (
              <Square size={24} fill="currentColor" aria-hidden />
            ) : (
              <Play size={24} fill="currentColor" aria-hidden />
            )}
            {watch.running ? 'Stopp' : 'Timer starten'}
          </span>
          {watch.running && (
            <span role="timer" className="text-4xl font-semibold tabular-nums">
              {formatSeconds(watch.elapsed)}
            </span>
          )}
        </button>

        <div className="space-y-2">
          <NumberField
            label="Zeit"
            hint={!timeIsFresh && draft.seconds !== null ? 'wie letztes Mal' : undefined}
            unit={isEspresso ? 's' : undefined}
            asTime={!isEspresso}
            step={isEspresso ? 1 : 5}
            fallback={target.minSeconds}
            value={draft.seconds}
            onChange={(seconds) => setSeconds(Math.round(seconds))}
          />
          <NumberField
            label="Mahlgrad"
            hint={tipHint('grind')}
            step={grinder.byMethod[draft.method].step}
            min={grinder.min}
            max={grinder.max}
            value={draft.grind}
            onChange={(grind) => update({ grind })}
          />
          <NumberField
            label={isEspresso ? 'Gramm rein' : 'Kaffee'}
            unit="g"
            step={0.5}
            min={1}
            value={draft.doseGrams}
            onChange={(doseGrams) => update({ doseGrams })}
          />
          <NumberField
            label={isEspresso ? 'Gramm raus' : 'Wasser'}
            hint={[`Ratio ${formatRatio(draft.doseGrams, draft.outGrams)}`, tipHint('outGrams')].filter(Boolean).join(' · ')}
            unit="g"
            step={isEspresso ? 1 : 10}
            min={1}
            value={draft.outGrams}
            onChange={(outGrams) => update({ outGrams })}
          />
        </div>

        {!isEspresso && (
          <KettleTemperature
            options={settings.kettleTemperatures}
            hint={tipHint('temperatureC')}
            value={draft.temperatureC}
            onChange={(temperatureC) => update({ temperatureC })}
          />
        )}

        <TasteChoice value={draft.taste} onChange={(taste) => update({ taste })} />
        <RatingChoice value={draft.rating} onChange={(rating) => update({ rating })} />

        <details className="group">
          <summary className="flex h-13 cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
            {isEspresso ? 'Temperatur und Notiz' : 'Blooming, Aufgüsse und Notiz'}
            <ChevronDown size={20} aria-hidden className="text-muted group-open:rotate-180" />
          </summary>
          <div className="space-y-6 pt-2">
            {isEspresso ? (
              <Choice
                label="Temperaturstufe der Maschine"
                value={String(draft.temperatureLevel ?? 'none')}
                onChange={(value) => update({ temperatureLevel: value === 'none' ? null : Number(value) })}
                options={[
                  { value: 'none', label: 'Keine' },
                  ...Array.from({ length: settings.machine.temperatureLevels }, (_, index) => ({
                    value: String(index + 1),
                    label: String(index + 1),
                  })),
                ]}
              />
            ) : (
              <PourFields draft={draft} update={update} elapsed={watch.running ? watch.elapsed : null} />
            )}
            <TextInput label="Notiz" multiline value={draft.notes} onChange={(notes) => update({ notes })} />
          </div>
        </details>
      </div>
      <SaveBar saving={saving} error={saveError} />
    </form>
  )
}

interface KettleTemperatureProps {
  options: number[]
  hint?: string
  value: number | null
  onChange: (value: number) => void
}

function KettleTemperature({ options, hint, value, onChange }: KettleTemperatureProps) {
  const [custom, setCustom] = useState(value !== null && !options.includes(value))
  return (
    <div className="space-y-2">
      <Choice
        label={hint ? `Temperatur in °C · ${hint}` : 'Temperatur in °C'}
        value={custom ? 'custom' : String(value)}
        onChange={(next) => {
          setCustom(next === 'custom')
          if (next !== 'custom') onChange(Number(next))
        }}
        options={[
          ...options.map((option) => ({ value: String(option), label: String(option) })),
          { value: 'custom', label: 'Andere' },
        ]}
      />
      {custom && <NumberField label="Genau" unit="°C" min={50} max={100} value={value} onChange={onChange} />}
    </div>
  )
}

interface PourFieldsProps {
  draft: BrewInput
  update: (changes: Partial<BrewInput>) => void
  /** Läuft der Timer, bekommt ein neuer Aufguss gleich die aktuelle Zeit. */
  elapsed: number | null
}

function PourFields({ draft: { bloom, pours, doseGrams, outGrams }, update, elapsed }: PourFieldsProps) {
  const lastPour = pours.at(-1)
  const addPour = () =>
    update({
      pours: [
        ...pours,
        {
          atSeconds: elapsed ?? (lastPour ? lastPour.atSeconds + 30 : (bloom?.seconds ?? 0)),
          totalWaterGrams: lastPour ? Math.max(outGrams, lastPour.totalWaterGrams) : Math.round(outGrams / 2),
        },
      ],
    })
  const changePour = (index: number, changes: Partial<(typeof pours)[number]>) =>
    update({ pours: pours.map((pour, i) => (i === index ? { ...pour, ...changes } : pour)) })

  return (
    <div className="space-y-6">
      {bloom ? (
        <fieldset className="space-y-2">
          <PartHeader title="Blooming" onRemove={() => update({ bloom: null })} />
          <NumberField
            label="Wasser"
            unit="g"
            step={5}
            min={1}
            value={bloom.waterGrams}
            onChange={(waterGrams) => update({ bloom: { ...bloom, waterGrams } })}
          />
          <NumberField
            label="Dauer"
            unit="s"
            step={5}
            value={bloom.seconds}
            onChange={(seconds) => update({ bloom: { ...bloom, seconds } })}
          />
        </fieldset>
      ) : (
        <button
          type="button"
          className={buttonStyles.secondary}
          onClick={() => update({ bloom: { waterGrams: Math.round(doseGrams * 2.5), seconds: 40 } })}
        >
          <Plus size={20} aria-hidden />
          Blooming
        </button>
      )}

      {pours.map((pour, index) => (
        <fieldset key={index} className="space-y-2">
          <PartHeader
            title={`${index + 1}. Aufguss`}
            onRemove={() => update({ pours: pours.filter((_, i) => i !== index) })}
          />
          <NumberField
            label="Beginnt bei"
            asTime
            step={5}
            value={pour.atSeconds}
            onChange={(atSeconds) => changePour(index, { atSeconds })}
          />
          <NumberField
            label="Waage zeigt danach"
            unit="g"
            step={10}
            min={1}
            value={pour.totalWaterGrams}
            onChange={(totalWaterGrams) => changePour(index, { totalWaterGrams })}
          />
        </fieldset>
      ))}
      <button type="button" className={buttonStyles.secondary} onClick={addPour}>
        <Plus size={20} aria-hidden />
        Aufguss
      </button>
    </div>
  )
}

function PartHeader({ title, onRemove }: { title: string; onRemove: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <legend className="font-medium">{title}</legend>
      <button
        type="button"
        aria-label={`${title} entfernen`}
        onClick={onRemove}
        className="-mr-3 grid size-12 place-items-center rounded-full text-muted active:bg-surface"
      >
        <X size={20} aria-hidden />
      </button>
    </div>
  )
}
