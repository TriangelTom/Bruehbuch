import { EmptyState, PageHeader } from '../components/ui'

export function HistoryPage() {
  return (
    <>
      <PageHeader title="Verlauf" />
      <EmptyState title="Noch keine Bezüge">Sobald du Bezüge speichern kannst, stehen sie hier.</EmptyState>
    </>
  )
}
