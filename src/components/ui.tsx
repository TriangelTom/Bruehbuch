import { ChevronLeft, Minus, Plus } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { Link } from 'react-router'
import { addStep, clamp, formatNumber, parseNumber } from '../lib/number'

export function PageHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="mb-8 flex min-h-12 items-center justify-between gap-4">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {action}
    </header>
  )
}

/** Kopfzeile für Unterseiten mit Zurück-Pfeil. */
export function BackHeader({ to, title, action }: { to: string; title: string; action?: ReactNode }) {
  return (
    <header className="mb-8 flex min-h-12 items-center gap-1">
      <Link
        to={to}
        aria-label="Zurück"
        className="-ml-3 grid size-12 shrink-0 place-items-center rounded-full active:bg-surface"
      >
        <ChevronLeft size={26} aria-hidden />
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold tracking-tight">{title}</h1>
      {action}
    </header>
  )
}

export const buttonStyles = {
  primary:
    'flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-accent px-5 font-medium text-on-accent active:opacity-80 disabled:opacity-40',
  secondary:
    'flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-surface px-5 font-medium active:bg-line disabled:opacity-40',
  danger:
    'flex h-14 w-full items-center justify-center gap-2 rounded-xl px-5 font-medium text-danger active:bg-surface',
}

/** Löschen erst nach einer zweiten, bewussten Bestätigung. */
export function ConfirmDelete({ label, question, onConfirm }: { label: string; question: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <button type="button" className={buttonStyles.danger} onClick={() => setAsking(true)}>
        {label}
      </button>
    )
  }
  return (
    <div role="group" aria-label={label} className="rounded-xl border border-line p-4">
      <p className="mb-4 text-center">{question}</p>
      <div className="flex gap-2">
        <button type="button" autoFocus className={buttonStyles.secondary} onClick={() => setAsking(false)}>
          Abbrechen
        </button>
        <button type="button" className={buttonStyles.danger} onClick={onConfirm}>
          Löschen
        </button>
      </div>
    </div>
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

interface TextInputProps {
  label: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  type?: 'text' | 'date'
  inputMode?: 'text' | 'decimal'
  multiline?: boolean
  max?: string
  error?: string
}

/** Textfeld, das jede Eingabe sofort weitergibt. Für Formulare mit Speichern-Knopf. */
export function TextInput({ label, value, onChange, multiline, error, type = 'text', ...rest }: TextInputProps) {
  const id = useId()
  const shared = {
    id,
    value,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? `${id}-error` : undefined,
    ...rest,
  }
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block">
        {label}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={4}
          className="block w-full rounded-xl bg-surface px-4 py-3 text-base"
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          {...shared}
          type={type}
          autoComplete="off"
          enterKeyHint="done"
          className="block h-13 w-full min-w-0 appearance-none rounded-xl bg-surface px-4 text-left text-base"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        />
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** Textfeld, das beim Verlassen speichert. Für Einstellungen ohne Speichern-Knopf. */
export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <TextInput
      label={label}
      value={draft ?? value}
      onChange={setDraft}
      onBlur={() => {
        if (draft !== null) onChange(draft.trim())
        setDraft(null)
      }}
    />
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
            className="grid h-12 flex-1 place-items-center rounded-lg text-center text-[0.9375rem] text-muted has-checked:bg-accent has-checked:font-medium has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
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
