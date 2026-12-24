import { EmptyState, PageHeader } from '../components/ui'

export function BeansPage() {
  return (
    <>
      <PageHeader title="Bohnen" />
      <EmptyState title="Noch keine Bohnen">Das Anlegen von Bohnen kommt im nächsten Schritt.</EmptyState>
    </>
  )
}
