import { useLiveQuery } from 'dexie-react-hooks'
import { ClipboardPaste, Copy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PourList, SetupValues, Stars } from '../components/brew'
import { BackHeader, buttonStyles, EmptyState, NumberField, SAVE_ERROR, SelectField, TextInput } from '../components/ui'
import { importShare, type Incoming, type IncomingBrew, inspectShare } from '../db/share'
import type { Grinder } from '../db/types'
import { METHOD_LABELS, ROAST_LABELS, TASTE_LABELS } from '../lib/labels'
import { formatNumber } from '../lib/number'
import { isInstalled } from '../lib/send'
import { decodeShare, readableCode } from '../lib/share'

/** Ziel eines geteilten Links: erst zeigen, was drin ist, gespeichert wird nur auf Wunsch. */
export function SharedPage() {
  // Der Code enthält Schrägstriche, deshalb zählt alles hinter „geteilt/“.
  const { '*': code } = useParams()
  return code ? <Preview key={code} code={code} /> : <Paste />
}

function Paste() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  function open(value: string) {
    const code = readableCode(value)
    if (code) navigate(`/geteilt/${code}`, { replace: true })
    else setError('Darin steckt kein vollständiger Brühbuch-Link. Kopiere am besten die ganze Nachricht.')
  }

  async function paste() {
    try {
      const value = await navigator.clipboard.readText()
      setText(value)
      open(value)
    } catch {
      setError('Einfügen wurde nicht erlaubt. Tippe lange in das Feld und wähle „Einsetzen“.')
    }
  }

  return (
    <>
      <BackHeader to="/bohnen" title="Geteiltes einfügen" />
      <p className="mb-6 text-muted">
        Hat dir jemand eine Bohne oder einen Bezug geschickt? Kopiere die Nachricht und füge sie hier ein.
      </p>
      <div className="space-y-4">
        <button type="button" className={buttonStyles.primary} onClick={() => void paste()}>
          <ClipboardPaste size={20} aria-hidden />
          Aus der Zwischenablage
        </button>
        <TextInput label="Oder Nachricht hier einsetzen" multiline value={text} onChange={setText} />
        {text.trim() && (
          <button type="button" className={buttonStyles.secondary} onClick={() => open(text)}>
            Öffnen
          </button>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </div>
    </>
  )
}

function Preview({ code }: { code: string }) {
  const share = useMemo(() => decodeShare(code), [code])
  const [saving, setSaving] = useState(false)
  const incoming = useLiveQuery(() => (share ? inspectShare(share) : null), [share])

  if (!share) {
    return (
      <>
        <BackHeader to="/bohnen" title="Geteilt" />
        <EmptyState title="Link unvollständig">
          Vermutlich ging beim Kopieren etwas verloren. Bitte lass ihn dir noch einmal schicken.
        </EmptyState>
      </>
    )
  }
  if (!incoming) return <BackHeader to="/bohnen" title="" />
  // Beim Speichern kennt die Datenbank den Bezug schon kurz bevor die Seite wechselt.
  if (incoming.knownBeanId && !saving) {
    return (
      <>
        <BackHeader to="/bohnen" title={incoming.bean.name} />
        <EmptyState title="Hast du schon">Das ist bereits in deinem Brühbuch. Es wurde nichts geändert.</EmptyState>
        <Link to={`/bohnen/${incoming.knownBeanId}`} className={buttonStyles.primary}>
          Zur Bohne
        </Link>
      </>
    )
  }
  return <Import incoming={incoming} onSaving={setSaving} />
}

const NEW_BEAN = 'new'

function Import({ incoming: latest, onSaving }: { incoming: Incoming; onSaving: (saving: boolean) => void }) {
  const navigate = useNavigate()
  // Stand beim Öffnen festhalten, damit ein Abgleich im Hintergrund nichts unter den Fingern verschiebt.
  const [incoming] = useState(latest)
  const { bean, brews, beans, grinder } = incoming
  const [target, setTarget] = useState(incoming.match ?? NEW_BEAN)
  const [grinds, setGrinds] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (busy) return
    setBusy(true)
    onSaving(true)
    setError('')
    try {
      const beanId = await importShare(incoming, target === NEW_BEAN ? null : target, grinds)
      navigate(`/bohnen/${beanId}`, { replace: true })
    } catch {
      setError(SAVE_ERROR)
      setBusy(false)
      onSaving(false)
    }
  }

  const facts = [bean.roaster, bean.origin, bean.roastLevel && `${ROAST_LABELS[bean.roastLevel]} geröstet`]
  // Eine vorhandene Bohne ohne neue Bezüge zu wählen, würde nichts bewirken.
  const canChoose = brews.length > 0 && beans.length > 0
  return (
    <>
      <BackHeader to="/bohnen" title={bean.name} />
      <p className="-mt-6 mb-8 break-words text-muted">
        {['Mit dir geteilt', ...facts.filter(Boolean)].join(' · ')}
      </p>
      {!isInstalled() && <OtherStorageHint />}

      {brews.map((entry) => (
        <SharedSetup
          key={entry.brew.id}
          entry={entry}
          grinder={grinder}
          grind={grinds[entry.brew.id] ?? entry.ownGrind}
          onGrind={(grind) => setGrinds((all) => ({ ...all, [entry.brew.id]: grind }))}
        />
      ))}

      <div className="space-y-4">
        {canChoose && (
          <SelectField
            label="Gehört zu"
            value={target}
            onChange={setTarget}
            options={[
              { value: NEW_BEAN, label: 'Neue Bohne anlegen' },
              ...beans.map(({ id, name, roaster }) => ({ value: id, label: [name, roaster].filter(Boolean).join(', ') })),
            ]}
          />
        )}
        <button type="button" className={buttonStyles.primary} disabled={busy} onClick={() => void submit()}>
          Übernehmen
        </button>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <p className="text-sm text-muted">
          Kommt zusätzlich dazu. Deine eigenen Bohnen, Bezüge und besten Setups bleiben, wie sie sind.
        </p>
      </div>
    </>
  )
}

