import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft } from 'lucide-react'
import { Link } from 'react-router'
import { Choice, NumberField, Section, TextField } from '../components/ui'
import { db } from '../db/db'
import { SETTINGS_ID } from '../db/defaults'
import type { Grinder, Method, MethodTarget, Settings } from '../db/types'
import { setTheme, useTheme } from '../lib/theme'

export function SettingsPage() {
  const theme = useTheme()
  const data = useLiveQuery(async () => {
    const settings = await db.settings.get(SETTINGS_ID)
    const grinder = settings && (await db.grinders.get(settings.defaultGrinderId))
    return settings && grinder ? { settings, grinder } : null
  })

  return (
    <>
      <header className="mb-8 flex min-h-12 items-center gap-1">
        <Link to="/" aria-label="Zurück" className="-ml-3 grid size-12 place-items-center rounded-full active:bg-surface">
          <ChevronLeft size={26} aria-hidden />
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Einstellungen</h1>
      </header>

      <Section title="Darstellung">
        <Choice
          label="Farben"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: 'Wie iPhone' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
        />
      </Section>

      {data && (
        <>
          <GrinderSection grinder={data.grinder} />
          <TargetSection settings={data.settings} method="espresso" title="Zielwerte Espresso" outLabel="Gramm raus" />
          <TargetSection settings={data.settings} method="pourover" title="Zielwerte Pour Over" outLabel="Wasser" />
        </>
      )}
    </>
  )
}

function GrinderSection({ grinder }: { grinder: Grinder }) {
  const save = (changes: Partial<Grinder>) => db.grinders.update(grinder.id, { ...changes, updatedAt: Date.now() })
  const saveStart = (method: Method, start: number) =>
    save({ byMethod: { ...grinder.byMethod, [method]: { ...grinder.byMethod[method], start } } })

  return (
    <Section title="Mühle" hint="Die Startwerte gelten nur, solange es zu einer Bohne noch keinen Bezug gibt.">
      <TextField label="Modell" value={grinder.name} onChange={(name) => name && save({ name })} />
      <Choice
        label="Feiner mahlen heißt"
        value={grinder.finerIs}
        onChange={(finerIs) => save({ finerIs })}
        options={[
          { value: 'lower', label: 'kleinere Zahl' },
          { value: 'higher', label: 'größere Zahl' },
        ]}
      />
      <NumberField label="Kleinster Wert" value={grinder.min} max={grinder.max - 1} onChange={(min) => save({ min })} />
      <NumberField label="Größter Wert" value={grinder.max} min={grinder.min + 1} onChange={(max) => save({ max })} />
      <NumberField
        label="Start Espresso"
        value={grinder.byMethod.espresso.start}
        min={grinder.min}
        max={grinder.max}
        onChange={(start) => saveStart('espresso', start)}
      />
      <NumberField
        label="Start Pour Over"
        value={grinder.byMethod.pourover.start}
        min={grinder.min}
        max={grinder.max}
        onChange={(start) => saveStart('pourover', start)}
      />
    </Section>
  )
}

function TargetSection(props: { settings: Settings; method: Method; title: string; outLabel: string }) {
  const { settings, method, title, outLabel } = props
  const target = settings.targets[method]
  const isEspresso = method === 'espresso'
  const save = (changes: Partial<MethodTarget>) =>
    db.settings.update(settings.id, {
      targets: { ...settings.targets, [method]: { ...target, ...changes } },
      updatedAt: Date.now(),
    })

  return (
    <Section title={title}>
      <NumberField
        label={isEspresso ? 'Gramm rein' : 'Kaffee'}
        unit="g"
        step={0.5}
        min={1}
        value={target.doseGrams}
        onChange={(doseGrams) => save({ doseGrams })}
      />
      <NumberField
        label={outLabel}
        unit="g"
        step={isEspresso ? 1 : 10}
        min={1}
        value={target.outGrams}
        onChange={(outGrams) => save({ outGrams })}
      />
      <NumberField
        label="Zeit mindestens"
        unit="s"
        step={isEspresso ? 1 : 5}
        max={target.maxSeconds}
        value={target.minSeconds}
        onChange={(minSeconds) => save({ minSeconds })}
      />
      <NumberField
        label="Zeit höchstens"
        unit="s"
        step={isEspresso ? 1 : 5}
        min={target.minSeconds}
        value={target.maxSeconds}
        onChange={(maxSeconds) => save({ maxSeconds })}
      />
    </Section>
  )
}
