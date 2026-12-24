import { EmptyState, PageHeader } from '../components/ui'

export function RecipesPage() {
  return (
    <>
      <PageHeader title="Rezepte" />
      <EmptyState title="Noch keine Rezepte">Das Rezeptbuch kommt in Schritt 5.</EmptyState>
    </>
  )
}
