import { EmptyState, PageHeader } from '../components/ui'

export function NewBrewPage() {
  return (
    <>
      <PageHeader title="Neuer Bezug" />
      <EmptyState title="Kommt in Schritt 3">Hier erfasst du bald einen Bezug mit wenigen Tippern.</EmptyState>
    </>
  )
}
