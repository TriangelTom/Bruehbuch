import { useLiveQuery } from 'dexie-react-hooks'
import { ClipboardPaste, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { BeanThumb } from '../components/BeanPhoto'
import { buttonStyles, Choice, EmptyState, PageHeader } from '../components/ui'
import { listBeans } from '../db/beans'
import type { Bean } from '../db/types'
import { roastAge } from '../lib/date'

export function BeansPage() {
  const [view, setView] = useState<'active' | 'archive'>('active')
  const data = useLiveQuery(async () => ({ active: await listBeans(false), archive: await listBeans(true) }))
  if (!data) return <PageHeader title="Bohnen" />

  const beans = data[view]
  return (
    <>
      <PageHeader
        title="Bohnen"
        action={
          <Link
            to="/bohnen/neu"
            className="flex h-12 items-center gap-1.5 rounded-xl bg-surface px-4 font-medium active:bg-line"
          >
            <Plus size={20} aria-hidden />
            Bohne
          </Link>
        }
      />

      {(data.archive.length > 0 || view === 'archive') && (
        <div className="mb-6">
          <Choice
            label="Anzeigen"
            value={view}
            onChange={setView}
            options={[
              { value: 'active', label: `Aktiv (${data.active.length})` },
              { value: 'archive', label: `Archiv (${data.archive.length})` },
            ]}
          />
        </div>
      )}

      {beans.length > 0 ? (
        <ul className="-mx-2">
          {beans.map((bean) => (
            <BeanRow key={bean.id} bean={bean} />
          ))}
        </ul>
      ) : view === 'archive' ? (
        <EmptyState title="Archiv ist leer">Leere Packungen kannst du auf der Seite der Bohne archivieren.</EmptyState>
      ) : (
        <>
          <EmptyState title="Keine aktiven Bohnen">
            Leg deine Packung an. Nur der Name ist nötig, den Rest kannst du später ergänzen.
          </EmptyState>
          <Link to="/bohnen/neu" className={buttonStyles.primary}>
            Bohne anlegen
          </Link>
        </>
      )}
      {view === 'active' && (
        <Link to="/geteilt" className={`${buttonStyles.secondary} ${beans.length > 0 ? 'mt-8' : 'mt-2'}`}>
          <ClipboardPaste size={20} aria-hidden />
          Geteiltes einfügen
        </Link>
      )}
    </>
  )
}

function BeanRow({ bean }: { bean: Bean }) {
  return (
    <li>
      <Link to={`/bohnen/${bean.id}`} className="flex items-center gap-4 rounded-2xl p-2 active:bg-surface">
        <BeanThumb photoId={bean.photoId} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-medium">{bean.name}</span>
          {bean.roaster && <span className="block truncate text-muted">{bean.roaster}</span>}
          {bean.roastDate && <span className="block text-sm text-muted">{roastAge(bean.roastDate)}</span>}
        </span>
      </Link>
    </li>
  )
}
