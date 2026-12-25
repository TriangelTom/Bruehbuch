import { useLiveQuery } from 'dexie-react-hooks'
import { Heart, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Choice, EmptyState, PageHeader } from '../components/ui'
import { listRecipes } from '../db/recipes'
import { RECIPE_KIND_LABELS, RECIPE_KIND_OPTIONS } from '../lib/labels'
import { matchesSearch } from '../lib/recipe'

export function RecipesPage() {
  const [params, setParams] = useSearchParams()
  const [filter, setFilterState] = useState({
    search: params.get('suche') ?? '',
    method: params.get('methode') ?? 'all',
  })
  const { search, method } = filter
  const recipes = useLiveQuery(listRecipes)

  // Die Adresse merkt sich den Filter nur für den Rückweg aus einem Rezept. Sie zieht verzögert nach
  // und würde als einzige Quelle beim schnellen Tippen Buchstaben verschlucken.
  function setFilter(changes: Partial<typeof filter>) {
    const next = { ...filter, ...changes }
    setFilterState(next)
    setParams(
      { ...(next.search && { suche: next.search }), ...(next.method !== 'all' && { methode: next.method }) },
      { replace: true },
    )
  }

  const visible = recipes?.filter(
    (recipe) => (method === 'all' || recipe.method === method) && matchesSearch(recipe, search),
  )

  return (
    <>
      <PageHeader
        title="Rezepte"
        action={
          <Link
            to={method === 'all' ? '/rezepte/neu' : `/rezepte/neu?methode=${method}`}
            className="flex h-12 items-center gap-1.5 rounded-xl bg-surface px-4 font-medium active:bg-line"
          >
            <Plus size={20} aria-hidden />
            Rezept
          </Link>
        }
      />
      <div className="mb-6 space-y-3">
        <div className="relative">
          <Search size={20} aria-hidden className="pointer-events-none absolute top-4 left-4 text-muted" />
          <input
            type="search"
            aria-label="Rezepte durchsuchen"
            placeholder="Name oder Zutat"
            autoComplete="off"
            enterKeyHint="search"
            value={search}
            onChange={(event) => setFilter({ search: event.target.value })}
            onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
            className="block h-13 w-full appearance-none rounded-xl bg-surface pr-4 pl-12 text-base placeholder:text-muted"
          />
        </div>
        <Choice
          label="Art"
          hideLabel
          value={method}
          onChange={(value) => setFilter({ method: value })}
          options={[{ value: 'all', label: 'Alle' }, ...RECIPE_KIND_OPTIONS]}
        />
      </div>

      {visible &&
        (visible.length > 0 ? (
          <ul className="-mx-3">
            {visible.map((recipe) => (
              <li key={recipe.id}>
                <Link to={`/rezepte/${recipe.id}`} className="block rounded-2xl p-3 active:bg-surface">
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate text-lg font-medium">{recipe.name}</span>
                    {recipe.favorite && (
                      <Heart size={18} role="img" aria-label="Favorit" className="shrink-0 fill-accent text-accent" />
                    )}
                  </span>
                  <span className="block truncate text-muted">
                    {recipe.description || RECIPE_KIND_LABELS[recipe.method]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nichts gefunden">Versuch ein anderes Wort oder tippe oben auf „Alle“.</EmptyState>
        ))}
    </>
  )
}