interface SharedSetupProps {
  entry: IncomingBrew
  grinder: Grinder
  /** Eigener Mahlgrad bei einer anderen Mühle, sonst null. */
  grind: number | null
  onGrind: (grind: number) => void
}

function SharedSetup({ entry: { brew }, grinder, grind, onGrind }: SharedSetupProps) {
  return (
    <section aria-label={METHOD_LABELS[brew.method]} className="mb-10">
      <h2 className="mb-4 flex items-center justify-between text-lg font-semibold">
        {METHOD_LABELS[brew.method]}
        <span className="flex items-center gap-3 text-base font-normal text-muted">
          {brew.taste && TASTE_LABELS[brew.taste]}
          {brew.rating !== null && <Stars value={brew.rating} />}
        </span>
      </h2>
      <SetupValues brew={brew} />
      <div className="mt-4">
        <PourList brew={brew} />
      </div>
      {brew.notes && <p className="mt-4 break-words whitespace-pre-wrap">{brew.notes}</p>}
      {grind === null ? (
        <p className="mt-4 text-sm text-muted">Mahlgrad für: {brew.grinder.name}, wie bei dir</p>
      ) : (
        <div className="mt-6 rounded-2xl border border-line p-5">
          <p className="mb-4 text-muted">
            Mahlgrad {formatNumber(brew.grind)} gilt für {brew.grinder.name || 'eine andere Mühle'}. Auf deine Mühle (
            {grinder.name}) lässt er sich nicht umrechnen, deshalb steht hier dein Startwert.
          </p>
          <NumberField label="Dein Mahlgrad" min={grinder.min} max={grinder.max} value={grind} onChange={onGrind} />
        </div>
      )}
    </section>
  )
}

/** Links öffnen am iPhone immer im Browser. Der hat einen anderen Speicher als die installierte App. */
function OtherStorageHint() {
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied('Kopiert. Öffne jetzt die App.')
    } catch {
      setCopied('Kopieren hat nicht geklappt. Kopiere stattdessen die Nachricht mit dem Link.')
    }
  }
  return (
    <section aria-label="App" className="mb-10 rounded-2xl bg-surface p-5">
      <h2 className="font-semibold">Brühbuch schon auf dem Home-Bildschirm?</h2>
      <p className="mt-1 mb-4 text-muted">
        Dann kopiere den Link und tippe in der App unter Bohnen auf „Geteiltes einfügen“. Sonst kannst du ihn direkt hier
        übernehmen.
      </p>
      <button
        type="button"
        className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-line px-5 font-medium active:opacity-80"
        onClick={() => void copy()}
      >
        <Copy size={20} aria-hidden />
        Link kopieren
      </button>
      {copied && (
        <p role="status" className="mt-3 text-center text-sm text-muted">
          {copied}
        </p>
      )}
    </section>
  )
}
