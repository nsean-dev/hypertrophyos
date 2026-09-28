import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { usePlanConfig, useRecentExerciseTimestamps } from '../../ui/hooks'
import { db, MAX_FOCUS_EXERCISES, updatePlanConfig } from '../../db/db'
import {
  addProgramDay,
  addProgramDayFromTemplate,
  addProgramRestDay,
  addProgramTemplateExercise,
  applyGymProfile,
  archiveProgram,
  createGeneratedProgram,
  createProgramFromScratch,
  createStarterProgram,
  createProgramFromTemplates,
  deleteProgramDay,
  deleteProgram,
  deleteGymProfile,
  duplicateProgramDay,
  duplicateProgram,
  exportProgramJson,
  importProgramJson,
  listGymProfileSummaries,
  listProgramDaySummaries,
  listProgramSummaries,
  listTemplateSummaries,
  moveProgramTemplateExercise,
  moveProgramDay,
  removeProgramTemplateExercise,
  renameProgramDay,
  renameProgram,
  regenerateGeneratedProgram,
  restartCompletedProgram,
  restoreProgram,
  savePlanAsGymProfile,
  setActiveProgram,
  setProgramDayRestStatus,
  setProgramDeloadMode,
  getTemplateExercisesForProgramCycle,
  replaceProgramCycleExercise,
  replaceProgramTemplateExercise,
  updateProgramSettings,
  updateProgramTemplateExercisePrescription,
} from '../../db/operations'
import { EQUIPMENT, EXERCISES, getExercise } from '../../db/content'
import { listReplacementCandidates } from '../../engines/replacement'
import { localDayKey } from '../../lib/date'
import { LIMITATION_OPTIONS, normalizeLimitationTags } from '../../lib/limitations'
import {
  MAX_MACHINE_STATION_PROFILES,
  normalizeMachineStationProfiles,
} from '../../lib/machineStations'
import {
  PROGRAM_DEPRIORITIZED_LIMIT,
  PROGRAM_FOCUS_POINT_LIMIT,
} from '../../lib/programEmphasis'
import { formatProgramProgress } from '../../lib/programs'
import { listStarterPrograms } from '../../lib/starterPrograms'
import { TRAINING_SPLIT_OPTIONS, trainingSplitOption } from '../../lib/trainingSplits'
import { VARIABILITY_DESCRIPTIONS } from '../../lib/variability'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { reportError, surface } from '../../ui/errors'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { ChevronDownIcon, ChevronUpIcon, TrashIcon } from '../../ui/icons'
import { TemplatePrescriptionForm } from '../../ui/TemplatePrescriptionForm'
import type { ProgramSettingsPatch, TemplateSummary } from '../../db/operations'
import type {
  Experience,
  FitnessDiscipline,
  Goal,
  LimitationTag,
  PlanConfig,
  PlanMuscleFocus,
  Program,
  ProgramDeloadMode,
  ProgramStatus,
  TrainingSplit,
  Variability,
  MachineStationProfile,
} from '../../types'

const save = (patch: Partial<PlanConfig>) => surface(
  updatePlanConfig(patch),
  'Could not save plan',
  () => updatePlanConfig(patch),
)
const DAY_OPTIONS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
]
const STRENGTH_FOCUS_CATEGORIES = new Set([
  'strength',
  'powerlifting',
  'olympic weightlifting',
  'strongman',
])
function listFocusExerciseOptions() {
  return EXERCISES
    .filter((exercise) => STRENGTH_FOCUS_CATEGORIES.has(exercise.category))
    .sort((a, b) => a.name.localeCompare(b.name))
}

function listMachineExerciseOptions() {
  return EXERCISES
    .filter((exercise) => exercise.equipment === 'machine')
    .sort((a, b) => a.name.localeCompare(b.name))
}
const MAX_VISIBLE_FOCUS_EXERCISES = 40
const MAX_VISIBLE_PROGRAM_EXERCISES = 40
type ProgramReplacementScope = 'program' | 'current_cycle'

function parseWeightList(text: string): number[] {
  const values = text
    .split(/[,\s]+/)
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0 && item <= 1000)
    .map((item) => Math.round(item * 1000) / 1000)
  return [...new Set(values)].sort((a, b) => a - b)
}

function parsePlateList(text: string): number[] {
  return parseWeightList(text).sort((a, b) => b - a)
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (v: T) => void
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Button
          key={o.value}
          type="button"
          variant={value === o.value ? 'primary' : 'secondary'}
          size="sm"
          radius="lg"
          onClick={() => onChange(o.value)}
          disabled={disabled}
          aria-label={ariaLabel ? `${ariaLabel}: ${o.label}` : undefined}
        >
          {o.label}
        </Button>
      ))}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="ol-row-label text-ink">{label}</label>
      {hint && <p className="text-xs text-muted-deep">{hint}</p>}
      {children}
    </div>
  )
}

function WeightListField({
  label,
  value,
  hint,
  placeholder,
  onSave,
}: {
  label: string
  value: number[]
  hint: string
  placeholder: string
  onSave: (weights: number[]) => void
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        key={value.join(',')}
        defaultValue={value.join(', ')}
        aria-label={label}
        onBlur={(e) => onSave(parseWeightList(e.target.value))}
        placeholder={placeholder}
        className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
      />
    </Field>
  )
}

