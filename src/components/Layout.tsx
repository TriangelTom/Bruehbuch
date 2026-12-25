import { Bean, BookOpen, History, House, type LucideIcon, Plus } from 'lucide-react'
import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { UpdateBanner } from './UpdateBanner'

function useScrollToTop() {
  const { pathname } = useLocation()
  // Klammern sind wichtig: scrollTo liefert in neuen Browsern ein Promise, das React nicht als Rückgabe verträgt.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
}

const frame = 'mx-auto max-w-lg pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]'
const content = 'px-5 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-[calc(env(safe-area-inset-bottom)+7rem)]'

/** Rahmen für Formulare: ohne Navigation, damit unten Platz für den Speichern-Knopf ist. */
export function FormLayout() {
  useScrollToTop()
  return (
    <div className={frame}>
      <main className={content}>
        <Outlet />
      </main>
    </div>
  )
}

export function Layout() {
  useScrollToTop()
  return (
    <div className={frame}>
      <main className={content}>
        <UpdateBanner />
        <Outlet />
      </main>

      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid h-18 max-w-lg grid-cols-5 items-stretch px-1">
          <Tab to="/" icon={House} label="Start" />
          <Tab to="/bohnen" icon={Bean} label="Bohnen" />
          <NavLink
            to="/bezug/neu"
            className="flex flex-col items-center justify-end gap-1 pb-3 text-xs font-medium whitespace-nowrap text-accent"
          >
            <span className="-mt-7 grid size-15 place-items-center rounded-full bg-accent text-on-accent ring-6 ring-canvas active:opacity-80">
              <Plus size={30} aria-hidden />
            </span>
            Neuer Bezug
          </NavLink>
          <Tab to="/rezepte" icon={BookOpen} label="Rezepte" />
          <Tab to="/verlauf" icon={History} label="Verlauf" />
        </div>
      </nav>
    </div>
  )
}

function Tab({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className="flex flex-col items-center justify-end gap-1 pb-3 text-xs text-muted aria-[current=page]:font-medium aria-[current=page]:text-accent"
    >
      <Icon size={24} aria-hidden />
      {label}
    </NavLink>
  )
}
