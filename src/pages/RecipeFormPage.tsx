import { ArrowUp, Plus, X } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import {
  BackHeader, buttonStyles, Choice, EmptyState, NumberField, SAVE_ERROR, SaveBar, TextInput,
} from '../components/ui'
import { getBrew } from '../db/brews'
import { db } from '../db/db'
import { getRecipe, saveRecipe } from '../db/recipes'
import type { RecipeStep } from '../db/types'
import { newId } from '../lib/id'
import { RECIPE_KIND_OPTIONS } from '../lib/labels'
import { recipeFromBrew, type RecipeInput } from '../lib/recipe'

const EMPTY: RecipeInput = {
  name: '',
  method: 'espresso',
  description: '',
  ingredients: [],
  steps: [{ text: '', timerSeconds: null }],
  sourceBrewId: null,
}

async function loadInitial(id: string | undefined, brewId: string | null, kind: string | null): Promise<RecipeInput | 'not-found'> {
  if (id) return (await getRecipe(id)) ?? 'not-found'
  const method = RECIPE_KIND_OPTIONS.find((option) => option.value === kind)?.value ?? EMPTY.method
  const brew = brewId ? await getBrew(brewId) : null
  const bean = brew && (await db.beans.get(brew.beanId))
  return bean ? recipeFromBrew(brew, bean, await db.grinders.get(brew.grinderId)) : { ...EMPTY, method }
}

export function RecipeFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const brewId = params.get('bezug')
  const kind = params.get('methode')
  const [initial, setInitial] = useState<RecipeInput | 'not-found' | null>(null)

  useEffect(() => {
    let active = true
    setInitial(null)
    void loadInitial(id, brewId, kind).then((result) => active && setInitial(result))
    return () => {
      active = false
    }
  }, [id, brewId, kind])

  if (initial === null) return null
  if (initial === 'not-found') {
    return (
      <>
        <BackHeader to="/rezepte" title="Rezept" />
        <EmptyState title="Nicht gefunden">Dieses Rezept gibt es nicht mehr.</EmptyState>
      </>
    )
  }
  const back = id ? `/rezepte/${id}` : brewId ? `/verlauf/${brewId}` : '/rezepte'
  return <RecipeForm id={id ?? null} initial={initial} back={back} />
}

/** Schritte brauchen im Formular eine eigene Kennung, damit beim Umsortieren der Text mitwandert. */
type DraftStep = RecipeStep & { key: string }

function RecipeForm({ id, initial, back }: { id: string | null; initial: RecipeInput; back: string }) {
  const navigate = useNavigate()
  const [name, setName] = useState(initial.name)
  const [method, setMethod] = useState(initial.method)
  const [description, setDescription] = useState(initial.description)
  const [ingredients, setIngredients] = useState(initial.ingredients.join('\n'))
  const [steps, setStepsState] = useState<DraftStep[]>(() => initial.steps.map((step) => ({ ...step, key: newId() })))
  // Immer der neueste Stand, auch wenn ein Timer-Feld erst beim Tippen auf „Speichern" verlassen wird.
  const latestSteps = useRef(steps)
  const [tried, setTried] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const nameError = name.trim() ? '' : 'Bitte gib einen Namen ein.'

  function setSteps(change: (steps: DraftStep[]) => DraftStep[]) {
    latestSteps.current = change(latestSteps.current)
    setStepsState(latestSteps.current)
  }
  const changeStep = (key: string, changes: Partial<RecipeStep>) =>
    setSteps((all) => all.map((step) => (step.key === key ? { ...step, ...changes } : step)))
  const moveUp = (index: number) =>
    setSteps((all) => {
      const next = [...all]
      ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
      return next
    })

  async function submit(event: FormEvent) {
    event.preventDefault()
    setTried(true)
    if (saving) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (nameError) {
      window.scrollTo(0, 0)
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const savedId = await saveRecipe(id, {
        name: name.trim(),
        method,
        description: description.trim(),
        ingredients: ingredients.split('\n').map((line) => line.trim()).filter(Boolean),
        steps: latestSteps.current
          .map(({ text, timerSeconds }) => ({ text: text.trim(), timerSeconds: timerSeconds || null }))
          .filter((step) => step.text),
        sourceBrewId: initial.sourceBrewId,
      })
      navigate(`/rezepte/${savedId}`, { replace: true })
    } catch {
      setSaveError(SAVE_ERROR)
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <BackHeader to={back} title={id ? 'Rezept bearbeiten' : 'Neues Rezept'} />
      <div className="space-y-6">
        <TextInput label="Name" value={name} onChange={setName} error={tried ? nameError : ''} />
        <Choice label="Art" value={method} onChange={setMethod} options={RECIPE_KIND_OPTIONS} />
        <TextInput label="Kurzbeschreibung" value={description} onChange={setDescription} />
        <TextInput label="Zutaten, eine pro Zeile" multiline value={ingredients} onChange={setIngredients} />

        <section>
          <h2 className="text-lg font-semibold">Schritte</h2>
          <p className="mt-1 mb-4 text-sm text-muted">
            Haben mehrere Schritte hintereinander einen Timer, laufen sie von selbst weiter.
          </p>
          <div className="space-y-6">
            {steps.map((step, index) => (
              <div key={step.key} role="group" aria-label={`Schritt ${index + 1}`} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Schritt {index + 1}</span>
                  <span className="-mr-3 flex text-muted">
                    {index > 0 && (
                      <button
                        type="button"
                        aria-label={`Schritt ${index + 1} nach oben`}
                        onClick={() => moveUp(index)}
                        className="grid size-12 place-items-center rounded-full active:bg-surface"
                      >
                        <ArrowUp size={20} aria-hidden />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Schritt ${index + 1} entfernen`}
                      onClick={() => setSteps((all) => all.filter((other) => other.key !== step.key))}
                      className="grid size-12 place-items-center rounded-full active:bg-surface"
                    >
                      <X size={20} aria-hidden />
                    </button>
                  </span>
                </div>
                <textarea
                  aria-label={`Text für Schritt ${index + 1}`}
                  rows={2}
                  value={step.text}
                  onChange={(event) => changeStep(step.key, { text: event.target.value })}
                  className="block w-full rounded-xl bg-surface px-4 py-3 text-base"
                />
                <NumberField
                  label="Timer"
                  hint={step.timerSeconds ? undefined : 'ohne'}
                  asTime
                  // Sirup köchelt minutenlang, beim Kaffee geht es um Sekunden.
                  step={method === 'syrup' ? 60 : 5}
                  fallback={method === 'syrup' ? 300 : 30}
                  value={step.timerSeconds || null}
                  onChange={(seconds) => changeStep(step.key, { timerSeconds: seconds || null })}
                />
              </div>
            ))}
            <button
              type="button"
              className={buttonStyles.secondary}
              onClick={() => setSteps((all) => [...all, { key: newId(), text: '', timerSeconds: null }])}
            >
              <Plus size={20} aria-hidden />
              Schritt
            </button>
          </div>
        </section>
      </div>
      <SaveBar saving={saving} error={saveError} />
    </form>
  )
}