function MachineStationEditor({
  value,
  onChange,
}: {
  value: MachineStationProfile[]
  onChange: (profiles: MachineStationProfile[]) => void
}) {
  const [exerciseQuery, setExerciseQuery] = useState('')
  const profiles = normalizeMachineStationProfiles(value)
  const machineExerciseOptions = listMachineExerciseOptions()
  const query = exerciseQuery.trim().toLowerCase()
  const visibleExercises = machineExerciseOptions.filter((exercise) =>
    query === '' || exercise.name.toLowerCase().includes(query),
  )

  function update(next: unknown) {
    onChange(normalizeMachineStationProfiles(next))
  }

  function addStation() {
    const assigned = new Set(profiles.flatMap((profile) => profile.exerciseIds))
    const firstAvailable = machineExerciseOptions.find((exercise) => !assigned.has(exercise.id))
    if (!firstAvailable) return
    update([
      ...profiles,
      {
        id: `machine_station_${Date.now().toString(36)}_${profiles.length + 1}`,
        name: firstAvailable.name,
        exerciseIds: [firstAvailable.id],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      },
    ])
  }

  function updateStation(id: string, patch: Partial<MachineStationProfile>) {
    update(profiles.map((profile) => profile.id === id ? { ...profile, ...patch } : profile))
  }

  return (
    <Field
      label="Machine stations"
      hint="Optional station-specific stack loads. Map each machine exercise once; unmapped exercises use the generic machine inventory."
    >
      <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {profiles.length === 0 ? (
            <EmptyState
              className="flex-1"
              title="No machine stations yet"
              description="Add a station to map machine-specific loads."
            />
          ) : (
            <p className="text-xs text-muted-deep">
              {profiles.length} named station{profiles.length === 1 ? '' : 's'}
            </p>
          )}
          <Button
            size="sm" className="self-start"
            type="button"
            onClick={addStation}
            disabled={machineExerciseOptions.length === 0 || profiles.length >= MAX_MACHINE_STATION_PROFILES}
          >
            Add machine station
          </Button>
        </div>
        {profiles.length > 0 && (
          <input
            type="search"
            value={exerciseQuery}
            onChange={(event) => setExerciseQuery(event.target.value)}
            placeholder="Filter machine exercises"
            aria-label="Filter machine exercises"
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        )}
        {profiles.map((profile, index) => {
          const stationExercises = machineExerciseOptions.filter((exercise) =>
            profile.exerciseIds.includes(exercise.id) || query === '' || exercise.name.toLowerCase().includes(query),
          )
          return (
            <div key={profile.id} className="rounded-lg border border-ink/[0.07] bg-surface-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <label className="text-xs font-semibold text-ink" htmlFor={`machine-station-name-${profile.id}`}>
                  Station {index + 1} name
                </label>
                <input
                  id={`machine-station-name-${profile.id}`}
                  defaultValue={profile.name}
                  onBlur={(event) => updateStation(profile.id, { name: event.target.value })}
                  aria-label={`Station ${index + 1} name`}
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
                />
              </div>
              <Button
                type="button"
                variant="danger"
                size="xs"
                radius="md"
                onClick={() => update(profiles.filter((item) => item.id !== profile.id))}
                aria-label={`Remove ${profile.name}`}
                className="mt-5"
              >
                Remove
              </Button>
            </div>
            <label className="mt-3 block text-xs font-semibold text-ink" htmlFor={`machine-station-exercises-${profile.id}`}>
              Machine exercises
            </label>
            <select
              id={`machine-station-exercises-${profile.id}`}
              multiple
              size={Math.min(6, Math.max(3, stationExercises.length))}
              value={profile.exerciseIds}
              onChange={(event) => updateStation(profile.id, {
                exerciseIds: Array.from(event.currentTarget.selectedOptions, (option) => option.value),
              })}
              aria-label={`Machine exercises for ${profile.name}`}
              className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-1 text-sm text-ink"
            >
              {stationExercises.map((exercise) => (
                <option key={exercise.id} value={exercise.id}>{exercise.name}</option>
              ))}
            </select>
            <p className="ol-secondary mt-1 leading-4 text-muted-deep">Hold Ctrl/Command to select more than one exercise. A mapped exercise is removed from any later station.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-ink" htmlFor={`machine-station-loads-${profile.id}`}>
                  Exact stack loads (kilograms)
                </label>
                <input
                  id={`machine-station-loads-${profile.id}`}
                  key={profile.availableWeightsKg.join(',')}
                  defaultValue={profile.availableWeightsKg.join(', ')}
                  onBlur={(event) => updateStation(profile.id, { availableWeightsKg: parseWeightList(event.target.value) })}
                  placeholder="10, 20, 30, 40"
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-ink" htmlFor={`machine-station-step-${profile.id}`}>
                  Station loading step (kilograms)
                </label>
                <input
                  id={`machine-station-step-${profile.id}`}
                  type="number"
                  inputMode="decimal"
                  min={0.25}
                  max={50}
                  step={0.25}
                  key={profile.loadingIncrementKg == null ? 'none' : profile.loadingIncrementKg}
                  defaultValue={profile.loadingIncrementKg ?? ''}
                  onBlur={(event) => {
                    const raw = event.target.value.trim()
                    updateStation(profile.id, { loadingIncrementKg: raw === '' ? null : Number(raw) })
                  }}
                  placeholder="Use plan step"
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            </div>
          )
        })}
        {profiles.length > 0 && visibleExercises.length === 0 && (
          <EmptyState
            className="mt-2"
            title="No machine exercises match this filter"
            description="Clear the filter to see the machine exercises available for mapping."
          />
        )}
      </div>
    </Field>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    /* Deliberate raw exception: the full-row toggle owns custom switch geometry and layout. */
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className="flex items-center justify-between py-1 text-left"
    >
      <span className="text-sm text-ink">{label}</span>
      <span
        className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-accent' : 'bg-raised'}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${on ? 'left-[22px]' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}

function DayToggleGrid({
  selectedDays,
  onToggle,
  disabled = false,
  ariaLabelPrefix,
  isDayDisabled,
}: {
  selectedDays: readonly number[]
  onToggle: (day: number) => void
  disabled?: boolean
  ariaLabelPrefix?: string
  isDayDisabled?: (day: number, selected: boolean) => boolean
}) {
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {DAY_OPTIONS.map((day) => {
        const selected = selectedDays.includes(day.value)
        return (
          <Button
            key={day.value}
            type="button"
            variant={selected ? 'primary' : 'secondary'}
            size="xs"
            radius="lg"
            aria-label={ariaLabelPrefix ? `${ariaLabelPrefix} ${day.label}` : undefined}
            aria-pressed={selected}
            onClick={() => onToggle(day.value)}
            disabled={disabled || isDayDisabled?.(day.value, selected) === true}
          >
            {day.label}
          </Button>
        )
      })}
    </div>
  )
}

export default function PlanScreen() {
  const programFileRef = useRef<HTMLInputElement>(null)
  const programImportTriggerRef = useRef<HTMLButtonElement>(null)
  const plan = usePlanConfig()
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
      return selectedDifference !== 0 ? selectedDifference : a.name.localeCompare(b.name)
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
      downloadText(
        `hypertrophyos-program-${safeFileNamePart(name)}-${day}.json`,
        json,
        'application/json',
      )
      setProgramMessage('Program exported.')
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

      <Field
        label="Programs"
        hint="Structured programs stored on this device."
      >
        <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] p-3">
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
          {programMessage && <p className="text-xs text-muted">{programMessage}</p>}
          {programList.length === 0 ? (
            <EmptyState
              className="mt-2"
              title="No structured programs yet"
              description="Create or import a program above to organize your workout days."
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
                        <p className="truncate text-sm font-semibold text-ink">{program.name}</p>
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
                            className="rounded border border-ink/10 bg-base-deep px-2 py-1 text-xs text-ink disabled:opacity-50"
                          >
                            <option value="none">None</option>
                            <option value="first_cycle">First cycle</option>
                            <option value="last_cycle">Last cycle</option>
                          </select>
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
        </div>
      </Field>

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
        <div aria-label="Focus exercise choices" className="mt-2 grid max-h-64 gap-1.5 overflow-y-auto sm:grid-cols-2">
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
                className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
                  selected ? 'border-accent bg-accent/10 text-ink' : 'border-ink/[0.08] bg-base-deep text-muted'
                }`}
              >
                <span className="min-w-0 truncate">{exercise.name}</span>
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
                        <p className="truncate text-sm font-semibold text-ink">{profile.name}</p>
                        <p className="mt-0.5 text-xs text-muted-deep">
                          {profile.bodyweightOnly ? 'Bodyweight only' : equipment.length === 0 ? 'All equipment' : `${equipment.length} equipment`}
                          {' · '}
                          {profile.loadingIncrementKg} kg step
                          {loadLists > 0 ? ` · ${loadLists} load lists` : ''}
                          {(profile.machineStationProfiles?.length ?? 0) > 0
                            ? ` · ${profile.machineStationProfiles?.length} machine stations`
                            : ''}
                          {' · '}
                          {profile.barWeightKg} kg bar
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
          type="number"
          inputMode="decimal"
          aria-label="Loading increment (kilograms)"
          min={0.25}
          max={50}
          step={0.25}
          defaultValue={plan.loadingIncrementKg}
          onBlur={(e) => save({ activeGymProfileId: null, loadingIncrementKg: Number(e.target.value) || plan.loadingIncrementKg })}
          className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
        />
      </Field>

      <Field
        label="Fallback exact loads (kilograms)"
        hint={plan.availableWeightsKg.length === 0 ? 'Optional loads for fixed bars or other equipment.' : `${plan.availableWeightsKg.length} loads`}
      >
        <input
          key={plan.availableWeightsKg.join(',')}
          /*
           * The unit belongs in the label and therefore in the accessible name, following the
           * machine-station editor below, which already does this correctly. These values are
           * written straight into `availableWeightsKg` with no conversion, so a lifter working in
           * pounds who types plate sizes here silently mis-scales every load the generator picks.
           * This field previously stated no unit at all - visible or accessible.
           */
          aria-label="Fallback exact loads (kilograms)"
          defaultValue={plan.availableWeightsKg.join(', ')}
          onBlur={(e) => save({ activeGymProfileId: null, availableWeightsKg: parseWeightList(e.target.value) })}
          placeholder="10, 12.5, 15, 17.5"
          className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <WeightListField
          label="Dumbbell loads"
          value={plan.dumbbellWeightsKg}
          hint={plan.dumbbellWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.dumbbellWeightsKg.length} loads`}
          placeholder="10, 12.5, 15, 17.5"
          onSave={(weights) => save({ activeGymProfileId: null, dumbbellWeightsKg: weights })}
        />
        <WeightListField
          label="Kettlebell loads"
          value={plan.kettlebellWeightsKg}
          hint={plan.kettlebellWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.kettlebellWeightsKg.length} loads`}
          placeholder="8, 12, 16, 20, 24"
          onSave={(weights) => save({ activeGymProfileId: null, kettlebellWeightsKg: weights })}
        />
        <WeightListField
          label="Cable loads"
          value={plan.cableWeightsKg}
          hint={plan.cableWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.cableWeightsKg.length} loads`}
          placeholder="5, 10, 15, 20"
          onSave={(weights) => save({ activeGymProfileId: null, cableWeightsKg: weights })}
        />
        <WeightListField
          label="Machine loads"
          value={plan.machineWeightsKg}
          hint={plan.machineWeightsKg.length === 0 ? 'Uses fallback loads or increment.' : `${plan.machineWeightsKg.length} loads`}
          placeholder="10, 20, 30, 40"
          onSave={(weights) => save({ activeGymProfileId: null, machineWeightsKg: weights })}
        />
        <WeightListField
          label="Band resistance equivalents"
          value={plan.bandResistanceKg}
          hint={plan.bandResistanceKg.length === 0 ? 'Optional estimates; bands vary by stretch.' : `${plan.bandResistanceKg.length} checkpoints`}
          placeholder="5, 10, 15, 20"
          onSave={(weights) => save({ activeGymProfileId: null, bandResistanceKg: weights })}
        />
      </div>

      <MachineStationEditor
        value={plan.machineStationProfiles ?? []}
        onChange={(machineStationProfiles) => save({ activeGymProfileId: null, machineStationProfiles })}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bar weight" hint="Used by the plate calculator.">
          <input
            type="number"
            inputMode="decimal"
            aria-label="Bar weight (kilograms)"
            min={1}
            max={100}
            step={0.25}
            defaultValue={plan.barWeightKg}
            onBlur={(e) => save({ activeGymProfileId: null, barWeightKg: Number(e.target.value) || plan.barWeightKg })}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>

        <Field
          label="Plate denominations (kilograms per side)"
          hint={`${plan.availablePlatesKg.length} plate sizes`}
        >
          <input
            key={plan.availablePlatesKg.join(',')}
            /*
             * The unit used to live only in the hint below, which is a plain paragraph associated
             * with nothing, and the aria-label replaced the label outright - so it reached no
             * screen-reader user at all.
             */
            aria-label="Plate denominations (kilograms per side)"
            defaultValue={plan.availablePlatesKg.join(', ')}
            onBlur={(e) => save({ activeGymProfileId: null, availablePlatesKg: parsePlateList(e.target.value) })}
            placeholder="25, 20, 15, 10, 5, 2.5, 1.25"
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>

      <Field label="Focus muscles" hint={`${focusPointsUsed}/${PROGRAM_FOCUS_POINT_LIMIT} focus points used`}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MUSCLE_GROUPS.map((muscle) => {
            const points = focusPointsFor(muscle.id)
            const blocked = points === 0 && focusPointsUsed >= PROGRAM_FOCUS_POINT_LIMIT
            return (
              <div key={muscle.id} className="flex items-center justify-between rounded-lg bg-surface-2 px-3 py-2">
                <span className="min-w-0 truncate text-sm text-ink">{muscle.name}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="subtle"
                    size="xs"
                    radius="md"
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
    </div>
  )
}

function ProgramSettingsEditor({
  program,
  disabled,
  onSave,
  onClose,
}: {
  program: Program
  disabled: boolean
  onSave: (patch: ProgramSettingsPatch) => Promise<void>
  onClose: () => void
}) {
  const [cycleCount, setCycleCount] = useState(program.cycleCount)
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState(program.workoutsPerWeek)
  const [sessionDurationMin, setSessionDurationMin] = useState(program.sessionDurationMin)
  const [scheduleDays, setScheduleDays] = useState<number[]>(program.scheduleDays)
  const [trainingSplit, setTrainingSplit] = useState<TrainingSplit>(program.trainingSplit)
  const [goal, setGoal] = useState<Goal>(program.goal)
  const [focusMuscleTargets, setFocusMuscleTargets] = useState<PlanMuscleFocus[]>(() =>
    (program.focusMuscleTargets ?? []).map((item) => ({ ...item })),
  )
  const [deprioritizedMuscleGroupIds, setDeprioritizedMuscleGroupIds] = useState<number[]>(() => [
    ...(program.deprioritizedMuscleGroupIds ?? []),
  ])
  const [focusExerciseIds, setFocusExerciseIds] = useState<string[]>(() => [
    ...(program.focusExerciseIds ?? []),
  ])

  function toggleScheduleDay(day: number) {
    if (scheduleDays.includes(day)) {
      if (scheduleDays.length <= 1) return
      setScheduleDays(scheduleDays.filter((value) => value !== day))
      return
    }
    setScheduleDays([...scheduleDays, day])
  }

  return (
    <div className="mt-3 flex flex-col gap-3 rounded-lg border border-accent/20 bg-focus px-3 py-3">
      <div>
        <p className="text-sm font-semibold text-ink">Program settings</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-deep">
          Change future cadence and goal defaults. Existing program days, workouts, and logged sets stay unchanged.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Cycles">
          <input
            aria-label={`Program cycles for ${program.name}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={52}
            value={cycleCount}
            onChange={(e) => setCycleCount(Number(e.target.value))}
            disabled={disabled}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink disabled:opacity-50"
          />
        </Field>
        <Field label="Workouts per week">
          <input
            aria-label={`Program workouts per week for ${program.name}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={14}
            value={workoutsPerWeek}
            onChange={(e) => setWorkoutsPerWeek(Number(e.target.value))}
            disabled={disabled}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink disabled:opacity-50"
          />
        </Field>
        <Field
          label="Workout time budget (minutes)"
          hint="The generator uses this as a target; your actual workout time may vary."
        >
          <input
            aria-label={`Program workout time budget for ${program.name}`}
            type="number"
            inputMode="numeric"
            min={10}
            max={180}
            step={5}
            value={sessionDurationMin}
            onChange={(e) => setSessionDurationMin(Number(e.target.value))}
            disabled={disabled}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-2 py-2 text-sm text-ink disabled:opacity-50"
          />
        </Field>
      </div>
      <Field label="Training split">
        <Segmented<TrainingSplit>
          value={trainingSplit}
          onChange={setTrainingSplit}
          options={TRAINING_SPLIT_OPTIONS}
          disabled={disabled}
          ariaLabel={`Program ${program.name} training split`}
        />
      </Field>
      <Field label="Goal">
        <Segmented<Goal>
          value={goal}
          onChange={setGoal}
          options={[
            { value: 'build_muscle', label: 'Muscle' },
            { value: 'strength', label: 'Strength' },
            { value: 'endurance', label: 'Endurance' },
            { value: 'general', label: 'General' },
          ]}
          disabled={disabled}
          ariaLabel={`Program ${program.name} goal`}
        />
      </Field>
      <ProgramEmphasisFields
        focusMuscleTargets={focusMuscleTargets}
        deprioritizedMuscleGroupIds={deprioritizedMuscleGroupIds}
        disabled={disabled}
        description="Update this program&apos;s stored generation intent. Existing program days, workouts, logged sets, and My plan stay unchanged."
        onChange={({ focusMuscleTargets: nextFocus, deprioritizedMuscleGroupIds: nextDeprioritized }) => {
          setFocusMuscleTargets(nextFocus)
          setDeprioritizedMuscleGroupIds(nextDeprioritized)
        }}
      />
      <ProgramFocusExerciseFields
        value={focusExerciseIds}
        disabled={disabled}
        description="Update this program's stored focus-lift intent. Existing program days, workouts, logged sets, and My plan stay unchanged."
        onChange={setFocusExerciseIds}
      />
      <Field label="Training days" hint={`${scheduleDays.length} selected`}>
        <DayToggleGrid
          selectedDays={scheduleDays}
          onToggle={toggleScheduleDay}
          disabled={disabled}
          ariaLabelPrefix={`Program ${program.name} training day`}
          isDayDisabled={(_day, selected) => selected && scheduleDays.length <= 1}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          type="button"
          onClick={() => void onSave({
            cycleCount,
            workoutsPerWeek,
            scheduleDays,
            sessionDurationMin,
            trainingSplit,
            goal,
            focusMuscleTargets,
            deprioritizedMuscleGroupIds,
            focusExerciseIds,
          })}
          disabled={disabled}
        >
          {disabled ? 'Saving...' : 'Save settings'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          radius="lg"
          onClick={onClose}
          disabled={disabled}
        >
          Cancel
        </Button>
      </div>
    </div>
  )
}

function ProgramEmphasisFields({
  focusMuscleTargets,
  deprioritizedMuscleGroupIds,
  disabled,
  description = 'Used when generating this program\'s starting block. It does not change My plan or existing logs.',
  onChange,
}: {
  focusMuscleTargets: PlanMuscleFocus[]
  deprioritizedMuscleGroupIds: number[]
  disabled: boolean
  description?: string
  onChange: (next: {
    focusMuscleTargets: PlanMuscleFocus[]
    deprioritizedMuscleGroupIds: number[]
  }) => void
}) {
  const focusPointsUsed = focusMuscleTargets.reduce((sum, item) => sum + item.points, 0)
  const focusPointsFor = (muscleGroupId: number) =>
    focusMuscleTargets.find((item) => item.muscleGroupId === muscleGroupId)?.points ?? 0

  function setFocusPoints(muscleGroupId: number, points: number) {
    const current = focusPointsFor(muscleGroupId)
    const remainingWithoutCurrent = PROGRAM_FOCUS_POINT_LIMIT - (focusPointsUsed - current)
    const safePoints = Math.max(0, Math.min(points, remainingWithoutCurrent))
    onChange({
      focusMuscleTargets: focusMuscleTargets
        .filter((item) => item.muscleGroupId !== muscleGroupId)
        .concat(safePoints > 0 ? [{ muscleGroupId, points: safePoints }] : [])
        .sort((a, b) => a.muscleGroupId - b.muscleGroupId),
      deprioritizedMuscleGroupIds: deprioritizedMuscleGroupIds.filter(
        (id) => id !== muscleGroupId,
      ),
    })
  }

  function toggleDeprioritized(muscleGroupId: number) {
    const selected = deprioritizedMuscleGroupIds.includes(muscleGroupId)
    if (selected) {
      onChange({
        focusMuscleTargets,
        deprioritizedMuscleGroupIds: deprioritizedMuscleGroupIds.filter((id) => id !== muscleGroupId),
      })
      return
    }
    if (
      deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT ||
      focusPointsFor(muscleGroupId) > 0
    ) return
    onChange({
      focusMuscleTargets,
      deprioritizedMuscleGroupIds: [...deprioritizedMuscleGroupIds, muscleGroupId].sort((a, b) => a - b),
    })
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ink/[0.08] bg-surface-2 px-3 py-3">
      <div>
        <p className="text-sm font-semibold text-ink">Program muscle emphasis</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-deep">
          {description}
        </p>
      </div>
      <Field
        label="Focus muscles"
        hint={`${focusPointsUsed}/${PROGRAM_FOCUS_POINT_LIMIT} focus points used`}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MUSCLE_GROUPS.map((muscle) => {
            const points = focusPointsFor(muscle.id)
            const blocked = points === 0 && focusPointsUsed >= PROGRAM_FOCUS_POINT_LIMIT
            return (
              <div key={muscle.id} className="flex items-center justify-between rounded-lg bg-base-deep px-3 py-2">
                <span className="min-w-0 flex-1 break-words text-sm text-ink">{muscle.name}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    radius="md"
                    aria-label={`Remove program focus point from ${muscle.name}`}
                    onClick={() => setFocusPoints(muscle.id, points - 1)}
                    disabled={disabled || points === 0}
                  >
                    -
                  </Button>
                  <span className="w-4 text-center text-sm font-semibold text-ink">{points}</span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    radius="md"
                    aria-label={`Add program focus point to ${muscle.name}`}
                    onClick={() => setFocusPoints(muscle.id, points + 1)}
                    disabled={disabled || blocked}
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
        hint={`${deprioritizedMuscleGroupIds.length}/${PROGRAM_DEPRIORITIZED_LIMIT} selected`}
      >
        <div className="flex flex-wrap gap-1.5">
          {MUSCLE_GROUPS.map((muscle) => {
            const on = deprioritizedMuscleGroupIds.includes(muscle.id)
            const blocked =
              !on &&
              (deprioritizedMuscleGroupIds.length >= PROGRAM_DEPRIORITIZED_LIMIT ||
                focusPointsFor(muscle.id) > 0)
            return (
              <Button
                key={muscle.id}
                type="button"
                variant={on ? 'selected' : 'subtle'}
                size="xs"
                radius="lg"
                aria-pressed={on}
                onClick={() => toggleDeprioritized(muscle.id)}
                disabled={disabled || blocked}
              >
                {muscle.name}
              </Button>
            )
          })}
        </div>
      </Field>
    </div>
  )
}

function ProgramFocusExerciseFields({
  value,
  disabled,
  description,
  onChange,
}: {
  value: string[]
  disabled: boolean
  description: string
  onChange: (next: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const selectedIds = new Set(value)
  const normalizedQuery = query.trim().toLowerCase()
  const focusExerciseOptions = listFocusExerciseOptions()
  const visibleExercises = focusExerciseOptions
    .filter((exercise) => selectedIds.has(exercise.id) || normalizedQuery === '' || exercise.name.toLowerCase().includes(normalizedQuery))
    .sort((a, b) => {
      const selectedDifference = Number(selectedIds.has(b.id)) - Number(selectedIds.has(a.id))
      return selectedDifference !== 0 ? selectedDifference : a.name.localeCompare(b.name)
    })
    .slice(0, MAX_VISIBLE_FOCUS_EXERCISES)

  function toggle(exerciseId: string) {
    if (selectedIds.has(exerciseId)) {
      onChange(value.filter((id) => id !== exerciseId))
      return
    }
    if (value.length >= MAX_FOCUS_EXERCISES) return
    onChange([...value, exerciseId])
  }

  return (
    <Field
      label="Program focus lifts"
      hint={`${value.length}/${MAX_FOCUS_EXERCISES} selected`}
    >
      <p className="text-xs leading-5 text-muted-deep">{description}</p>
      <input
        type="search"
        aria-label="Search program focus exercises"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search strength exercises"
        disabled={disabled}
        className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink disabled:opacity-50"
      />
      <div aria-label="Program focus exercise choices" className="mt-2 grid max-h-64 gap-1.5 overflow-y-auto sm:grid-cols-2">
        {visibleExercises.map((exercise) => {
          const selected = selectedIds.has(exercise.id)
          return (
            /* Deliberate raw exception: selectable exercise cards own their border, padding, and row layout. */
            <button
              key={exercise.id}
              type="button"
              aria-pressed={selected}
              aria-label={`${selected ? 'Remove' : 'Select'} ${exercise.name} as program focus exercise`}
              disabled={disabled || (!selected && value.length >= MAX_FOCUS_EXERCISES)}
              onClick={() => toggle(exercise.id)}
              className={`flex min-w-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-40 ${
                selected ? 'border-accent bg-accent/10 text-ink' : 'border-ink/[0.08] bg-base-deep text-muted'
              }`}
            >
              <span className="min-w-0 flex-1 break-words">{exercise.name}</span>
              <span className="shrink-0 text-eyebrow uppercase tracking-wide">
                {selected ? 'Selected' : 'Select'}
              </span>
            </button>
          )
        })}
      </div>
      {visibleExercises.length === 0 && (
        <EmptyState
          className="mt-2"
          title="No focus exercises match that search"
          description="Try a different search to choose a program focus lift."
        />
      )}
      {focusExerciseOptions.length > visibleExercises.length && normalizedQuery === '' && (
        <p className="mt-2 text-xs text-muted-deep">Search to find another lift.</p>
      )}
    </Field>
  )
}

function ProgramCreator({
  plan,
  templates,
  onCreated,
}: {
  plan: PlanConfig
  templates: TemplateSummary[] | undefined
  onCreated: () => void
}) {
  const [name, setName] = useState('My Program')
  const [cycleCount, setCycleCount] = useState(4)
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([])
  const [creating, setCreating] = useState(false)
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState(plan.workoutsPerWeek)
  const [sessionDurationMin, setSessionDurationMin] = useState(plan.sessionDurationMin)
  const [trainingSplit, setTrainingSplit] = useState<TrainingSplit>(plan.trainingSplit)
  const [goal, setGoal] = useState<Goal>(plan.goal)
  const [scheduleDays, setScheduleDays] = useState<number[]>(plan.scheduleDays)
  const [deloadMode, setDeloadMode] = useState<ProgramDeloadMode>('none')
  const [focusMuscleTargets, setFocusMuscleTargets] = useState<PlanMuscleFocus[]>(
    plan.focusMuscleTargets.map((item) => ({ ...item })),
  )
  const [deprioritizedMuscleGroupIds, setDeprioritizedMuscleGroupIds] = useState<number[]>([
    ...plan.deprioritizedMuscleGroupIds,
  ])
  const [focusExerciseIds, setFocusExerciseIds] = useState<string[]>([
    ...(plan.focusExercisesEnabled ? plan.focusExerciseIds ?? [] : []),
  ])
  const templateList = templates ?? []
  const starterPrograms = listStarterPrograms()
  const selectedSet = new Set(selectedTemplateIds)
  const selectedIdsInList = templateList
    .filter(({ template, exerciseCount }) => exerciseCount > 0 && selectedSet.has(template.id))
    .map(({ template }) => template.id)

  function toggleTemplate(id: string) {
    setSelectedTemplateIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    )
  }

  function toggleScheduleDay(day: number) {
    const selected = scheduleDays.includes(day)
    const next = selected ? scheduleDays.filter((item) => item !== day) : [...scheduleDays, day]
    setScheduleDays(next.length > 0 ? next : scheduleDays)
  }

  async function createFromTemplates() {
    if (creating || selectedIdsInList.length === 0) return
    setCreating(true)
    try {
      await createProgramFromTemplates({
        name,
        cycleCount,
        workoutsPerWeek,
        scheduleDays,
        sessionDurationMin,
        trainingSplit,
        goal,
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
        gymProfileId: plan.activeGymProfileId,
        deloadMode,
        templateIds: selectedIdsInList,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not create program', { label: 'Retry', onClick: () => void createFromTemplates() })
    } finally {
      setCreating(false)
    }
  }

  async function createFromScratch() {
    if (creating) return
    setCreating(true)
    try {
      await createProgramFromScratch({
        name,
        cycleCount,
        workoutsPerWeek,
        scheduleDays,
        sessionDurationMin,
        trainingSplit,
        goal,
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
        gymProfileId: plan.activeGymProfileId,
        deloadMode,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not create program', { label: 'Retry', onClick: () => void createFromScratch() })
    } finally {
      setCreating(false)
    }
  }

  async function createFromCurrentPlan() {
    if (creating) return
    setCreating(true)
    try {
      await createGeneratedProgram({
        name,
        cycleCount,
        deloadMode,
        workoutsPerWeek,
        scheduleDays,
        sessionDurationMin,
        trainingSplit,
        goal,
        gymProfileId: plan.activeGymProfileId,
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not generate program', { label: 'Retry', onClick: () => void createFromCurrentPlan() })
    } finally {
      setCreating(false)
    }
  }

  async function createStarter(slug: string) {
    if (creating) return
    setCreating(true)
    try {
      await createStarterProgram(slug, deloadMode, {
        focusMuscleTargets,
        deprioritizedMuscleGroupIds,
        focusExerciseIds,
      })
      setSelectedTemplateIds([])
      onCreated()
    } catch (err) {
      reportError(err, 'Could not create starter program', { label: 'Retry', onClick: () => void createStarter(slug) })
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-ink/[0.07] pb-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
        <Field label="New program">
          <input
            aria-label="New program name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
        <Field label="Cycles">
          <input
            type="number"
            inputMode="numeric"
            aria-label="New program cycles"
            min={1}
            max={52}
            value={cycleCount}
            onChange={(e) => setCycleCount(Number(e.target.value) || 1)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>

      <Field
        label="Training split"
        hint={`${trainingSplitOption(trainingSplit).description} ${trainingSplitOption(trainingSplit).tradeoff}`}
      >
        <Segmented<TrainingSplit>
          value={trainingSplit}
          onChange={(v) => setTrainingSplit(v)}
          options={TRAINING_SPLIT_OPTIONS}
        />
      </Field>

      <Field label="Goal">
        <Segmented<Goal>
          value={goal}
          onChange={(v) => setGoal(v)}
          options={[
            { value: 'build_muscle', label: 'Muscle' },
            { value: 'strength', label: 'Strength' },
            { value: 'endurance', label: 'Endurance' },
            { value: 'general', label: 'General' },
          ]}
        />
      </Field>

      <ProgramEmphasisFields
        focusMuscleTargets={focusMuscleTargets}
        deprioritizedMuscleGroupIds={deprioritizedMuscleGroupIds}
        disabled={creating}
        onChange={({ focusMuscleTargets: nextFocus, deprioritizedMuscleGroupIds: nextDeprioritized }) => {
          setFocusMuscleTargets(nextFocus)
          setDeprioritizedMuscleGroupIds(nextDeprioritized)
        }}
      />
      <ProgramFocusExerciseFields
        value={focusExerciseIds}
        disabled={creating}
        description="This ordered list is copied into the program's generation intent; it does not change My plan."
        onChange={setFocusExerciseIds}
      />

      <Field
        label="Scheduled deload"
        hint="Reduce rep-based work by one set and 10% load during the first or last cycle. Timed activities are unchanged."
      >
        <select
          aria-label="Scheduled deload for new program"
          value={deloadMode}
          onChange={(e) => setDeloadMode(e.target.value as ProgramDeloadMode)}
          className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
        >
          <option value="none">None</option>
          <option value="first_cycle">First cycle</option>
          <option value="last_cycle">Last cycle</option>
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Workouts per week">
          <input
            type="number"
            inputMode="numeric"
            aria-label="New program workouts per week"
            min={1}
            max={14}
            defaultValue={workoutsPerWeek}
            onBlur={(e) => setWorkoutsPerWeek(Number(e.target.value) || plan.workoutsPerWeek)}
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
            aria-label="New program workout time budget (minutes)"
            min={10}
            max={180}
            step={5}
            defaultValue={sessionDurationMin}
            onBlur={(e) => setSessionDurationMin(Number(e.target.value) || plan.sessionDurationMin)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        </Field>
      </div>

      <Field label="Training days" hint={`${scheduleDays.length} selected`}>
        <DayToggleGrid selectedDays={scheduleDays} onToggle={toggleScheduleDay} />
      </Field>
      {templates === undefined ? (
        <LoadingState
          label="Loading saved workouts"
          variant="skeleton"
          className="border-0 bg-transparent p-0"
        />
      ) : templateList.length === 0 ? (
        <EmptyState
          title="No saved workouts available"
          description="Create and save a workout before using it as a program day."
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {templateList.map(({ template, exerciseCount }) => {
            const available = exerciseCount > 0
            const checked = available && selectedSet.has(template.id)
            return (
              <label
                key={template.id}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
                  available ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                } ${
                  checked ? 'bg-focus ring-1 ring-accent/40' : 'bg-surface-2'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleTemplate(template.id)}
                  disabled={creating || !available}
                  className="h-4 w-4 accent-accent"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{template.name}</span>
                  <span className="block text-xs text-muted-deep">
                    {available
                      ? `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}`
                      : 'Add at least one exercise before using this saved workout.'}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      )}
      {starterPrograms.length > 0 && (
        <div className="rounded-lg border border-ink/10 bg-surface-2 px-3 py-2.5">
          <p className="text-sm font-semibold text-ink">Starter programs</p>
          <p className="mt-0.5 text-xs text-muted-deep">
            Begin with a fixed, editable plan. Each starter is copied to your local program library.
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {starterPrograms.map((starter) => (
              <div key={starter.slug} className="rounded-lg border border-ink/[0.08] bg-base-deep px-3 py-2.5">
                <p className="text-sm font-semibold text-ink">{starter.name}</p>
                <p className="mt-0.5 text-xs text-muted-deep">
                  {starter.days.length} days · {starter.cycleCount} cycles · {starter.sessionDurationMin} minutes
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-deep">{starter.description}</p>
                <Button
                  size="sm" className="mt-2"
                  type="button"
                  onClick={() => {
                    void createStarter(starter.slug)
                  }}
                  disabled={creating}
                  aria-label={`Use starter: ${starter.name}`}
                >
                  {creating ? 'Creating...' : 'Use starter'}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="rounded-lg border border-ink/10 bg-surface-2 px-3 py-2.5">
        <p className="text-sm font-semibold text-ink">Build from scratch</p>
        <p className="mt-0.5 text-xs text-muted-deep">
          Creates an empty program shell. Add blank days and exercises, then set each future prescription before starting it.
        </p>
        <Button
          size="sm" className="mt-2 self-start"
          type="button"
          onClick={() => {
            void createFromScratch()
          }}
          disabled={creating}
        >
          {creating ? 'Creating...' : 'Build from scratch'}
        </Button>
      </div>
      <div className="rounded-lg border border-accent/20 bg-focus px-3 py-2.5">
        <p className="text-sm font-semibold text-ink">Generate from current plan</p>
        <p className="mt-0.5 text-xs text-muted-deep">
          Builds {plan.workoutsPerWeek} generated day{plan.workoutsPerWeek === 1 ? '' : 's'} from your current split, recovery, and training history. You can edit each day before starting it.
        </p>
        <Button
          size="sm" className="mt-2 self-start"
          onClick={() => {
            void createFromCurrentPlan()
          }}
          disabled={creating}
        >
          {creating ? 'Generating...' : 'Generate from current plan'}
        </Button>
      </div>
      <Button
        size="sm" className="self-start"
        onClick={() => {
          void createFromTemplates()
        }}
        disabled={creating || selectedIdsInList.length === 0}
      >
        {creating ? 'Creating...' : `Create program${selectedIdsInList.length > 0 ? ` (${selectedIdsInList.length})` : ''}`}
      </Button>
    </div>
  )
}

function ProgramDayEditor({
  program,
  templateId,
  plan,
  isRestDay,
}: {
  program: Program
  templateId: string
  plan: PlanConfig
  isRestDay: boolean
}) {
  const [replacementSlot, setReplacementSlot] = useState<string | null>(null)
  const [replacementScope, setReplacementScope] = useState<ProgramReplacementScope>('program')
  const [replacementBusy, setReplacementBusy] = useState<string | null>(null)
  const [structuralBusy, setStructuralBusy] = useState<string | null>(null)
  const [exerciseQuery, setExerciseQuery] = useState('')
  const [selectedExerciseId, setSelectedExerciseId] = useState('')
  const [exerciseBusy, setExerciseBusy] = useState(false)
  const recentExerciseTimestampsById = useRecentExerciseTimestamps()
  const replacementAsOf = Date.now()
  const cycleIndex = Math.max(0, Math.min(Math.round(program.currentCycleIndex), Math.max(0, Math.round(program.cycleCount) - 1)))
  const exercises = useLiveQuery(
    () => getTemplateExercisesForProgramCycle(program.id, templateId, cycleIndex),
    [program.id, templateId, cycleIndex],
  )
  const feedbackRows = useLiveQuery(() => db.exerciseFeedback.toArray(), [])
  const feedbackById = new Map((feedbackRows ?? []).map((feedback) => [feedback.exerciseId, feedback]))
  const normalizedExerciseQuery = exerciseQuery.trim().toLowerCase()
  const exerciseOptions = EXERCISES
    .filter((exercise) =>
      normalizedExerciseQuery.length === 0 || exercise.name.toLowerCase().includes(normalizedExerciseQuery),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, MAX_VISIBLE_PROGRAM_EXERCISES)

  async function replaceSlot(
    id: string,
    replacementExerciseId: string,
    scope: ProgramReplacementScope,
  ) {
    if (replacementBusy || structuralBusy || exerciseBusy) return
    setReplacementBusy(id)
    try {
      if (scope === 'current_cycle') {
        await replaceProgramCycleExercise(program.id, id, replacementExerciseId)
      } else {
        await replaceProgramTemplateExercise(program.id, id, replacementExerciseId)
      }
      setReplacementSlot(null)
    } catch (err) {
      reportError(err, 'Could not replace program exercise', { label: 'Retry', onClick: () => void replaceSlot(id, replacementExerciseId, scope) })
    } finally {
      setReplacementBusy(null)
    }
  }

  async function addExercise() {
    if (exerciseBusy || replacementBusy || structuralBusy || !selectedExerciseId) return
    setExerciseBusy(true)
    try {
      await addProgramTemplateExercise(program.id, templateId, selectedExerciseId)
      setSelectedExerciseId('')
      setExerciseQuery('')
    } catch (err) {
      reportError(err, 'Could not add program exercise', { label: 'Retry', onClick: () => void addExercise() })
    } finally {
      setExerciseBusy(false)
    }
  }

  async function moveSlot(id: string, direction: -1 | 1) {
    if (structuralBusy || replacementBusy || exerciseBusy) return
    setStructuralBusy(id)
    try {
      await moveProgramTemplateExercise(program.id, id, direction)
    } catch (err) {
      reportError(err, 'Could not move program exercise', { label: 'Retry', onClick: () => void moveSlot(id, direction) })
    } finally {
      setStructuralBusy(null)
    }
  }

  async function removeSlot(id: string, exerciseName: string) {
    if (
      structuralBusy ||
      replacementBusy ||
      exerciseBusy ||
      !window.confirm(`Remove ${exerciseName} from this program day? Existing workout history stays unchanged.`)
    ) return
    setStructuralBusy(id)
    try {
      await removeProgramTemplateExercise(program.id, id)
      setReplacementSlot(null)
    } catch (err) {
      reportError(err, 'Could not remove program exercise', { label: 'Retry', onClick: () => void removeSlot(id, exerciseName) })
    } finally {
      setStructuralBusy(null)
    }
  }

  if (exercises === undefined) {
    return <LoadingState label="Loading program-day exercises" variant="skeleton" className="mt-2 border-0 bg-transparent p-0" />
  }
  if (isRestDay) {
    return (
      <div className="border-t border-ink/[0.07] pt-2">
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted-deep">
          This slot is an explicit rest day. It creates no workout or logged sets. Mark it as a training day above before adding exercises.
        </p>
      </div>
    )
  }
  return (
    <div className="border-t border-ink/[0.07] pt-2">
      <div className="flex flex-col gap-2 rounded-lg bg-surface-2 px-3 py-2">
        <div>
          <p className="text-xs font-semibold text-ink">Add exercise</p>
          <p className="ol-secondary mt-0.5 leading-4 text-muted-deep">
            New slots start at 3 sets × 10 reps with your default rest. Edit the prescription below after adding it.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="search"
            value={exerciseQuery}
            onChange={(e) => setExerciseQuery(e.target.value)}
            placeholder="Search exercises"
            aria-label={`Search exercises for ${program.name} ${templateId}`}
            disabled={exerciseBusy || replacementBusy != null || structuralBusy != null}
            className="min-h-11 flex-1 rounded bg-base-deep px-3 py-2 text-xs text-ink disabled:opacity-50"
          />
          <select
            value={selectedExerciseId}
            onChange={(e) => setSelectedExerciseId(e.target.value)}
            aria-label={`Exercise to add to ${program.name} ${templateId}`}
            disabled={exerciseBusy || replacementBusy != null || structuralBusy != null}
            className="min-h-11 flex-1 rounded bg-base-deep px-3 py-2 text-xs text-ink disabled:opacity-50"
          >
            <option value="">Choose exercise</option>
            {exerciseOptions.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>
                {exercise.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="primary"
            size="sm"
            radius="md"
            onClick={() => void addExercise()}
            disabled={exerciseBusy || replacementBusy != null || structuralBusy != null || !selectedExerciseId}
          >
            {exerciseBusy ? 'Adding...' : 'Add exercise'}
          </Button>
        </div>
        {exerciseOptions.length === 0 && (
          <EmptyState
            className="mt-2"
            title="No exercises match that search"
            description="Try a different search to add an exercise to this program day."
          />
        )}
      </div>
      {exercises.length === 0 ? (
        <EmptyState
          className="mt-2"
          title="No exercises in this program day"
          description="Add an exercise above to build this training day."
        />
      ) : (
        <ul className="mt-2 flex flex-col gap-2">
          {exercises.map((slot, index) => {
            const exercise = getExercise(slot.exerciseId)
            const exerciseName = exercise?.name ?? slot.exerciseId
            const replacementCandidates = exercise
              ? listReplacementCandidates(exercise, {
                  plan,
                  exerciseFeedbackById: feedbackById,
                  recentExerciseTimestampsById,
                  now: replacementAsOf,
                })
              : []
            const disabled = replacementBusy != null || exerciseBusy || structuralBusy != null
            return (
              <li key={slot.id} className="rounded-lg bg-surface-2 px-3 py-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <p className="min-w-0 break-words text-sm font-medium text-ink">{exerciseName}</p>
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      type="button"
                      variant="subtle"
                      size="xs"
                      radius="md"
                      onClick={() => setReplacementSlot((current) => current === slot.id ? null : slot.id)}
                      disabled={disabled}
                      aria-label={`Replace ${exerciseName}`}
                    >
                      {replacementSlot === slot.id ? 'Close' : 'Replace'}
                    </Button>
                    {/* Deliberate raw exception: icon-only reorder/remove controls own fixed h-7/w-7 geometry. */}
                    <button
                      type="button"
                      onClick={() => void moveSlot(slot.id, -1)}
                      disabled={disabled || index === 0}
                      aria-label={`Move ${exerciseName} up`}
                      title="Move exercise up"
                      className="inline-flex h-7 w-7 items-center justify-center rounded bg-base-deep text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ChevronUpIcon className="h-4 w-4" />
                    </button>
                    {/* Deliberate raw exception: icon-only reorder/remove controls own fixed h-7/w-7 geometry. */}
                    <button
                      type="button"
                      onClick={() => void moveSlot(slot.id, 1)}
                      disabled={disabled || index === exercises.length - 1}
                      aria-label={`Move ${exerciseName} down`}
                      title="Move exercise down"
                      className="inline-flex h-7 w-7 items-center justify-center rounded bg-base-deep text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ChevronDownIcon className="h-4 w-4" />
                    </button>
                    {/* Deliberate raw exception: icon-only reorder/remove controls own fixed h-7/w-7 geometry. */}
                    <button
                      type="button"
                      onClick={() => void removeSlot(slot.id, exerciseName)}
                      disabled={disabled}
                      aria-label={`Remove ${exerciseName} from program day`}
                      title="Remove exercise"
                      className="inline-flex h-7 w-7 items-center justify-center rounded bg-base-deep text-muted hover:text-danger disabled:opacity-30"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-muted-deep">Edit this program day&apos;s future prescription. Weights are entered in kilograms; choose this day, the current cycle only, or every matching program slot.</p>
                <TemplatePrescriptionForm
                  key={`${slot.id}:${slot.exerciseId}:${cycleIndex}`}
                  slot={slot}
                  exerciseName={exerciseName}
                  disabled={disabled}
                  supportsWarmup={exercise?.category == null || exercise.category === 'strength'}
                  programScoped
                  currentCycleIndex={cycleIndex}
                  onSave={(patch, scope) => updateProgramTemplateExercisePrescription(program.id, slot.id, patch, scope)}
                />
                {replacementSlot === slot.id && (
                  <div
                    className="mt-2 border-t border-ink/[0.07] pt-2"
                    aria-label={`Replace ${exerciseName}`}
                  >
                    <p className="text-xs font-semibold text-ink">Choose a similar exercise</p>
                    <div
                      className="mt-2 flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label={`Replacement scope for ${exerciseName}`}
                    >
                      <span className="ol-secondary text-muted-deep">Apply to:</span>
                      <Button
                        type="button"
                        variant={replacementScope === 'program' ? 'primary' : 'subtle'}
                        size="xs"
                        radius="md"
                        aria-pressed={replacementScope === 'program'}
                        onClick={() => setReplacementScope('program')}
                        disabled={replacementBusy != null || structuralBusy != null || exerciseBusy}
                      >
                        Future program workouts
                      </Button>
                      <Button
                        type="button"
                        variant={replacementScope === 'current_cycle' ? 'primary' : 'subtle'}
                        size="xs"
                        radius="md"
                        aria-pressed={replacementScope === 'current_cycle'}
                        onClick={() => setReplacementScope('current_cycle')}
                        disabled={replacementBusy != null || structuralBusy != null || exerciseBusy}
                      >
                        Cycle {cycleIndex + 1} only
                      </Button>
                    </div>
                    {replacementCandidates.length === 0 ? (
                      <EmptyState
                        className="mt-2"
                        title="No eligible alternatives"
                        description="Try another exercise or adjust the plan to broaden replacements."
                      />
                    ) : (
                      <div className="mt-1.5 grid gap-1.5">
                        {replacementCandidates.map((candidate) => (
                          /* Deliberate raw exception: replacement candidates are multi-line cards with custom layout. */
                          <button
                            key={candidate.exercise.id}
                            type="button"
                            onClick={() => void replaceSlot(slot.id, candidate.exercise.id, replacementScope)}
                            disabled={replacementBusy != null || structuralBusy != null || exerciseBusy}
                            className="rounded-lg border border-ink/[0.08] bg-surface-2 px-2.5 py-2 text-left hover:border-accent/50 disabled:opacity-50"
                          >
                            <span className="block text-xs font-semibold text-ink">{candidate.exercise.name}</span>
                            {candidate.reasons.length > 0 && (
                              <span className="ol-secondary mt-0.5 block leading-4 text-muted-deep">
                                {candidate.reasons.slice(0, 2).join(' · ')}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function ProgramDayList({ program, plan }: { program: Program; plan: PlanConfig }) {
  const programId = program.id
  const [busyDay, setBusyDay] = useState<string | null>(null)
  const [selectedTemplateId, setSelectedTemplateId] = useState('')
  const [newDayName, setNewDayName] = useState('')
  const [expandedDayId, setExpandedDayId] = useState<string | null>(null)
  const days = useLiveQuery(() => listProgramDaySummaries(programId), [programId])
  const templates = useLiveQuery(() => listTemplateSummaries(), [])

  async function moveDay(templateId: string, direction: -1 | 1) {
    if (busyDay) return
    setBusyDay(`move:${templateId}`)
    try {
      await surface(
        moveProgramDay(programId, templateId, direction),
        'Could not move program day',
        () => moveProgramDay(programId, templateId, direction),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function copyDay(templateId: string) {
    if (busyDay) return
    setBusyDay(`copy:${templateId}`)
    try {
      await surface(
        duplicateProgramDay(programId, templateId),
        'Could not duplicate program day',
        () => duplicateProgramDay(programId, templateId),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function renameDay(templateId: string, current: string) {
    if (busyDay) return
    const next = prompt('Rename program day', current)
    if (next == null) return
    setBusyDay(`rename:${templateId}`)
    try {
      await surface(
        renameProgramDay(programId, templateId, next),
        'Could not rename program day',
        () => renameProgramDay(programId, templateId, next),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function addDay() {
    if (busyDay || !selectedTemplateId) return
    setBusyDay(`add:${selectedTemplateId}`)
    try {
      await surface(
        addProgramDayFromTemplate(programId, selectedTemplateId),
        'Could not add program day',
        () => addProgramDayFromTemplate(programId, selectedTemplateId),
      )
      setSelectedTemplateId('')
    } finally {
      setBusyDay(null)
    }
  }

  async function addBlankDay() {
    if (busyDay) return
    setBusyDay('add-blank')
    try {
      await surface(
        addProgramDay(programId, newDayName),
        'Could not add blank program day',
        () => addProgramDay(programId, newDayName),
      )
      setNewDayName('')
    } finally {
      setBusyDay(null)
    }
  }

  async function addRestDay() {
    if (busyDay) return
    setBusyDay('add-rest')
    try {
      await surface(
        addProgramRestDay(programId, newDayName || 'Rest day'),
        'Could not add rest day',
        () => addProgramRestDay(programId, newDayName || 'Rest day'),
      )
      setNewDayName('')
    } finally {
      setBusyDay(null)
    }
  }

  async function toggleRestDay(templateId: string, isRestDay: boolean) {
    if (busyDay) return
    setBusyDay(`rest:${templateId}`)
    try {
      await surface(
        setProgramDayRestStatus(programId, templateId, !isRestDay),
        isRestDay ? 'Could not mark program day as training' : 'Could not mark program day as rest',
        () => setProgramDayRestStatus(programId, templateId, !isRestDay),
      )
    } finally {
      setBusyDay(null)
    }
  }

  async function removeDay(templateId: string, name: string) {
    if (busyDay || !confirm(`Delete day "${name}" from this program? Existing workouts and logs will be kept.`)) return
    setBusyDay(`delete:${templateId}`)
    try {
      await surface(
        deleteProgramDay(programId, templateId),
        'Could not delete program day',
        () => deleteProgramDay(programId, templateId),
      )
    } finally {
      setBusyDay(null)
    }
  }

  if (days === undefined) {
    return <LoadingState label="Loading program days" variant="skeleton" className="mt-3 border-0 bg-transparent p-0" />
  }
  const templateList = templates ?? []
  const addableTemplateList = templateList.filter(({ exerciseCount }) => exerciseCount > 0)

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-ink/[0.07] pt-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={newDayName}
          onChange={(e) => setNewDayName(e.target.value)}
          placeholder={`Day ${days.length + 1}`}
          aria-label="New program day name"
          disabled={busyDay != null}
          className="min-h-11 flex-1 rounded bg-base-deep px-3 py-2 text-xs text-ink disabled:opacity-50"
        />
        <Button
          type="button"
          variant="primary"
          size="sm"
          radius="md"
          onClick={() => void addBlankDay()}
          disabled={busyDay != null}
        >
          {busyDay === 'add-blank' ? 'Adding...' : 'Add blank day'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          radius="md"
          onClick={() => void addRestDay()}
          disabled={busyDay != null}
        >
          {busyDay === 'add-rest' ? 'Adding...' : 'Add rest day'}
        </Button>
      </div>
      {templates === undefined ? (
        <LoadingState label="Loading saved workouts" variant="skeleton" className="border-0 bg-transparent p-0" />
      ) : addableTemplateList.length > 0 ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={selectedTemplateId}
            onChange={(e) => setSelectedTemplateId(e.target.value)}
            aria-label="Saved workout to add as program day"
            className="min-h-11 flex-1 rounded bg-base-deep px-3 py-2 text-xs text-ink"
          >
            <option value="">Add saved workout</option>
            {addableTemplateList.map(({ template, exerciseCount }) => (
              <option key={template.id} value={template.id}>
                {template.name} ({exerciseCount})
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            radius="md"
            onClick={() => {
              void addDay()
            }}
            disabled={busyDay != null || !selectedTemplateId}
          >
            {busyDay?.startsWith('add:') ? 'Adding...' : 'Add day'}
          </Button>
        </div>
      ) : templateList.length > 0 ? (
        <p className="text-xs text-muted-deep">
          Saved workouts need at least one exercise before they can become a program day.
        </p>
      ) : null}
      {days.length === 0 ? (
        <EmptyState
          title="No days in this program"
          description="Add a blank day, rest day, or saved workout above to make this program startable."
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {days.map(({ template, exerciseCount }, index) => {
            const disabled = busyDay != null
            return (
              <li
                key={template.id}
                className="flex flex-col gap-2 rounded-lg bg-base-deep px-3 py-2"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      Day {index + 1}: {template.name}
                    </p>
                    <p className="text-xs text-muted-deep">
                      {template.isRestDay === true
                        ? 'Explicit rest day · no workout created'
                        : `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      radius="md"
                      aria-expanded={expandedDayId === template.id}
                      onClick={() => setExpandedDayId((current) => current === template.id ? null : template.id)}
                      disabled={disabled}
                    >
                      {expandedDayId === template.id
                        ? 'Close editor'
                        : template.isRestDay === true ? 'View rest day' : 'Edit exercises'}
                    </Button>
                    {(template.isRestDay === true || exerciseCount === 0) && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        radius="md"
                        onClick={() => void toggleRestDay(template.id, template.isRestDay === true)}
                        disabled={disabled}
                      >
                        {busyDay === `rest:${template.id}`
                          ? 'Saving...'
                          : template.isRestDay === true ? 'Mark training day' : 'Mark rest day'}
                      </Button>
                    )}
                  {/* Deliberate raw exception: icon-only reorder/remove controls own fixed h-8/w-8 geometry. */}
                  <button
                    type="button"
                    onClick={() => {
                      void moveDay(template.id, -1)
                    }}
                    disabled={disabled || index === 0}
                    aria-label="Move day up"
                    title="Move day up"
                    className="inline-flex h-8 w-8 items-center justify-center rounded bg-surface-2 text-muted hover:text-ink disabled:opacity-30"
                  >
                    <ChevronUpIcon className="h-4 w-4" />
                  </button>
                  {/* Deliberate raw exception: icon-only reorder/remove controls own fixed h-8/w-8 geometry. */}
                  <button
                    type="button"
                    onClick={() => {
                      void moveDay(template.id, 1)
                    }}
                    disabled={disabled || index === days.length - 1}
                    aria-label="Move day down"
                    title="Move day down"
                    className="inline-flex h-8 w-8 items-center justify-center rounded bg-surface-2 text-muted hover:text-ink disabled:opacity-30"
                  >
                    <ChevronDownIcon className="h-4 w-4" />
                  </button>
                  <Button
                    variant="secondary"
                    size="xs"
                    radius="md"
                    onClick={() => {
                      void copyDay(template.id)
                    }}
                    disabled={disabled}
                  >
                    {busyDay === `copy:${template.id}` ? 'Copying...' : 'Duplicate'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    radius="md"
                    onClick={() => {
                      void renameDay(template.id, template.name)
                    }}
                    disabled={disabled}
                  >
                    {busyDay === `rename:${template.id}` ? 'Renaming...' : 'Rename'}
                  </Button>
                  {/* Deliberate raw exception: icon-only reorder/remove controls own fixed h-8/w-8 geometry. */}
                  <button
                    type="button"
                    onClick={() => {
                      void removeDay(template.id, template.name)
                    }}
                    disabled={disabled || days.length <= 1}
                    aria-label="Delete day"
                    title="Delete day"
                    className="inline-flex h-8 w-8 items-center justify-center rounded bg-surface-2 text-muted hover:text-danger disabled:opacity-30"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                  </div>
                </div>
                {expandedDayId === template.id && (
                  <ProgramDayEditor
                    program={program}
                    templateId={template.id}
                    plan={plan}
                    isRestDay={template.isRestDay === true}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function programStatusLabel(status: ProgramStatus): string {
  switch (status) {
    case 'active':
      return 'Active'
    case 'completed':
      return 'Completed'
    case 'archived':
      return 'Archived'
    case 'library':
      return 'Library'
  }
}

function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function programEmphasisSummary(program: Program): string | null {
  const focusExercises = (program.focusExerciseIds ?? [])
    .map((id) => getExercise(id)?.name ?? id)
    .filter((name): name is string => name != null)
  const focus = (program.focusMuscleTargets ?? [])
    .map((target) => {
      const name = MUSCLE_GROUPS.find((muscle) => muscle.id === target.muscleGroupId)?.name
      return name ? `${name} ${target.points}` : null
    })
    .filter((name): name is string => name != null)
  const deprioritized = (program.deprioritizedMuscleGroupIds ?? [])
    .map((id) => MUSCLE_GROUPS.find((muscle) => muscle.id === id)?.name ?? null)
    .filter((name): name is string => name != null)
  const parts: string[] = []
  if (focusExercises.length > 0) parts.push(`Focus lifts: ${focusExercises.join(', ')}`)
  if (focus.length > 0) parts.push(`Focus: ${focus.join(', ')}`)
  if (deprioritized.length > 0) parts.push(`Lower priority: ${deprioritized.join(', ')}`)
  return parts.length > 0 ? parts.join(' · ') : null
}

function safeFileNamePart(name: string): string {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return safe || 'program'
}
