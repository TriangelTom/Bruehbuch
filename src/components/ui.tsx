import { Minus, Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { addStep, clamp, formatNumber, parseNumber } from '../lib/number'

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="mb-8 flex min-h-12 items-center justify-between gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {action}
    </header>
  )
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="py-16 text-center">
      <p className="text-lg font-medium">{title}</p>
      <p className="mx-auto mt-2 max-w-72 text-muted">{children}</p>
    </div>
  )
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="mb-12">
      <h2 className="text-lg font-semibold">{title}</h2>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  )
}

interface NumberFieldProps {
  label: string
  value: number
  onChange: (value: number) => void
  unit?: string
  step?: number
  min?: number
  max?: number
}

/** Zahl mit großen Plus- und Minus-Tasten, lässt sich auch direkt eintippen. */
export function NumberField({ label, value, onChange, unit, step = 1, min = 0, max = 9999 }: NumberFieldProps) {
  const id = useId()
  // Solange getippt wird, bleibt der Text wie eingegeben. Gespeichert wird beim Verlassen des Felds.
  const [draft, setDraft] = useState<string | null>(null)

  function commit() {
    const parsed = draft === null ? null : parseNumber(draft)
    if (parsed !== null) onChange(clamp(parsed, min, max))
    setDraft(null)
  }

  const button = 'grid size-13 shrink-0 place-items-center rounded-xl bg-surface active:bg-line disabled:opacity-35'

  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="min-w-0">
        {label}
      </label>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className={button}
          aria-label={`${label} verringern`}
          disabled={value <= min}
          onClick={() => onChange(clamp(addStep(value, -step), min, max))}
        >
          <Minus size={20} aria-hidden />
        </button>
        <div className="flex w-20 items-baseline justify-center gap-1">
          <input
            id={id}
            className="w-11 rounded-md bg-transparent py-2 text-center text-xl font-medium tabular-nums"
            inputMode="decimal"
            autoComplete="off"
            value={draft ?? formatNumber(value)}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          />
          {unit && <span className="text-sm text-muted">{unit}</span>}
        </div>
        <button
          type="button"
          className={button}
          aria-label={`${label} erhöhen`}
          disabled={value >= max}
          onClick={() => onChange(clamp(addStep(value, step), min, max))}
        >
          <Plus size={20} aria-hidden />
        </button>
      </div>
    </div>
  )
}

export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block">
        {label}
      </label>
      <input
        id={id}
        className="h-13 w-full rounded-xl bg-surface px-4 text-base"
        value={draft ?? value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft !== null) onChange(draft.trim())
          setDraft(null)
        }}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      />
    </div>
  )
}

interface ChoiceProps<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}

/** Auswahl aus wenigen Möglichkeiten, alle direkt sichtbar. */
export function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  const name = useId()
  return (
    <fieldset>
      <legend className="mb-1.5">{label}</legend>
      <div className="flex gap-1 rounded-xl bg-surface p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="grid h-12 flex-1 place-items-center rounded-lg text-center text-muted has-checked:bg-accent has-checked:font-medium has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
