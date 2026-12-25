import { useLiveQuery } from 'dexie-react-hooks'
import { Download, Share, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import {
  type Backup, BackupError, countBackup, createBackup, type ImportResult, mergeBackup, parseBackup, replaceWithBackup,
} from '../db/backup'
import { db } from '../db/db'
import { formatMoment, todayIso } from '../lib/date'
import { buttonStyles, Section } from './ui'

const LAST_KEY = 'last-backup'

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`

function describe(backup: Backup): string {
  const { beans, brews, recipes, photos } = countBackup(backup)
  return [
    count(beans, 'Bohne', 'Bohnen'),
    count(brews, 'Bezug', 'Bezüge'),
    count(recipes, 'eigenes Rezept', 'eigene Rezepte'),
    count(photos, 'Foto', 'Fotos'),
  ].join(', ')
}

export function BackupSection() {
  const connected = useLiveQuery(async () => Boolean(await db.sync.get('state')))
  return (
    <Section
      title="Backup"
      hint={
        connected
          ? 'Eine zusätzliche Sicherung, falls beim Abgleich einmal etwas Falsches gelöscht wird.'
          : 'Deine Daten liegen nur auf diesem Handy. Sichere sie ab und zu, am besten in iCloud Drive.'
      }
    >
      <ExportPart />
      <ImportPart connected={Boolean(connected)} />
    </Section>
  )
}

function ExportPart() {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [last, setLast] = useState(() => Number(localStorage.getItem(LAST_KEY)) || null)
  const canShare = file !== null && Boolean(navigator.canShare?.({ files: [file] }))

  // Zwei Schritte, weil das iPhone den Teilen-Dialog nur direkt nach einem Antippen öffnet.
  // Bei vielen Fotos wäre das Zusammenstellen dafür zu langsam.
  async function prepare() {
    setBusy(true)
    setError('')
    try {
      const text = await createBackup()
      setFile(new File([text], `bruehbuch-${todayIso()}.json`, { type: 'application/json' }))
    } catch {
      setError('Das Backup konnte nicht erstellt werden.')
    } finally {
      setBusy(false)
    }
  }

  function finish() {
    const now = Date.now()
    localStorage.setItem(LAST_KEY, String(now))
    setLast(now)
    setFile(null)
  }

  async function share() {
    if (!file) return
    try {
      await navigator.share({ files: [file] })
      finish()
    } catch (reason) {
      // Abbrechen ist kein Fehler, die Datei bleibt bereit.
      if (!(reason instanceof DOMException && reason.name === 'AbortError')) {
        setError('Teilen hat nicht geklappt. Speichere die Datei stattdessen.')
      }
    }
  }

  function download() {
    if (!file) return
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    finish()
  }

  return (
    <div className="space-y-2">
      {file ? (
        <>
          {canShare && (
            <button type="button" className={buttonStyles.primary} onClick={() => void share()}>
              <Share size={20} aria-hidden />
              Sichern oder verschicken
            </button>
          )}
          <button
            type="button"
            className={canShare ? buttonStyles.secondary : buttonStyles.primary}
            onClick={download}
          >
            <Download size={20} aria-hidden />
            Datei speichern
          </button>
        </>
      ) : (
        <button type="button" className={buttonStyles.secondary} disabled={busy} onClick={() => void prepare()}>
          <Download size={20} aria-hidden />
          {busy ? 'Wird erstellt …' : 'Backup erstellen'}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p className="text-sm text-muted">{last ? `Letztes Backup: ${formatMoment(last)}` : 'Noch kein Backup gemacht'}</p>
    </div>
  )
}

function ImportPart({ connected }: { connected: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function reset() {
    setBackup(null)
    setConfirmReplace(false)
    setMessage('')
    setError('')
  }

  async function read(file: File | undefined) {
    if (!file) return
    reset()
    try {
      setBackup(parseBackup(await file.text()))
    } catch (reason) {
      setError(reason instanceof BackupError ? reason.message : 'Die Datei konnte nicht gelesen werden.')
    }
  }

  async function run(action: () => Promise<string>) {
    setBusy(true)
    try {
      const done = await action()
      reset()
      setMessage(done)
    } catch {
      setError('Der Import hat nicht geklappt. Es wurde nichts geändert.')
    } finally {
      setBusy(false)
    }
  }

  const summary = ({ added, updated }: ImportResult) =>
    added + updated === 0
      ? 'Alles war schon auf dem neuesten Stand.'
      : `Fertig: ${count(added, 'Eintrag', 'Einträge')} neu, ${updated} aktualisiert.`

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label="Backup-Datei auswählen"
        className="hidden"
        onChange={(event) => {
          void read(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {!backup && (
        <button type="button" className={buttonStyles.secondary} onClick={() => input.current?.click()}>
          <Upload size={20} aria-hidden />
          Backup importieren
        </button>
      )}

      {backup && (
        <div role="group" aria-label="Import" className="space-y-2 rounded-2xl border border-line p-5">
          <p className="font-medium">Stand: {formatMoment(backup.exportedAt)}</p>
          <p className="pb-3 text-muted">{describe(backup)}</p>
          {confirmReplace ? (
            <>
              <p className="pb-2">
                Wirklich alles auf diesem Handy löschen und durch das Backup ersetzen? Das lässt sich nicht rückgängig
                machen.
              </p>
              <button type="button" className={buttonStyles.secondary} onClick={() => setConfirmReplace(false)}>
                Abbrechen
              </button>
              <button
                type="button"
                className={buttonStyles.danger}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await replaceWithBackup(backup)
                    return 'Fertig: Das Backup ist wiederhergestellt.'
                  })
                }
              >
                Alles ersetzen
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className={buttonStyles.primary}
                disabled={busy}
                onClick={() => void run(async () => summary(await mergeBackup(backup)))}
              >
                Zusammenführen
              </button>
              <p className="pb-2 text-sm text-muted">
                Behält alles auf diesem Handy und ergänzt, was im Backup neu oder neuer ist.
              </p>
              {/* Beim nächsten Abgleich käme sonst alles Ersetzte wieder zurück. */}
              {connected ? (
                <p className="pb-2 text-sm text-muted">„Alles ersetzen“ geht nur, wenn der Abgleich beendet ist.</p>
              ) : (
                <button type="button" className={buttonStyles.secondary} onClick={() => setConfirmReplace(true)}>
                  Alles ersetzen …
                </button>
              )}
              <button type="button" className={buttonStyles.secondary} onClick={reset}>
                Abbrechen
              </button>
            </>
          )}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
