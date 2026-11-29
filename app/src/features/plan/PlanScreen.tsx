import { useEffect,useRef,useState,type ChangeEvent } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { saveExportText } from '../../lib/saveExport'
import { useLiveQuery } from 'dexie-react-hooks'
import { usePlanConfig,useSettings } from '../../ui/hooks'
import { db,MAX_FOCUS_EXERCISES } from '../../db/db'
import {
applyGymProfile,
archiveProgram,deleteProgram,
deleteGymProfile,duplicateProgram,
exportProgramJson,
importProgramJson,
listGymProfileSummaries,listProgramSummaries,
listTemplateSummaries,renameProgram,
regenerateGeneratedProgram,
restartCompletedProgram,
restoreProgram,
savePlanAsGymProfile,
setActiveProgram,setProgramDeloadMode,setProgramRepScheme,setProgramRirRamp,updateProgramSettings
} from '../../db/operations'
import { PROGRAM_REP_SCHEME_VALUES,REP_SCHEME_DESCRIPTIONS,REP_SCHEME_LABELS } from '../../engines/repScheme'
import { EQUIPMENT } from '../../db/content'
import { localDayKey } from '../../lib/date'
import { LIMITATION_OPTIONS,normalizeLimitationTags } from '../../lib/limitations'
import {
PROGRAM_DEPRIORITIZED_LIMIT,
PROGRAM_FOCUS_POINT_LIMIT,
} from '../../lib/programEmphasis'
import { formatProgramProgress } from '../../lib/programs'
import { matchingBarbellPreset,standardBarbellEquipmentKg } from '../../lib/plates'
import { TRAINING_SPLIT_OPTIONS,trainingSplitOption } from '../../lib/trainingSplits'
import { VARIABILITY_DESCRIPTIONS } from '../../lib/variability'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { reportError,surface } from '../../ui/errors'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import type { ProgramSettingsPatch } from '../../db/operations'
import type {
Experience,
FitnessDiscipline,
Goal,
EquipmentPreference,LimitationTag,ProgramDeloadMode,ProgramRepScheme,TrainingSplit,
Variability
} from '../../types'
import { FrequencyMismatchNote } from './FrequencyMismatchNote'
import { MachineStationEditor } from './MachineStationEditor'
import { DayToggleGrid,Field,Segmented,Toggle,WeightListField } from './PlanFormControls'
import { ProgramCreator } from './ProgramCreator'
import { ProgramDayList } from './ProgramDayList'
import { ProgramSettingsEditor } from './ProgramSettingsEditor'
import { MAX_VISIBLE_FOCUS_EXERCISES,listFocusExerciseOptions,parsePlateList,programEmphasisSummary,programStatusLabel,safeFileNamePart,save,kgForEditing,parseWeightListToKg,storedKgFromTyped,unitWord } from './planShared'

const PLAN_SECTIONS = [
  { id: 'plan-schedule', label: 'Schedule' },
  { id: 'plan-equipment', label: 'Equipment' },
  { id: 'plan-muscles', label: 'Muscles' },
  { id: 'plan-programs', label: 'Programs' },
] as const

