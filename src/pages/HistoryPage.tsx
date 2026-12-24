import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router'
import { BrewRow } from '../components/brew'
import { Choice, EmptyState, PageHeader, SelectField } from '../components/ui'
import { listBeans } from '../db/beans'
import { listBrews } from '../db/brews'
import type { Method } from '../db/types'
import { METHOD_OPTIONS } from '../lib/labels'

export function HistoryPage() {
  // Filter stehen in der Adresse, damit sie nach dem Öffnen eines Bezugs erhalten bleiben.
  const [params, setParams] = useSearchParams()
  const beanId = params.get('bohne') ?? ''
  const methodParam = params.get('methode')
  const method: Method | undefined = methodParam === 'espresso' || methodParam === 'pourover' ? methodParam : undefined

  const data = useLiveQuery(
    async () => ({
      beans: [...(await listBeans(false)), ...(await listBeans(true))],
      brews: await listBrews({ beanId: beanId || undefined, method }),
    }),
    [beanId, method],
  )

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const filtered = Boolean(beanId || method)
  return (
    <>
      <PageHeader title="Verlauf" />
      {data && (filtered || data.brews.length > 0) && (
        <div className="mb-6 space-y-4">
          <Choice
            label="Methode"
            value={method ?? 'all'}
            onChange={(value) => setFilter('methode', value === 'all' ? '' : value)}
            options={[{ value: 'all', label: 'Alle' }, ...METHOD_OPTIONS]}
          />
          <SelectField
            label="Bohne"
            value={beanId}
            onChange={(value) => setFilter('bohne', value)}
            options={[
              { value: '', label: 'Alle Bohnen' },
              ...data.beans.map((bean) => ({ value: bean.id, label: bean.name })),
            ]}
          />
        </div>
      )}
      {data &&
        (data.brews.length > 0 ? (
          <ul className="-mx-3 space-y-1">
            {data.brews.map((entry) => (
              <li key={entry.brew.id}>
                <BrewRow entry={entry} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Keine Bezüge">
            {filtered ? 'Zu dieser Auswahl gibt es noch nichts.' : 'Tippe unten auf „Neuer Bezug“, um den ersten zu erfassen.'}
          </EmptyState>
        ))}
    </>
  )
}
