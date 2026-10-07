import { useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { EQUIPMENT } from '../../db/content'
import { createCustomExercise, updateCustomExercise } from '../../db/operations'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { parseNonNegative } from '../../lib/num'
import {
  CUSTOM_EXERCISE_CATEGORIES,
  CUSTOM_EXERCISE_CATEGORY,
  CUSTOM_EXERCISE_DEFAULT_TRACKING_METRIC,
  CUSTOM_EXERCISE_DEFAULT_LATERALITY,
  CUSTOM_EXERCISE_LATERALITIES,
  isCustomExerciseCategory,
  type CustomExerciseCategory,
  type CustomExerciseInput,
} from '../../lib/customExercise'
import { formatErrorMessage, reportError } from '../../ui/errors'
import { Button } from '../../ui'
import type { Exercise } from '../../types'

interface CustomExerciseFormProps {
  initial?: Exercise
  onSaved: (id: string) => void
  onCancel: () => void
}

function primaryMuscleId(exercise: Exercise | undefined): number {
  return exercise?.muscles.find((muscle) => muscle.role === 'primary')?.muscleGroupId ?? 1
}

function secondaryMuscleIds(exercise: Exercise | undefined): Set<number> {
  return new Set(
    exercise?.muscles
      .filter((muscle) => muscle.role === 'secondary')
      .map((muscle) => muscle.muscleGroupId) ?? [],
  )
}

function bodyweightContributionPercent(exercise: Exercise | undefined): string {
  const fraction = exercise?.bodyweightLoadFraction
  return fraction == null ? '' : String(Number((fraction * 100).toFixed(2)))
}

const CATEGORY_LABELS: Record<CustomExerciseCategory, string> = {
  strength: 'Strength',
  cardio: 'Cardio',
  stretching: 'Stretching',
}

export default function CustomExerciseForm({ initial, onSaved, onCancel }: CustomExerciseFormProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [exerciseNote, setExerciseNote] = useState(initial?.note ?? '')
  const [aliases, setAliases] = useState(initial?.aliases?.join('\n') ?? '')
  const [category, setCategory] = useState<CustomExerciseCategory>(() =>
    isCustomExerciseCategory(initial?.category) ? initial.category : CUSTOM_EXERCISE_CATEGORY,
  )
  const [force, setForce] = useState(initial?.force ?? '')
  const [level, setLevel] = useState<Exercise['level']>(initial?.level ?? 'beginner')
  const [mechanic, setMechanic] = useState<NonNullable<Exercise['mechanic']> | ''>(initial?.mechanic ?? '')
  const [equipment, setEquipment] = useState(initial?.equipment ?? '')
  const [bodyweightPercent, setBodyweightPercent] = useState(bodyweightContributionPercent(initial))
  const [trackingMetric, setTrackingMetric] = useState(initial?.trackingMetric ?? CUSTOM_EXERCISE_DEFAULT_TRACKING_METRIC)
  const [laterality, setLaterality] = useState(initial?.laterality ?? CUSTOM_EXERCISE_DEFAULT_LATERALITY)
  const [primaryId, setPrimaryId] = useState(primaryMuscleId(initial))
  const [secondaryIds, setSecondaryIds] = useState<Set<number>>(() => secondaryMuscleIds(initial))
  const [instructions, setInstructions] = useState(initial?.instructions.join('\n') ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function toggleSecondary(id: number) {
    setSecondaryIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function changePrimary(id: number) {
    setPrimaryId(id)
    setSecondaryIds((current) => {
      const next = new Set(current)
      next.delete(id)
      return next
    })
  }

  async function save() {
    if (saving) return
    setSaving(true)
    setError(null)
    const input: CustomExerciseInput = {
      name,
      note: exerciseNote || null,
      aliases: aliases.split(/\r?\n/),
      category,
      force: force || null,
      level,
      mechanic: mechanic || null,
      equipment: equipment || null,
      bodyweightLoadFraction: category === 'strength'
        ? (() => {
          const percent = parseNonNegative(bodyweightPercent)
          return percent == null ? null : percent / 100
        })()
        : undefined,
      trackingMetric: category === 'strength' ? trackingMetric : undefined,
      laterality: category === 'strength' ? laterality : undefined,
      instructions: instructions.split(/\r?\n/),
      primaryMuscleGroupId: primaryId,
      secondaryMuscleGroupIds: [...secondaryIds],
    }
    try {
      if (initial) {
        await updateCustomExercise(initial.id, input)
        onSaved(initial.id)
      } else {
        onSaved(await createCustomExercise(input))
      }
    } catch (err) {
      const action = { label: 'Retry', onClick: () => void save() }
      reportError(err, 'Could not save custom exercise', action)
      setError(formatErrorMessage(err, 'Could not save custom exercise', action))
    } finally {
      setSaving(false)
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await save()
  }

  return (
    <form onSubmit={submit} className="ol-card flex flex-col gap-4 p-4">
      <div>
        <h2 className="ol-card-title text-ink">
          {initial ? 'Edit custom exercise' : 'Create custom exercise'}
        </h2>
        <p className="mt-1 text-xs text-muted-deep">
          Custom exercises use the same canonical muscle and logging rules as the bundled library.
        </p>
      </div>

      <label className="text-sm text-muted">
        Name
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          autoFocus
          className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent"
        />
      </label>

      <label className="text-sm text-muted">
        Exercise note (optional)
        <textarea
          aria-label="Exercise note"
          value={exerciseNote}
          onChange={(event) => setExerciseNote(event.target.value)}
          rows={2}
          placeholder="A cue or setup detail to remember while logging"
          className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent"
        />
        <span className="mt-1 block text-xs text-muted-deep">
          Shown on the exercise detail and active logging cards; per-set notes stay attached to logged sets.
        </span>
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="text-sm text-muted">
          Category
          <select
            aria-label="Exercise category"
            value={category}
            onChange={(event) => setCategory(event.target.value as CustomExerciseCategory)}
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            {CUSTOM_EXERCISE_CATEGORIES.map((value) => (
              <option key={value} value={value}>{CATEGORY_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted">
          Primary muscle
          <select
            aria-label="Primary muscle"
            value={primaryId}
            onChange={(event) => changePrimary(Number(event.target.value))}
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            {MUSCLE_GROUPS.map((muscle) => (
              <option key={muscle.id} value={muscle.id}>{muscle.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted">
          Equipment
          <input
            aria-label="Equipment"
            list="custom-exercise-equipment"
            value={equipment}
            onChange={(event) => setEquipment(event.target.value)}
            placeholder="e.g. landmine"
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent"
          />
          <datalist id="custom-exercise-equipment">
            {EQUIPMENT.map((item) => <option key={item} value={item} />)}
          </datalist>
        </label>
      </div>

      {category === 'strength' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="text-sm text-muted">
            Primary tracking metric
            <select
              aria-label="Primary tracking metric"
              value={trackingMetric}
              onChange={(event) => setTrackingMetric(event.target.value as NonNullable<Exercise['trackingMetric']>)}
              className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            >
              <option value="reps">Reps</option>
              <option value="weight">Weight</option>
            </select>
            <span className="mt-1 block text-xs text-muted-deep">
              Sets keep both reps and load available; this chooses the primary cue in the logger.
            </span>
          </label>
          <label className="text-sm text-muted">
            Laterality
            <select
              aria-label="Exercise laterality"
              value={laterality}
              onChange={(event) => setLaterality(event.target.value as NonNullable<Exercise['laterality']>)}
              className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            >
              {CUSTOM_EXERCISE_LATERALITIES.map((value) => (
                <option key={value} value={value}>
                  {value === 'bilateral' ? 'Bilateral' : 'Unilateral'}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted-deep">
              Unilateral rows ask for Left or Right on each logged set.
            </span>
          </label>
          <label className="text-sm text-muted">
            Bodyweight contribution (percent)
            <input
              aria-label="Bodyweight contribution (percent)"
              type="number"
              min="0"
              max="125"
              step="0.5"
              inputMode="decimal"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              value={bodyweightPercent}
              onChange={(event) => setBodyweightPercent(event.target.value)}
              placeholder="Default"
              className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent"
            />
            <span className="mt-1 block text-xs text-muted-deep">
              Optional. Used for unloaded/body-only strength exercises; blank keeps the shared estimate.
            </span>
          </label>
        </div>
      )}

      {category !== 'strength' && (
        <p className="-mt-2 text-xs text-muted-deep">
          This activity uses duration-based logging and stays available for manual workouts; the generator does not auto-recommend custom activities.
        </p>
      )}

      <label className="text-sm text-muted">
        Alternate names (one per line)
        <textarea
          aria-label="Alternate names"
          value={aliases}
          onChange={(event) => setAliases(event.target.value)}
          rows={3}
          placeholder="Names you may use when searching or importing CSV data"
          className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent"
        />
        <span className="mt-1 block text-xs text-muted-deep">
          Optional. The canonical name and exercise id stay unchanged; duplicate names are removed when saved.
        </span>
      </label>

      <fieldset>
        <legend className="text-sm text-muted">Secondary muscles</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MUSCLE_GROUPS.filter((muscle) => muscle.id !== primaryId).map((muscle) => (
            <label key={muscle.id} className="flex items-center gap-2 rounded-lg border border-ink/10 px-2.5 py-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={secondaryIds.has(muscle.id)}
                onChange={() => toggleSecondary(muscle.id)}
              />
              {muscle.name}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="text-sm text-muted">
          Level
          <select
            aria-label="Level"
            value={level}
            onChange={(event) => setLevel(event.target.value as Exercise['level'])}
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="expert">Expert</option>
          </select>
        </label>
        <label className="text-sm text-muted">
          Mechanic
          <select
            aria-label="Mechanic"
            value={mechanic}
            onChange={(event) => setMechanic(event.target.value as NonNullable<Exercise['mechanic']> | '')}
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            <option value="">Not specified</option>
            <option value="compound">Compound</option>
            <option value="isolation">Isolation</option>
          </select>
        </label>
        <label className="text-sm text-muted">
          Force
          <select
            aria-label="Force"
            value={force}
            onChange={(event) => setForce(event.target.value)}
            className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            <option value="">Not specified</option>
            <option value="push">Push</option>
            <option value="pull">Pull</option>
            <option value="static">Static</option>
          </select>
        </label>
      </div>

      <label className="text-sm text-muted">
        Instructions (one step per line)
        <textarea
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          rows={4}
          className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent"
        />
      </label>

      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <Button
          variant="primary"
          size="md"
          radius="lg"
          type="submit"
          disabled={saving}
          className="flex-1"
        >
          {saving ? 'Saving...' : initial ? 'Save changes' : 'Create exercise'}
        </Button>
        <Button
          variant="outline"
          size="md"
          radius="lg"
          type="button"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}
