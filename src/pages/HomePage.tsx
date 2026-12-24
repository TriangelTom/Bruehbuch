import { Settings } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState, PageHeader } from '../components/ui'

export function HomePage() {
  return (
    <>
      <PageHeader
        title="Brühbuch"
        action={
          <Link
            to="/einstellungen"
            aria-label="Einstellungen"
            className="-mr-3 grid size-12 place-items-center rounded-full text-muted active:bg-surface"
          >
            <Settings size={24} aria-hidden />
          </Link>
        }
      />
      <EmptyState title="Noch kein bestes Setup">
        Hier stehen später deine aktuelle Bohne, dein bestes Setup und dein letzter Bezug.
      </EmptyState>
    </>
  )
}