export default function PlanScreen() {
  const programFileRef = useRef<HTMLInputElement>(null)
  const programImportTriggerRef = useRef<HTMLButtonElement>(null)
  const plan = usePlanConfig()
  const units = useSettings().units
  const unitName = unitWord(units)
  // Loads are stored in kg (core invariant) but typed and read in the lifter's unit.
  const toDisplay = (kg: number) => kgForEditing(kg, units)
  // The selector options come from the mutable synchronous content view. Keep this live query as
  // an invalidation signal so create/restore/edit/delete operations in another live surface cause
  // an already-mounted Plan/program editor to render against the refreshed custom rows.
  const customExercises = useLiveQuery(() => db.customExercises.toArray(), [])
  const programs = useLiveQuery(() => listProgramSummaries(), [])
  const templates = useLiveQuery(() => listTemplateSummaries(), [])
  const gymProfiles = useLiveQuery(() => listGymProfileSummaries(), [])
  const [busyProgram, setBusyProgram] = useState<string | null>(null)
  const [expandedProgram, setExpandedProgram] = useState<string | null>(null)
  const [editingProgramId, setEditingProgramId] = useState<string | null>(null)
  const [importingProgram, setImportingProgram] = useState(false)
  const [programImportFocusRequest, setProgramImportFocusRequest] = useState(0)
  const [programMessage, setProgramMessage] = useState<string | null>(null)
  const [focusExerciseQuery, setFocusExerciseQuery] = useState('')
  void customExercises
  const focusPointsUsed = plan.focusMuscleTargets.reduce((sum, item) => sum + item.points, 0)
  const limitationTags = normalizeLimitationTags(plan.limitationTags)
  const focusPointsFor = (muscleGroupId: number) =>
    plan.focusMuscleTargets.find((item) => item.muscleGroupId === muscleGroupId)?.points ?? 0
  const programList = programs ?? []
  const focusExerciseIds = plan.focusExerciseIds ?? []
  const selectedFocusIds = new Set(focusExerciseIds)
  const focusQuery = focusExerciseQuery.trim().toLowerCase()
  const focusExerciseOptions = listFocusExerciseOptions()
  const visibleFocusExercises = focusExerciseOptions
    .filter((exercise) =>
      selectedFocusIds.has(exercise.id) ||
      focusQuery === '' ||
      exercise.name.toLowerCase().includes(focusQuery),
    )
    .sort((a, b) => {
      const selectedDifference = Number(selectedFocusIds.has(b.id)) - Number(selectedFocusIds.has(a.id))
      // Stable sort: unselected lifts keep listFocusExerciseOptions' staples-first order.
      return selectedDifference
    })
    .slice(0, MAX_VISIBLE_FOCUS_EXERCISES)

  useEffect(() => {
    if (importingProgram || programImportFocusRequest === 0) return
    programImportTriggerRef.current?.focus()
  }, [importingProgram, programImportFocusRequest])

  function toggleScheduleDay(day: number) {
    const selected = plan.scheduleDays.includes(day)
    const next = selected ? plan.scheduleDays.filter((item) => item !== day) : [...plan.scheduleDays, day]
    save({ scheduleDays: next.length > 0 ? next : plan.scheduleDays })
  }

  function toggleFocusExercise(exerciseId: string) {
    if (selectedFocusIds.has(exerciseId)) {
      save({ focusExerciseIds: focusExerciseIds.filter((id) => id !== exerciseId) })
      return
    }
    if (focusExerciseIds.length >= MAX_FOCUS_EXERCISES) return
    save({ focusExerciseIds: [...focusExerciseIds, exerciseId] })
  }

  function setFocusPoints(muscleGroupId: number, points: number) {
    const current = focusPointsFor(muscleGroupId)
    const remainingWithoutCurrent = PROGRAM_FOCUS_POINT_LIMIT - (focusPointsUsed - current)
    const safePoints = Math.max(0, Math.min(points, remainingWithoutCurrent))
    const focusMuscleTargets = plan.focusMuscleTargets
      .filter((item) => item.muscleGroupId !== muscleGroupId)
      .concat(safePoints > 0 ? [{ muscleGroupId, points: safePoints }] : [])
      .sort((a, b) => a.muscleGroupId - b.muscleGroupId)
    save({
      focusMuscleTargets,
      deprioritizedMuscleGroupIds: plan.deprioritizedMuscleGroupIds.filter(
        (id) => id !== muscleGroupId,
      ),
    })
  }

  function toggleDeprioritized(muscleGroupId: number) {
    const selected = plan.deprioritizedMuscleGroupIds.includes(muscleGroupId)
    if (selected) {
      save({ deprioritizedMuscleGroupIds: plan.deprioritizedMuscleGroupIds.filter((id) => id !== muscleGroupId) })
      return
    }
    if (
      plan.deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT ||
      focusPointsFor(muscleGroupId) > 0
    ) return
    save({ deprioritizedMuscleGroupIds: [...plan.deprioritizedMuscleGroupIds, muscleGroupId] })
  }

  function toggleLimitation(tag: LimitationTag) {
    const next = limitationTags.includes(tag)
      ? limitationTags.filter((item) => item !== tag)
      : [...limitationTags, tag]
    save({ limitationTags: normalizeLimitationTags(next) })
  }

  function saveCurrentGymProfile() {
    const name = prompt('Gym profile name', 'Gym Profile')
    if (name == null) return
    surface(savePlanAsGymProfile(name), 'Could not save gym profile', () => savePlanAsGymProfile(name))
  }

  function removeGymProfile(id: string) {
    if (!confirm('Delete this gym profile?')) return
    surface(deleteGymProfile(id), 'Could not delete gym profile', () => deleteGymProfile(id))
  }

  async function importProgramFile(file: File) {
    try {
      setImportingProgram(true)
      setProgramMessage(null)
      await importProgramJson(await file.text())
      setProgramMessage('Program imported.')
    } catch (err) {
      reportError(err, 'Could not import program', { label: 'Retry', onClick: () => void importProgramFile(file) })
    } finally {
      setImportingProgram(false)
    }
  }

  async function onProgramFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      await importProgramFile(file)
    } finally {
      input.value = ''
      setProgramImportFocusRequest((request) => request + 1)
    }
  }

  async function activateProgram(id: string) {
    if (busyProgram) return
    setBusyProgram(`use:${id}`)
    setProgramMessage(null)
    try {
      await setActiveProgram(id)
      setProgramMessage('Program activated.')
    } catch (err) {
      reportError(err, 'Could not activate program', { label: 'Retry', onClick: () => void activateProgram(id) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function restartProgramUi(id: string, name: string) {
    if (busyProgram || !confirm(`Restart program "${name}" from cycle 1, day 1? Prior workout history will be kept.`)) return
    setBusyProgram(`restart:${id}`)
    setProgramMessage(null)
    try {
      await restartCompletedProgram(id)
      setProgramMessage('Program restarted from cycle 1, day 1.')
    } catch (err) {
      reportError(err, 'Could not restart program', { label: 'Retry', onClick: () => void restartProgramUi(id, name) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function exportProgram(id: string, name: string) {
    if (busyProgram) return
    setBusyProgram(`export:${id}`)
    setProgramMessage(null)
    try {
      const json = await exportProgramJson(id)
      const day = localDayKey(Date.now())
      const exportResult = await saveExportText(
        `hypertrophyos-program-${safeFileNamePart(name)}-${day}.json`,
        json,
        'application/json',
      )
      setProgramMessage(exportResult === 'completed'
        ? 'Program exported.'
        : 'Export canceled. No file was shared.')
    } catch (err) {
      reportError(err, 'Could not export program', { label: 'Retry', onClick: () => void exportProgram(id, name) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function changeProgramDeloadMode(id: string, deloadMode: ProgramDeloadMode) {
    if (busyProgram) return
    setBusyProgram(`deload:${id}`)
    setProgramMessage(null)
    try {
      await setProgramDeloadMode(id, deloadMode)
      setProgramMessage('Scheduled deload updated.')
    } catch (err) {
      reportError(err, 'Could not update scheduled deload', { label: 'Retry', onClick: () => void changeProgramDeloadMode(id, deloadMode) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function changeProgramRepScheme(id: string, repScheme: ProgramRepScheme) {
    if (busyProgram) return
    setBusyProgram(`reps:${id}`)
    setProgramMessage(null)
    try {
      await setProgramRepScheme(id, repScheme)
      setProgramMessage(`Rep scheme updated. ${REP_SCHEME_DESCRIPTIONS[repScheme]}`)
    } catch (err) {
      reportError(err, 'Could not update rep scheme', { label: 'Retry', onClick: () => void changeProgramRepScheme(id, repScheme) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function changeProgramRirRamp(id: string, enabled: boolean) {
    if (busyProgram) return
    setBusyProgram(`rir:${id}`)
    setProgramMessage(null)
    try {
      await setProgramRirRamp(id, enabled)
      setProgramMessage(enabled
        ? 'Effort ramp on: exercises without their own RIR go from RIR 3 to RIR 1 across cycles.'
        : 'Effort ramp off.')
    } catch (err) {
      reportError(err, 'Could not update effort ramp', { label: 'Retry', onClick: () => void changeProgramRirRamp(id, enabled) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function changeProgramSettings(id: string, patch: ProgramSettingsPatch) {
    if (busyProgram) return
    setBusyProgram(`settings:${id}`)
    setProgramMessage(null)
    try {
      await updateProgramSettings(id, patch)
      setEditingProgramId(null)
      setProgramMessage('Program settings updated.')
    } catch (err) {
      reportError(err, 'Could not update program settings', { label: 'Retry', onClick: () => void changeProgramSettings(id, patch) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function regenerateProgramUi(id: string, name: string) {
    if (
      busyProgram ||
      !confirm(
        `Regenerate "${name}" from its stored program intent? This replaces the current future plan. If workout history or cycle edits exist, HypertrophyOS creates a new revision and keeps the prior plan provenance. Existing workouts and logged sets are never changed.`,
      )
    ) {
      return
    }
    setBusyProgram(`regenerate:${id}`)
    setProgramMessage(null)
    try {
      await regenerateGeneratedProgram(id)
      setProgramMessage('Program regenerated from its stored intent.')
    } catch (err) {
      reportError(err, 'Could not regenerate program', { label: 'Retry', onClick: () => void regenerateProgramUi(id, name) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function copyProgram(id: string) {
    if (busyProgram) return
    setBusyProgram(`copy:${id}`)
    setProgramMessage(null)
    try {
      await duplicateProgram(id)
      setProgramMessage('Program duplicated.')
    } catch (err) {
      reportError(err, 'Could not duplicate program', { label: 'Retry', onClick: () => void copyProgram(id) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function renameProgramUi(id: string, current: string) {
    if (busyProgram) return
    const next = prompt('Rename program', current)
    if (next == null) return
    setBusyProgram(`rename:${id}`)
    setProgramMessage(null)
    try {
      await renameProgram(id, next)
      setProgramMessage('Program renamed.')
    } catch (err) {
      reportError(err, 'Could not rename program', { label: 'Retry', onClick: () => void renameProgramUi(id, current) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function archiveProgramUi(id: string, name: string) {
    if (busyProgram || !confirm(`Archive program "${name}"?`)) return
    setBusyProgram(`archive:${id}`)
    setProgramMessage(null)
    try {
      await archiveProgram(id)
      setProgramMessage('Program archived.')
    } catch (err) {
      reportError(err, 'Could not archive program', { label: 'Retry', onClick: () => void archiveProgramUi(id, name) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function restoreProgramUi(id: string) {
    if (busyProgram) return
    setBusyProgram(`restore:${id}`)
    setProgramMessage(null)
    try {
      await restoreProgram(id)
      setProgramMessage('Program restored.')
    } catch (err) {
      reportError(err, 'Could not restore program', { label: 'Retry', onClick: () => void restoreProgramUi(id) })
    } finally {
      setBusyProgram(null)
    }
  }

  async function removeProgram(id: string, name: string) {
    if (
      busyProgram ||
      !confirm(
        `Delete program "${name}"? Programs with workout history must be archived instead; deleting an unstarted program removes its source plan.`,
      )
    ) return
    setBusyProgram(`delete:${id}`)
    setProgramMessage(null)
    try {
      await deleteProgram(id)
      setProgramMessage('Program deleted.')
    } catch (err) {
      reportError(err, 'Could not delete program', { label: 'Retry', onClick: () => void removeProgram(id, name) })
    } finally {
      setBusyProgram(null)
    }
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      <div>
        <h1 className="ol-screen-title text-ink">My plan</h1>
        <p className="text-sm text-muted">Controls how workouts are generated for you.</p>
      </div>

      {/*
        * Jump links: the form runs about twelve phone screens, so each group is one tap away.
        * Everything stays rendered (not collapsed) so no setting is hidden from search or tests.
        */}
      <nav aria-label="Plan sections" className="sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-base/95 px-4 py-2 backdrop-blur-sm max-[374px]:grid max-[374px]:grid-cols-2 max-[374px]:gap-1.5 max-[374px]:overflow-x-hidden">
        {PLAN_SECTIONS.map(({ id, label }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={(e) => {
              e.preventDefault()
              const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
              document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
            }}
            className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-ink/10 px-3 text-xs font-semibold text-muted max-[374px]:justify-center"
          >
            {label}
          </a>
        ))}
      </nav>

      <section id="plan-schedule" aria-labelledby="plan-schedule-title" className="flex scroll-mt-16 flex-col gap-6">
        <h2 id="plan-schedule-title" className="ol-card-title border-t border-ink/[0.07] pt-5 text-ink">Schedule &amp; goals</h2>
        <Field
          label="Training split"
          hint={`${trainingSplitOption(plan.trainingSplit).description} ${trainingSplitOption(plan.trainingSplit).tradeoff}`}
        >
          <Segmented<TrainingSplit>
            value={plan.trainingSplit}
            onChange={(v) => save({ trainingSplit: v })}
            options={TRAINING_SPLIT_OPTIONS}
          />
        </Field>

        <Field label="Goal">
          <Segmented<Goal>
            value={plan.goal}
            onChange={(v) => save({ goal: v })}
            options={[
              { value: 'build_muscle', label: 'Muscle' },
              { value: 'strength', label: 'Strength' },
              { value: 'endurance', label: 'Endurance' },
              { value: 'general', label: 'General' },
            ]}
          />
        </Field>

        <Field
          label="Fitness discipline"
          hint="Shapes exercise selection; your goal still controls rep targets."
        >
          <Segmented<FitnessDiscipline>
            value={plan.fitnessDiscipline}
            onChange={(v) => save({ fitnessDiscipline: v })}
            options={[
              { value: 'general_fitness', label: 'General' },
              { value: 'bodybuilding', label: 'Bodybuilding' },
              { value: 'powerlifting', label: 'Powerlifting' },
              { value: 'olympic_weightlifting', label: 'Olympic' },
            ]}
          />
        </Field>

        <Field
          label="Equipment preference"
          hint="Leans exercise choices toward free weights or machines, among the equipment you have."
        >
          <Segmented<'none' | EquipmentPreference>
            value={plan.equipmentPreference ?? 'none'}
            onChange={(v) => save({ equipmentPreference: v === 'none' ? undefined : v })}
            options={[
              { value: 'none', label: 'No preference' },
              { value: 'free_weights', label: 'Free weights' },
              { value: 'machines', label: 'Machines' },
            ]}
          />
        </Field>

        <Field label="Experience">
          <Segmented<Experience>
            value={plan.experience}
            onChange={(v) => save({ experience: v })}
            options={[
              { value: 'beginner', label: 'Beginner' },
              { value: 'intermediate', label: 'Intermediate' },
              { value: 'advanced', label: 'Advanced' },
            ]}
          />
        </Field>

        <Field
          label="Exercise variability"
          hint={`How much to rotate vs. repeat exercises. ${VARIABILITY_DESCRIPTIONS[plan.exerciseVariability]}`}
        >
          <Segmented<Variability>
            value={plan.exerciseVariability}
            onChange={(v) => save({ exerciseVariability: v })}
            options={[
              { value: 'consistent', label: 'Consistent' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'varied', label: 'Varied' },
            ]}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Workouts per week">
            <input
              type="number"
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              aria-label="Workouts per week"
              min={1}
              max={14}
              defaultValue={plan.workoutsPerWeek}
              onBlur={(e) => save({ workoutsPerWeek: Number(e.target.value) || plan.workoutsPerWeek })}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </Field>
          <Field
            label="Workout time budget (minutes)"
            hint="The generator uses this as a target; your actual workout time may vary."
          >
            <input
              type="number"
              inputMode="numeric"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              aria-label="Workout time budget (minutes)"
              min={10}
              max={180}
              step={5}
              defaultValue={plan.sessionDurationMin}
              onBlur={(e) => save({ sessionDurationMin: Number(e.target.value) || plan.sessionDurationMin })}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </Field>
        </div>

        <Field label="Training days" hint={`${plan.scheduleDays.length} selected`}>
          <DayToggleGrid selectedDays={plan.scheduleDays} onToggle={toggleScheduleDay} />
        </Field>
        <FrequencyMismatchNote
          workoutsPerWeek={plan.workoutsPerWeek}
          dayCount={plan.scheduleDays.length}
          onMatch={() => save({ workoutsPerWeek: plan.scheduleDays.length })}
        />

        <div className="flex flex-col gap-1 rounded-card border border-ink/[0.07] p-3">
          <Toggle label="Focus exercises" on={plan.focusExercisesEnabled} onChange={(v) => save({ focusExercisesEnabled: v })} />
          <Toggle label="Warm-up sets" on={plan.warmupSetsEnabled} onChange={(v) => save({ warmupSetsEnabled: v })} />
          <Toggle label="Circuits & supersets" on={plan.circuitsSupersetsEnabled} onChange={(v) => save({ circuitsSupersetsEnabled: v })} />
          <Toggle label="Timed intervals" on={plan.timedIntervalsEnabled} onChange={(v) => save({ timedIntervalsEnabled: v })} />
          <Toggle label="Cardio" on={plan.cardioEnabled} onChange={(v) => save({ cardioEnabled: v })} />
          <Toggle label="Stretching" on={plan.stretchingEnabled} onChange={(v) => save({ stretchingEnabled: v })} />
          <Toggle
            label="Bodyweight only"
            on={plan.bodyweightOnly}
            onChange={(v) =>
              save(v
                ? { bodyweightOnly: v, equipment: [], activeGymProfileId: null }
                : { bodyweightOnly: v, activeGymProfileId: null })
            }
          />
        </div>
      </section>

      <section id="plan-equipment" aria-labelledby="plan-equipment-title" className="flex scroll-mt-16 flex-col gap-6">
        <h2 id="plan-equipment-title" className="ol-card-title border-t border-ink/[0.07] pt-5 text-ink">Exercises &amp; equipment</h2>
        <Field
          label="Focus lifts"
          hint={`${focusExerciseIds.length}/${MAX_FOCUS_EXERCISES} selected${plan.focusExercisesEnabled ? ' · prioritized when eligible' : ' · turn on Focus exercises to use them'}`}
        >
          <input
            type="search"
            aria-label="Search focus exercises"
            value={focusExerciseQuery}
            onChange={(e) => setFocusExerciseQuery(e.target.value)}
            placeholder="Search strength exercises"
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
          <div role="group" aria-label="Focus exercise choices" className="mt-2 grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {visibleFocusExercises.map((exercise) => {
              const selected = selectedFocusIds.has(exercise.id)
              return (
                /* Deliberate raw exception: selectable exercise cards own their border, padding, and row layout. */
                <button
                  key={exercise.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${selected ? 'Remove' : 'Select'} ${exercise.name} as focus exercise`}
                  disabled={!selected && focusExerciseIds.length >= MAX_FOCUS_EXERCISES}
                  onClick={() => toggleFocusExercise(exercise.id)}
                  className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected ? 'border-accent bg-accent/10 text-ink' : 'border-ink/8 bg-base-deep text-muted'
                  }`}
                >
                  <span className="min-w-0 flex-1 wrap-break-word">{exercise.name}</span>
                  <span className="shrink-0 text-eyebrow uppercase tracking-wide">
                    {selected ? 'Selected' : 'Select'}
                  </span>
                </button>
              )
            })}
          </div>
          {visibleFocusExercises.length === 0 && (
            <EmptyState
              className="mt-2"
              title="No focus exercises match that search"
              description="Try a different search to choose a focus lift."
            />
          )}
          {focusExerciseOptions.length > visibleFocusExercises.length && focusQuery === '' && (
            <p className="mt-2 text-xs text-muted-deep">Search to find another lift.</p>
          )}
        </Field>

        <Field
          label="Gym profiles"
          hint={plan.activeGymProfileId ? 'A saved profile is active for equipment and loading.' : 'Save and reuse equipment setups.'}
        >
          <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] p-3">
            <Button
              size="sm" className="self-start"
              onClick={saveCurrentGymProfile}
            >
              Save current setup
            </Button>
            {(gymProfiles ?? []).length === 0 ? (
              <EmptyState
                className="mt-2"
                title="No saved gym profiles yet"
                description="Save the current setup above to reuse equipment and loading settings."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {(gymProfiles ?? []).map(({ profile, equipment }) => {
                  const active = plan.activeGymProfileId === profile.id
                  const loadLists = [
                    profile.availableWeightsKg,
                    profile.dumbbellWeightsKg,
                    profile.kettlebellWeightsKg,
                    profile.cableWeightsKg,
                    profile.machineWeightsKg,
                    profile.bandResistanceKg ?? [],
                  ].filter((list) => list.length > 0).length
                  return (
                    <div
                      key={profile.id}
                      className={`rounded-lg border px-3 py-2 ${
                        active ? 'border-accent/40 bg-focus' : 'border-ink/[0.07] bg-surface-2'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="min-w-0 wrap-break-word text-sm font-semibold text-ink">{profile.name}</p>
                          <p className="mt-0.5 text-xs text-muted-deep">
                            {profile.bodyweightOnly ? 'Bodyweight only' : equipment.length === 0 ? 'All equipment' : `${equipment.length} equipment`}
                            {' · '}
                            {profile.loadingIncrementKg} kg step
                            {loadLists > 0 ? ` · ${loadLists} load lists` : ''}
                            {(profile.machineStationProfiles?.length ?? 0) > 0
                              ? ` · ${profile.machineStationProfiles?.length} machine stations`
                              : ''}
                            {' · '}
                            {toDisplay(profile.barWeightKg)} {units} bar
                            {profile.availablePlatesKg.length > 0 ? ` · ${profile.availablePlatesKg.length} plates` : ''}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <Button
                            variant="subtle" size="xs" radius="md"
                            onClick={() => surface(
                              applyGymProfile(profile.id),
                              'Could not apply gym profile',
                              () => applyGymProfile(profile.id),
                            )}
                            disabled={active}
                          >
                            {active ? 'Active' : 'Use'}
                          </Button>
                          <Button
                            variant="danger"
                            size="xs"
                            radius="md"
                            onClick={() => removeGymProfile(profile.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </Field>

        <Field label="Equipment" hint={plan.equipment.length === 0 ? 'None selected — all equipment is available.' : `${plan.equipment.length} selected`}>
          <div className="flex flex-wrap gap-1.5">
            {EQUIPMENT.map((eq) => {
              const on = plan.equipment.includes(eq)
              return (
                <Button
                  key={eq}
                  variant={on ? 'selected' : 'secondary'}
                  size="xs"
                  radius="lg"
                  disabled={plan.bodyweightOnly}
                  onClick={() =>
                    save({
                      activeGymProfileId: null,
                      equipment: on ? plan.equipment.filter((x) => x !== eq) : [...plan.equipment, eq],
                    })
                  }
                  // Matches the capitalization every equipment-displaying screen already uses; the
                  // stored value stays the dataset's lowercase id.
                  className="capitalize"
                >
                  {eq}
                </Button>
              )
            })}
          </div>
        </Field>

        <Field label="Loading increment" hint="Used for generated targets and progression rounding.">
          <input
            key={`${units}:${plan.loadingIncrementKg}`}
            type="number"
            inputMode="decimal"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label={`Loading increment (${unitName})`}
            min={toDisplay(0.25)}
            max={toDisplay(50)}
            step={units === 'kg' ? 0.25 : 0.5}
            defaultValue={toDisplay(plan.loadingIncrementKg)}
            onBlur={(e) => {
              const value = Number(e.target.value)
              save({
                activeGymProfileId: null,
                loadingIncrementKg: value > 0 ? storedKgFromTyped(value, units) : plan.loadingIncrementKg,
              })
            }}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>

        <Field
          label={`Fallback exact loads (${unitName})`}
          hint={plan.availableWeightsKg.length === 0 ? 'Optional loads for fixed bars or other equipment.' : `${plan.availableWeightsKg.length} loads`}
        >
          <input
            key={`${units}:${plan.availableWeightsKg.join(',')}`}
            /*
             * The unit belongs in the label and therefore in the accessible name, following the
             * machine-station editor below, which already does this correctly. These values are
             * written straight into `availableWeightsKg` with no conversion, so a lifter working in
             * pounds who types plate sizes here silently mis-scales every load the generator picks.
             * This field previously stated no unit at all - visible or accessible.
             */
            aria-label={`Fallback exact loads (${unitName})`}
            defaultValue={plan.availableWeightsKg.map(toDisplay).join(', ')}
            onBlur={(e) => save({ activeGymProfileId: null, availableWeightsKg: parseWeightListToKg(e.target.value, units) })}
            placeholder={units === 'kg' ? '10, 12.5, 15, 17.5' : '20, 25, 30, 35'}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <WeightListField
            label="Dumbbell loads"
            value={plan.dumbbellWeightsKg}
            hint={plan.dumbbellWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.dumbbellWeightsKg.length} loads`}
            placeholder={units === 'kg' ? '10, 12.5, 15, 17.5' : '20, 25, 30, 35'}
            units={units}
            onSave={(weights) => save({ activeGymProfileId: null, dumbbellWeightsKg: weights })}
          />
          <WeightListField
            label="Kettlebell loads"
            value={plan.kettlebellWeightsKg}
            hint={plan.kettlebellWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.kettlebellWeightsKg.length} loads`}
            placeholder={units === 'kg' ? '8, 12, 16, 20, 24' : '18, 26, 35, 44, 53'}
            units={units}
            onSave={(weights) => save({ activeGymProfileId: null, kettlebellWeightsKg: weights })}
          />
          <WeightListField
            label="Cable loads"
            value={plan.cableWeightsKg}
            hint={plan.cableWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.cableWeightsKg.length} loads`}
            placeholder={units === 'kg' ? '5, 10, 15, 20' : '10, 20, 30, 40'}
            units={units}
            onSave={(weights) => save({ activeGymProfileId: null, cableWeightsKg: weights })}
          />
          <WeightListField
            label="Machine loads"
            value={plan.machineWeightsKg}
            hint={plan.machineWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.machineWeightsKg.length} loads`}
            placeholder={units === 'kg' ? '10, 20, 30, 40' : '20, 40, 60, 80'}
            units={units}
            onSave={(weights) => save({ activeGymProfileId: null, machineWeightsKg: weights })}
          />
          <WeightListField
            label="Band resistance equivalents"
            value={plan.bandResistanceKg}
            hint={plan.bandResistanceKg.length === 0 ? 'Optional estimates; bands vary by stretch.' : `${plan.bandResistanceKg.length} checkpoints`}
            placeholder={units === 'kg' ? '5, 10, 15, 20' : '10, 20, 30, 40'}
            units={units}
            onSave={(weights) => save({ activeGymProfileId: null, bandResistanceKg: weights })}
          />
        </div>

        <MachineStationEditor
          units={units}
          value={plan.machineStationProfiles ?? []}
          onChange={(machineStationProfiles) => save({ activeGymProfileId: null, machineStationProfiles })}
        />

        <Field
          label="Barbell setup"
          hint="Sets the bar, plate sizes, and load step together. Fine-tune them below."
        >
          <div className="flex flex-wrap gap-2">
            {([
              ['lb', 'Standard lb plates', '45 lb bar · 45–2.5 lb plates'],
              ['kg', 'Standard kg plates', '20 kg bar · 25–1.25 kg plates'],
            ] as const).map(([units, label, detail]) => {
              const active = matchingBarbellPreset(plan) === units
              return (
                <Button
                  key={units}
                  type="button"
                  size="sm"
                  radius="lg"
                  variant={active ? 'selected' : 'outline'}
                  aria-pressed={active}
                  aria-label={`${label}: ${detail}`}
                  onClick={() => save({ activeGymProfileId: null, ...standardBarbellEquipmentKg(units) })}
                >
                  {label}
                </Button>
              )
            })}
          </div>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bar weight" hint="Used by the plate calculator.">
            <input
              key={`${units}:${plan.barWeightKg}`}
              type="number"
              inputMode="decimal"
              enterKeyHint="done"
              onKeyDown={dismissNumericKeyboardOnEnter}
              aria-label={`Bar weight (${unitName})`}
              min={toDisplay(1)}
              max={toDisplay(100)}
              step={units === 'kg' ? 0.25 : 0.5}
              defaultValue={toDisplay(plan.barWeightKg)}
              onBlur={(e) => {
                const value = Number(e.target.value)
                save({ activeGymProfileId: null, barWeightKg: value > 0 ? storedKgFromTyped(value, units) : plan.barWeightKg })
              }}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </Field>

          <Field
            label={`Plate denominations (${unitName} per side)`}
            hint={`${plan.availablePlatesKg.length} plate sizes`}
          >
            <input
              key={`${units}:${plan.availablePlatesKg.join(',')}`}
              /*
               * The unit used to live only in the hint below, which is a plain paragraph associated
               * with nothing, and the aria-label replaced the label outright - so it reached no
               * screen-reader user at all.
               */
              aria-label={`Plate denominations (${unitName} per side)`}
              defaultValue={plan.availablePlatesKg.map(toDisplay).join(', ')}
              onBlur={(e) => save({
                activeGymProfileId: null,
                availablePlatesKg: parsePlateList(e.target.value).map((v) => storedKgFromTyped(v, units)).sort((a, b) => b - a),
              })}
              placeholder={units === 'kg' ? '25, 20, 15, 10, 5, 2.5, 1.25' : '45, 35, 25, 10, 5, 2.5'}
              className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
            />
          </Field>
        </div>
      </section>

      <section id="plan-muscles" aria-labelledby="plan-muscles-title" className="flex scroll-mt-16 flex-col gap-6">
        <h2 id="plan-muscles-title" className="ol-card-title border-t border-ink/[0.07] pt-5 text-ink">Muscles &amp; limitations</h2>
        <Field label="Focus muscles" hint={`${focusPointsUsed}/${PROGRAM_FOCUS_POINT_LIMIT} focus points used`}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {MUSCLE_GROUPS.map((muscle) => {
              const points = focusPointsFor(muscle.id)
              const blocked = points === 0 && focusPointsUsed >= PROGRAM_FOCUS_POINT_LIMIT
              return (
                <div key={muscle.id} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2">
                  <span className="min-w-0 flex-1 wrap-break-word text-sm text-ink">{muscle.name}</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="subtle"
                      size="xs"
                      radius="md"
                      className="pointer-coarse:min-w-11"
                      aria-label={`Remove focus point from ${muscle.name}`}
                      onClick={() => setFocusPoints(muscle.id, points - 1)}
                      disabled={points === 0}
                    >
                      -
                    </Button>
                    <span className="w-4 text-center text-sm font-semibold text-ink">{points}</span>
                    <Button
                      type="button"
                      variant="subtle"
                      size="xs"
                      radius="md"
                      className="pointer-coarse:min-w-11"
                      aria-label={`Add focus point to ${muscle.name}`}
                      onClick={() => setFocusPoints(muscle.id, points + 1)}
                      disabled={blocked}
                    >
                      +
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        </Field>

        <Field
          label="Deprioritized muscles"
          hint={`${plan.deprioritizedMuscleGroupIds.length}/5 selected`}
        >
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_GROUPS.map((muscle) => {
              const on = plan.deprioritizedMuscleGroupIds.includes(muscle.id)
              const disabled =
                !on &&
                (plan.deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT ||
                  focusPointsFor(muscle.id) > 0)
              return (
                <Button
                  key={muscle.id}
                  type="button"
                  variant={on ? 'selected' : 'secondary'}
                  size="xs"
                  radius="lg"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => toggleDeprioritized(muscle.id)}
                >
                  {muscle.name}
                </Button>
              )
            })}
          </div>
        </Field>

        <Field
          label="Movement limitations"
          hint={`${limitationTags.length}/${LIMITATION_OPTIONS.length} selected`}
        >
          <div className="flex flex-wrap gap-1.5">
            {LIMITATION_OPTIONS.map((option) => {
              const on = limitationTags.includes(option.value)
              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={on ? 'selected' : 'secondary'}
                  size="xs"
                  radius="lg"
                  aria-pressed={on}
                  title={option.detail}
                  onClick={() => toggleLimitation(option.value)}
                >
                  {option.label}
                </Button>
              )
            })}
          </div>
          <p className="text-xs text-muted-deep">
            New recommendations and replacements avoid selected movement families. Existing workouts are unchanged.
          </p>
        </Field>

        <Field label="Injuries / limitations note" hint="Optional context for your own planning; it is not parsed as a safety rule.">
          <textarea
            key={plan.limitationNotes ?? ''}
            aria-label="Injuries / limitations note"
            defaultValue={plan.limitationNotes ?? ''}
            rows={3}
            onBlur={(e) => save({ limitationNotes: e.target.value })}
            className="w-full resize-none rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </section>

      <section id="plan-programs" aria-labelledby="plan-programs-title" className="flex scroll-mt-16 flex-col gap-6">
        <h2 id="plan-programs-title" className="ol-card-title border-t border-ink/[0.07] pt-5 text-ink">Programs</h2>
        <Field
          label="Programs"
          hint="Structured programs stored on this device."
        >
          <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] p-3">
            {/* Your programs first: a newly created one used to appear below the whole creator. */}
            {programMessage && <p className="text-xs text-muted">{programMessage}</p>}
            {programList.length === 0 ? (
              <EmptyState
                className="mt-2"
                title="No structured programs yet"
                description="Use a starter below, or create or import a program, to organize your workout days."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {programList.map(({ program, dayCount }) => {
                  const active = program.status === 'active'
                  const canActivate =
                    dayCount > 0 && program.status !== 'completed' && program.status !== 'archived'
                  return (
                    <div
                      key={program.id}
                      className={`rounded-lg border px-3 py-2 ${
                        active ? 'border-accent/40 bg-focus' : 'border-ink/[0.07] bg-surface-2'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="min-w-0 wrap-break-word text-sm font-semibold text-ink">{program.name}</p>
                          <p className="mt-0.5 text-xs text-muted-deep">
                            {programStatusLabel(program.status)}
                            {' · '}
                            {dayCount} {dayCount === 1 ? 'day' : 'days'}
                            {' · '}
                            {formatProgramProgress(program, dayCount)}
                          </p>
                          {programEmphasisSummary(program) && (
                            <p className="mt-1 text-xs text-muted-deep">
                              {programEmphasisSummary(program)}
                            </p>
                          )}
                          <label className="mt-2 flex items-center gap-2 text-xs text-muted-deep">
                            <span>Scheduled deload</span>
                            <select
                              aria-label={`Scheduled deload for ${program.name}`}
                              value={program.deloadMode ?? 'none'}
                              onChange={(e) => {
                                void changeProgramDeloadMode(program.id, e.target.value as ProgramDeloadMode)
                              }}
                              disabled={busyProgram != null}
                              className="rounded-sm border border-ink/10 bg-base-deep px-2 py-1 text-xs text-ink disabled:opacity-50"
                            >
                              <option value="none">None</option>
                              <option value="first_cycle">First cycle</option>
                              <option value="last_cycle">Last cycle</option>
                            </select>
                          </label>
                          <label className="mt-2 flex items-center gap-2 text-xs text-muted-deep">
                            <span>Rep scheme</span>
                            <select
                              aria-label={`Rep scheme for ${program.name}`}
                              value={program.repScheme ?? 'static'}
                              onChange={(e) => {
                                void changeProgramRepScheme(program.id, e.target.value as ProgramRepScheme)
                              }}
                              disabled={busyProgram != null}
                              title={REP_SCHEME_DESCRIPTIONS[program.repScheme ?? 'static']}
                              className="rounded-sm border border-ink/10 bg-base-deep px-2 py-1 text-xs text-ink disabled:opacity-50"
                            >
                              {PROGRAM_REP_SCHEME_VALUES.map((scheme) => (
                                <option key={scheme} value={scheme}>{REP_SCHEME_LABELS[scheme]}</option>
                              ))}
                            </select>
                          </label>
                          <label className="mt-2 flex min-h-11 items-center gap-2 text-xs text-muted-deep">
                            <input
                              type="checkbox"
                              checked={program.rirRamp === true}
                              onChange={(e) => {
                                void changeProgramRirRamp(program.id, e.target.checked)
                              }}
                              disabled={busyProgram != null}
                              aria-label={`Effort ramp for ${program.name}`}
                              className="h-4 w-4 accent-brand"
                            />
                            <span>Effort ramp (RIR 3 to RIR 1 across cycles)</span>
                          </label>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-1.5">
                          <Button
                            type="button"
                            variant="subtle"
                            size="xs"
                            radius="md"
                            aria-expanded={expandedProgram === program.id}
                            onClick={() =>
                              setExpandedProgram(expandedProgram === program.id ? null : program.id)
                            }
                          >
                            {expandedProgram === program.id ? 'Done' : 'Days'}
                          </Button>
                          <Button
                            variant="subtle" size="xs" radius="md"
                            aria-expanded={editingProgramId === program.id}
                            onClick={() =>
                              setEditingProgramId(editingProgramId === program.id ? null : program.id)
                            }
                            disabled={busyProgram != null}
                          >
                            {editingProgramId === program.id ? 'Close settings' : 'Edit settings'}
                          </Button>
                          {program.source === 'generated' && (
                            <Button
                              variant="subtle" size="xs" radius="md"
                              onClick={() => {
                                void regenerateProgramUi(program.id, program.name)
                              }}
                              disabled={busyProgram != null}
                            >
                              {busyProgram === `regenerate:${program.id}` ? 'Regenerating...' : 'Regenerate'}
                            </Button>
                          )}
                          {program.status === 'completed' ? (
                            <Button
                              variant="subtle" size="xs" radius="md"
                              onClick={() => {
                                void restartProgramUi(program.id, program.name)
                              }}
                              disabled={dayCount === 0 || busyProgram != null}
                            >
                              {busyProgram === `restart:${program.id}` ? 'Restarting...' : 'Restart'}
                            </Button>
                          ) : (
                            <Button
                              variant="subtle" size="xs" radius="md"
                              onClick={() => {
                                void activateProgram(program.id)
                              }}
                              disabled={active || !canActivate || busyProgram != null}
                            >
                              {active ? 'Active' : busyProgram === `use:${program.id}` ? 'Using...' : 'Use'}
                            </Button>
                          )}
                          <Button
                            variant="subtle" size="xs" radius="md"
                            onClick={() => {
                              void exportProgram(program.id, program.name)
                            }}
                            disabled={busyProgram != null}
                          >
                            {busyProgram === `export:${program.id}` ? 'Exporting...' : 'Export'}
                          </Button>
                          <Button
                            variant="subtle" size="xs" radius="md"
                            onClick={() => {
                              void renameProgramUi(program.id, program.name)
                            }}
                            disabled={busyProgram != null}
                          >
                            {busyProgram === `rename:${program.id}` ? 'Renaming...' : 'Rename'}
                          </Button>
                          <Button
                            variant="subtle" size="xs" radius="md"
                            onClick={() => {
                              void copyProgram(program.id)
                            }}
                            disabled={busyProgram != null}
                          >
                            {busyProgram === `copy:${program.id}` ? 'Copying...' : 'Duplicate'}
                          </Button>
                          {program.status === 'archived' ? (
                            <Button
                              variant="subtle" size="xs" radius="md"
                              onClick={() => {
                                void restoreProgramUi(program.id)
                              }}
                              disabled={busyProgram != null}
                            >
                              {busyProgram === `restore:${program.id}` ? 'Restoring...' : 'Restore'}
                            </Button>
                          ) : (
                            <Button
                              variant="subtle" size="xs" radius="md"
                              onClick={() => {
                                void archiveProgramUi(program.id, program.name)
                              }}
                              disabled={busyProgram != null}
                            >
                              {busyProgram === `archive:${program.id}` ? 'Archiving...' : 'Archive'}
                            </Button>
                          )}
                          <Button
                            variant="danger"
                            size="xs"
                            radius="md"
                            onClick={() => {
                              void removeProgram(program.id, program.name)
                            }}
                            disabled={busyProgram != null}
                          >
                            {busyProgram === `delete:${program.id}` ? 'Deleting...' : 'Delete'}
                          </Button>
                        </div>
                      </div>
                      {editingProgramId === program.id && (
                        <ProgramSettingsEditor
                          program={program}
                          disabled={busyProgram != null}
                          onSave={(patch) => changeProgramSettings(program.id, patch)}
                          onClose={() => setEditingProgramId(null)}
                        />
                      )}
                      {expandedProgram === program.id && <ProgramDayList program={program} plan={plan} />}
                    </div>
                  )
                })}
              </div>
            )}
            <Button
              ref={programImportTriggerRef}
              size="sm"
              className="self-start"
              onClick={() => programFileRef.current?.click()}
              disabled={importingProgram}
            >
              {importingProgram ? 'Importing...' : 'Import program'}
            </Button>
            <input
              ref={programFileRef}
              type="file"
              accept=".json,application/json"
              onChange={onProgramFile}
              className="hidden"
            />
            <ProgramCreator
              plan={plan}
              templates={templates}
              onCreated={() => setProgramMessage('Program created.')}
            />
          </div>
        </Field>
      </section>
    </div>
  )
}
