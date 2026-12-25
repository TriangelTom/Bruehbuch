import { useLiveQuery } from 'dexie-react-hooks'
import { Heart, Pencil, Play, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BackHeader, buttonStyles, ConfirmDelete, EmptyState } from '../components/ui'
import { getBrew } from '../db/brews'
import { changedOriginal, deleteRecipe, getRecipe, restoreOriginal, setFavorite } from '../db/recipes'
import type { RecipeStep } from '../db/types'
import { beep, prepareBeep } from '../lib/beep'
import { RECIPE_KIND_LABELS } from '../lib/labels'
import { formatSeconds } from '../lib/number'
import { timerPosition } from '../lib/recipe'
import { useStopwatch } from '../lib/stopwatch'

const iconLink = 'grid size-12 shrink-0 place-items-center rounded-full text-muted active:bg-surface'

export function RecipeDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const recipe = await getRecipe(id)
    if (!recipe) return null
    return { recipe, source: recipe.sourceBrewId ? await getBrew(recipe.sourceBrewId) : null }
  }, [id])

  if (data === undefined) return <BackHeader to="/rezepte" title="" />
  if (data === null) {
    return (
      <>
        <BackHeader to="/rezepte" title="Rezept" />
        <EmptyState title="Nicht gefunden">Dieses Rezept gibt es nicht mehr.</EmptyState>
      </>
    )
  }

  const { recipe, source } = data
  return (
    <>
      <BackHeader
        to="/rezepte"
        title={recipe.name}
        action={
          <div className="-mr-3 flex">
            <button
              type="button"
              aria-label="Favorit"
              aria-pressed={recipe.favorite}
              className={iconLink}
              onClick={() => void setFavorite(recipe.id, !recipe.favorite)}
            >
              <Heart size={22} aria-hidden className={recipe.favorite ? 'fill-accent text-accent' : ''} />
            </button>
            <Link to={`/rezepte/${recipe.id}/bearbeiten`} aria-label="Bearbeiten" className={iconLink}>
              <Pencil size={22} aria-hidden />
            </Link>
          </div>
        }
      />
      <p className="-mt-6 mb-8 text-muted">
        {RECIPE_KIND_LABELS[recipe.method]}
        {recipe.description && <span className="mt-2 block whitespace-pre-wrap">{recipe.description}</span>}
      </p>

      {recipe.ingredients.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-1 text-lg font-semibold">Zutaten</h2>
          <ul className="divide-y divide-line">
            {recipe.ingredients.map((ingredient, index) => (
              <li key={index} className="py-3">
                {ingredient}
              </li>
            ))}
          </ul>
        </section>
      )}
      {recipe.steps.length > 0 && <Steps steps={recipe.steps} />}

      <div className="space-y-2">
        {recipe.method !== 'syrup' && (
          <Link
            to={source ? `/bezug/neu?von=${source.id}` : `/bezug/neu?methode=${recipe.method}`}
            className={buttonStyles.primary}
          >
            Bezug erfassen
          </Link>
        )}
        {changedOriginal(recipe) && (
          <button type="button" className={buttonStyles.secondary} onClick={() => void restoreOriginal(recipe)}>
            Original wiederherstellen
          </button>
        )}
        {!recipe.builtIn && (
          <ConfirmDelete
            label="Rezept löschen"
            question="Dieses Rezept löschen? Das lässt sich nicht rückgängig machen."
            onConfirm={async () => {
              await deleteRecipe(recipe.id)
              navigate('/rezepte', { replace: true })
            }}
          />
        )}
      </div>
    </>
  )
}

function Steps({ steps }: { steps: RecipeStep[] }) {
  const watch = useStopwatch()
  const [startIndex, setStartIndex] = useState(0)
  const position = watch.running ? timerPosition(steps, startIndex, watch.elapsed) : null

  // Signal, sobald ein Timer abläuft: beim Wechsel zum nächsten Schritt und ganz am Ende.
  const signal = position ? position.index - startIndex + Number(position.done) : 0
  useEffect(() => {
    if (signal > 0) beep()
  }, [signal])

  function start(index: number) {
    prepareBeep()
    setStartIndex(index)
    watch.start()
  }

  return (
    <section className="mb-10">
      <h2 className="mb-3 text-lg font-semibold">Schritte</h2>
      <ol className="space-y-6">
        {steps.map((step, index) => {
          const active = position?.index === index ? position : null
          return (
            <li key={index} className="flex gap-4">
              <span
                aria-hidden
                className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-medium tabular-nums ${
                  active ? 'bg-accent text-on-accent' : 'bg-surface text-muted'
                }`}
              >
                {index + 1}
              </span>
              <div className="min-w-0 flex-1 pt-1">
                <p className="break-words whitespace-pre-wrap">{step.text}</p>
                {step.timerSeconds &&
                  (active ? (
                    <button
                      type="button"
                      onClick={() => watch.stop()}
                      className="mt-3 flex h-16 w-full items-center justify-between rounded-xl bg-accent px-5 text-on-accent"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <Square size={20} fill="currentColor" aria-hidden />
                        {active.done ? 'Fertig' : 'Stopp'}
                      </span>
                      <span role="timer" className="text-3xl font-semibold tabular-nums">
                        {formatSeconds(active.elapsed)}
                        <span className="text-base font-normal"> / {formatSeconds(step.timerSeconds)}</span>
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => start(index)}
                      className="mt-3 flex h-13 items-center gap-2 rounded-xl bg-surface px-5 font-medium tabular-nums active:bg-line"
                    >
                      <Play size={18} fill="currentColor" aria-hidden />
                      Timer {formatSeconds(step.timerSeconds)}
                    </button>
                  ))}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
