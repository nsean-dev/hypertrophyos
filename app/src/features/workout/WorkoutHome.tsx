import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { saveExportText } from '../../lib/saveExport'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, NavLink } from 'react-router'
import { db } from '../../db/db'
import { EQUIPMENT, getExercise } from '../../db/content'
import {
  createWorkout,
  createWorkoutFromProgramNextDay,
  skipProgramRestDay,
  createWorkoutFromOnDemand,
  generateAndCreateWorkout,
  createWorkoutFromTemplateWithOptions,
  deleteTemplate,
  duplicateTemplate,
  getTemplateExercises,
  moveTemplateExercise,
  renameTemplate,
  exportWorkoutTemplateJson,
  importWorkoutTemplateJson,
  listProgramDaySummaries,
  listProgramSummaries,
  listGymProfileSummaries,
  listTemplateSummaries,
  removeTemplateExercise,
  replaceTemplateExercise,
  resumeWorkout,
  sortPausedWorkouts,
  applyGymProfile,
  updateTemplateExercisePrescription,
} from '../../db/operations'
import type { GenerateWorkoutOptions, GymProfileSummary, TemplateStartOptions } from '../../db/operations'
import { localDayKey } from '../../lib/date'
import { parseNonNegative } from '../../lib/num'
import { formatWeight } from '../../lib/units'
import { isWorkoutVisibleAt } from '../../lib/historyTime'
import { formatProgramProgress } from '../../lib/programs'
import { listOnDemandWorkouts } from '../../lib/onDemandWorkouts'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { getWorkoutScheduleContext } from '../../lib/workoutSchedule'
import { listReplacementCandidates } from '../../engines/replacement'
import type { DashboardAnalyticsScope } from '../../lib/analyticsScope'
import { Button, LinkButton } from '../../ui'
import { useLocalToday } from '../../ui/useLocalToday'
import { reportError, surface } from '../../ui/errors'
import { WorkoutRequestBlockedError } from '../../lib/workoutRequestError'
import { recoveryStatus } from '../../lib/recoveryThreshold'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { ChevronDownIcon, ChevronUpIcon, PlayIcon, TrashIcon } from '../../ui/icons'
import { TemplatePrescriptionForm } from '../../ui/TemplatePrescriptionForm'
import {
  NextWorkoutWidget,
  RecoveryStatusWidget,
  WeeklyTargetWidget,
  StrengthTrendWidget,
  RecentPRsWidget,
  ProgramAdherenceWidget,
  MaxEffortPromptWidget,
  BodyCompositionWidget,
  VolumeMixWidget,
  TopExercisesWidget,
  ProgramCycleComparisonWidget,
} from '../../ui/widgets'
import { OnDemandWorkoutSection } from '../../ui/widgets/OnDemandWorkoutSection'
import { GENERATOR_CONFIG } from '../../engines/generator'
import { isNativeApp } from '../../lib/nativeRestAlert'
import { usePlanConfig, useRecentExerciseTimestamps, useRecovery, useSettings } from '../../ui/hooks'
import type { PlanConfig, TemplateExercise, Units } from '../../types'

type SessionEquipmentMode = 'plan' | 'bodyweight' | 'custom'
const MAX_TIMEOUT_MS = 2_147_483_647

function listSessionEquipmentOptions() {
  return EQUIPMENT.filter((equipment) => equipment !== 'body only')
}

function parseSessionDuration(raw: string): number | undefined | null {
  if (raw.trim() === '') return undefined
  const parsed = parseNonNegative(raw)
  if (parsed == null || parsed < 10 || parsed > 180) return null
  return Math.round(parsed)
}

function formatPrescriptionDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return minutes > 0
    ? `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
    : `${remainingSeconds}s`
}

function summarizeTemplateExercise(slot: TemplateExercise, units: Units, labelSavedLoad: boolean): string {
  const sets = slot.targetSets
  if (slot.targetDurationS != null) {
    const roundCount = sets ?? slot.roundDurationsS?.length ?? null
    const durations = slot.roundDurationsS?.length
      ? slot.roundDurationsS.map(formatPrescriptionDuration).join(' / ')
      : roundCount != null && roundCount > 1
        ? `${roundCount} × ${formatPrescriptionDuration(slot.targetDurationS)}`
        : formatPrescriptionDuration(slot.targetDurationS)
    const rests = slot.roundRestSeconds?.length
      ? ` · rest ${slot.roundRestSeconds.map(formatPrescriptionDuration).join(' / ')}`
      : slot.restSeconds == null ? '' : ` · ${formatPrescriptionDuration(slot.restSeconds)} rest`
    const rounds = roundCount == null
      ? 'Timed rounds'
      : `${roundCount} timed ${roundCount === 1 ? 'round' : 'rounds'}`
    return `${rounds} · ${durations}${rests}`
  }

  const targets = [
    sets != null && slot.targetReps != null
      ? `${sets} × ${slot.targetReps} reps`
      : sets != null
        ? `${sets} ${sets === 1 ? 'set' : 'sets'}`
        : slot.targetReps != null
          ? `${slot.targetReps} reps`
          : 'Set and rep targets not set',
    slot.targetWeightKg == null
      ? null
      : `${labelSavedLoad ? 'saved load ' : ''}${formatWeight(slot.targetWeightKg, units, units === 'kg' ? 2 : 1)}`,
    slot.restSeconds == null ? null : `${formatPrescriptionDuration(slot.restSeconds)} rest`,
    slot.warmupSets?.length
      ? `${slot.warmupSets.length} warm-up ${slot.warmupSets.length === 1 ? 'ramp' : 'ramps'}`
      : null,
  ].filter((target): target is string => target != null)
  return targets.join(' · ')
}

function activeProgramActionName(
  programName: string,
  dayName: string | undefined,
  isRestDay: boolean,
  isBusy: boolean,
): string {
  const verb = isBusy ? (isRestDay ? 'Skipping' : 'Starting') : (isRestDay ? 'Skip' : 'Start')
  const action = isRestDay ? `${verb} rest day` : verb
  const day = dayName ?? 'next workout'
  return `${action} ${day} in ${programName}`
}

export default function WorkoutHome() {
  const navigate = useNavigate()
  const plan = usePlanConfig()
  const settings = useSettings()
  const today = useLocalToday()
  const templateFileRef = useRef<HTMLInputElement>(null)
  const recentBoundaryRef = useRef<number | null>(null)
  const [recentBoundaryRevision, setRecentBoundaryRevision] = useState(0)
  const [startingBlank, setStartingBlank] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [musclePickerOpen, setMusclePickerOpen] = useState(false)
  const [selectedMuscleIds, setSelectedMuscleIds] = useState<number[]>([])
  const [sessionDurationDraft, setSessionDurationDraft] = useState('')
  const [sessionEquipmentMode, setSessionEquipmentMode] = useState<SessionEquipmentMode>('plan')
  const [sessionEquipment, setSessionEquipment] = useState<string[]>([])
  const [sessionOverrideError, setSessionOverrideError] = useState<string | null>(null)
  const [busyTemplate, setBusyTemplate] = useState<string | null>(null)
  const [duplicatingTemplate, setDuplicatingTemplate] = useState<string | null>(null)
  const [expandedTemplate, setExpandedTemplate] = useState<string | null>(null)
  const [exportingTemplate, setExportingTemplate] = useState<string | null>(null)
  const [importingTemplate, setImportingTemplate] = useState(false)
  const [startingProgram, setStartingProgram] = useState<string | null>(null)
  const [skippingProgram, setSkippingProgram] = useState<string | null>(null)
  const [startingOnDemand, setStartingOnDemand] = useState<string | null>(null)
  const [onDemandError, setOnDemandError] = useState<string | null>(null)
  const [resumingWorkout, setResumingWorkout] = useState<string | null>(null)
  const [switchingProfile, setSwitchingProfile] = useState<string | null>(null)
  const [templateMessage, setTemplateMessage] = useState<string | null>(null)
  const [templateQuery, setTemplateQuery] = useState('')
  const [analyticsScope, setAnalyticsScope] = useState<DashboardAnalyticsScope>('all_workouts')
  const [insightsOpen, setInsightsOpen] = useState(false)
  const sessionEquipmentOptions = listSessionEquipmentOptions()

  const [templateOptions, setTemplateOptions] = useState<Record<string, TemplateStartOptions>>({})
  const active = useLiveQuery(() => db.workouts.where('status').equals('in_progress').toArray(), [])
  const paused = useLiveQuery(
    () => db.workouts.where('status').equals('planned').toArray().then(sortPausedWorkouts),
    [],
  )
  const recent = useLiveQuery(
    async () => {
      const now = Date.now()
      const workouts = await db.workouts.where('status').equals('completed').toArray()
      const nextBoundary = workouts
        .flatMap((workout) => [workout.startedAt, workout.completedAt])
        .reduce<number>(
          (nearest, timestamp) =>
            timestamp != null && Number.isFinite(timestamp) && timestamp > now
              ? Math.min(nearest, timestamp)
              : nearest,
          Number.POSITIVE_INFINITY,
        )
      recentBoundaryRef.current = Number.isFinite(nextBoundary) ? nextBoundary : null
      return workouts
        .filter((workout) => isWorkoutVisibleAt(workout, now))
        .sort((a, b) => (b.completedAt ?? b.startedAt ?? 0) - (a.completedAt ?? a.startedAt ?? 0))
        .slice(0, 3)
    },
    [today.getTime(), recentBoundaryRevision],
  )
  useEffect(() => {
    const nextBoundary = recentBoundaryRef.current
    if (nextBoundary == null) return
    const delay = Math.max(0, Math.min(MAX_TIMEOUT_MS, nextBoundary - Date.now() + 25))
    const timeoutId = window.setTimeout(() => {
      setRecentBoundaryRevision((revision) => revision + 1)
    }, delay)
    return () => window.clearTimeout(timeoutId)
  }, [recent])
  const templates = useLiveQuery(() => listTemplateSummaries(), [])
  const programs = useLiveQuery(() => listProgramSummaries(), [])
  const gymProfiles = useLiveQuery(() => listGymProfileSummaries(), [])

  async function start() {
    if (workoutStartPending || activeWorkout != null) return
    setStartingBlank(true)
    let id: string
    try {
      id = await createWorkout('New Workout')
    } catch (err) {
      reportError(err, 'Could not start workout', { label: 'Retry', onClick: () => void start() })
      setStartingBlank(false)
      return
    }
    navigate(`/workout/${id}`)
  }

  async function generate() {
    if (workoutStartPending || activeWorkout != null) return
    setGenerating(true)
    let id: string
    try {
      id = await generateAndCreateWorkout()
    } catch (err) {
      reportError(err, 'Could not generate workout', { label: 'Retry', onClick: () => void generate() })
      return
    } finally {
      setGenerating(false)
    }
    navigate(`/workout/${id}`)
  }

  function toggleMuscle(id: number) {
    setSelectedMuscleIds((current) =>
      current.includes(id) ? current.filter((selected) => selected !== id) : [...current, id],
    )
  }

  async function generateForMuscles() {
    if (workoutStartPending || activeWorkout != null || selectedMuscleIds.length === 0) return
    const sessionDurationMin = parseSessionDuration(sessionDurationDraft)
    if (sessionDurationMin === null) {
      setSessionOverrideError('Workout duration must be 10–180 minutes, or leave it blank to use the plan. No workout was started.')
      return
    }
    if (sessionEquipmentMode === 'custom' && sessionEquipment.length === 0) {
      setSessionOverrideError('Choose at least one equipment type for this workout, or use the plan settings. No workout was started.')
      return
    }
    setSessionOverrideError(null)
    const options: GenerateWorkoutOptions = { muscleGroupIds: [...selectedMuscleIds] }
    if (sessionDurationMin !== undefined) options.sessionDurationMin = sessionDurationMin
    if (sessionEquipmentMode === 'bodyweight') {
      options.sessionBodyweightOnly = true
    } else if (sessionEquipmentMode === 'custom') {
      options.sessionBodyweightOnly = false
      options.sessionEquipment = [...sessionEquipment]
    }
    setGenerating(true)
    let id: string
    try {
      id = await generateAndCreateWorkout(options)
    } catch (err) {
      // A blocked request (e.g. every picked muscle still recovering) would fail the same way again.
      if (err instanceof WorkoutRequestBlockedError) reportError(err, 'Could not generate workout')
      else reportError(err, 'Could not generate workout', { label: 'Retry', onClick: () => void generateForMuscles() })
      return
    } finally {
      setGenerating(false)
    }
    navigate(`/workout/${id}`)
  }

  function chooseSessionEquipmentMode(mode: SessionEquipmentMode) {
    setSessionEquipmentMode(mode)
    setSessionOverrideError(null)
    if (mode === 'custom' && sessionEquipment.length === 0 && plan.equipment.length > 0) {
      setSessionEquipment([...plan.equipment])
    }
  }

  function toggleSessionEquipment(equipment: string) {
    setSessionEquipment((current) =>
      current.includes(equipment)
        ? current.filter((item) => item !== equipment)
        : [...current, equipment],
    )
    setSessionOverrideError(null)
  }

  async function resumePausedWorkout(id: string) {
    if (workoutStartPending || active?.length) return
    setResumingWorkout(id)
    try {
      await resumeWorkout(id)
      navigate(`/workout/${id}`)
    } catch (err) {
      reportError(err, 'Could not resume workout', { label: 'Retry', onClick: () => void resumePausedWorkout(id) })
    } finally {
      setResumingWorkout(null)
    }
  }

  async function switchGymProfile(profileId: string) {
    if (switchingProfile || plan.activeGymProfileId === profileId) return
    setSwitchingProfile(profileId)
    try {
      await applyGymProfile(profileId)
    } catch (err) {
      reportError(err, 'Could not switch gym profile', { label: 'Retry', onClick: () => void switchGymProfile(profileId) })
    } finally {
      setSwitchingProfile(null)
    }
  }

  async function startFromTemplateWithOptions(id: string, options: TemplateStartOptions) {
    if (workoutStartPending || activeWorkout != null) return
    setBusyTemplate(id)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromTemplateWithOptions(id, options)
    } catch (err) {
      reportError(err, 'Could not start from template', { label: 'Retry', onClick: () => void startFromTemplateWithOptions(id, options) })
      setBusyTemplate(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  async function startNextProgramWorkout(programId: string) {
    if (workoutStartPending || skippingProgram || activeWorkout != null) return
    setStartingProgram(programId)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromProgramNextDay(programId)
    } catch (err) {
      reportError(err, 'Could not start program workout', { label: 'Retry', onClick: () => void startNextProgramWorkout(programId) })
      setStartingProgram(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  async function skipCurrentProgramRestDay(programId: string) {
    if (startingProgram || skippingProgram) return
    setSkippingProgram(programId)
    try {
      await skipProgramRestDay(programId)
    } catch (err) {
      reportError(err, 'Could not skip program rest day', { label: 'Retry', onClick: () => void skipCurrentProgramRestDay(programId) })
    } finally {
      setSkippingProgram(null)
    }
  }

  async function startOnDemand(slug: string) {
    if (workoutStartPending || activeWorkout != null) return
    setOnDemandError(null)
    setStartingOnDemand(slug)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromOnDemand(slug)
    } catch (err) {
      reportError(err, 'Could not start on-demand workout', { label: 'Retry', onClick: () => void startOnDemand(slug) })
      setOnDemandError('Could not start this on-demand workout. No workout was created.')
      setStartingOnDemand(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  function renameTpl(id: string, current: string) {
    const next = window.prompt('Rename template', current)
    if (next == null) return // cancelled (distinct from an empty string)
    void surface(renameTemplate(id, next), 'Could not rename template', () => renameTemplate(id, next))
  }

  function removeTpl(id: string, name: string) {
    if (!window.confirm(`Delete template "${name}"?`)) return
    void surface(deleteTemplate(id), 'Could not delete template', () => deleteTemplate(id))
  }

  async function duplicateTpl(id: string) {
    if (duplicatingTemplate) return
    setDuplicatingTemplate(id)
    setTemplateMessage(null)
    try {
      await duplicateTemplate(id)
      setTemplateMessage('Saved workout duplicated.')
    } catch (err) {
      reportError(err, 'Could not duplicate template', { label: 'Retry', onClick: () => void duplicateTpl(id) })
    } finally {
      setDuplicatingTemplate(null)
    }
  }

  async function exportTpl(id: string, name: string) {
    if (exportingTemplate) return
    setExportingTemplate(id)
    setTemplateMessage(null)
    try {
      const json = await exportWorkoutTemplateJson(id)
      const day = localDayKey(Date.now())
      const exportResult = await saveExportText(
        `hypertrophyos-template-${safeFileNamePart(name)}-${day}.json`,
        json,
        'application/json',
      )
      setTemplateMessage(exportResult === 'completed'
        ? 'Saved workout exported.'
        : 'Export canceled. No file was shared.')
    } catch (err) {
      reportError(err, 'Could not export template', { label: 'Retry', onClick: () => void exportTpl(id, name) })
    } finally {
      setExportingTemplate(null)
    }
  }

  async function importTemplateFile(file: File) {
    try {
      setImportingTemplate(true)
      setTemplateMessage(null)
      await importWorkoutTemplateJson(await file.text())
      setTemplateMessage('Saved workout imported.')
    } catch (err) {
      reportError(err, 'Could not import template', { label: 'Retry', onClick: () => void importTemplateFile(file) })
    } finally {
      setImportingTemplate(false)
    }
  }

  async function onTemplateFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    await importTemplateFile(file)
    input.value = ''
  }
  const activeWorkout = active?.[0]
  const workoutStartPending =
    startingBlank ||
    generating ||
    busyTemplate != null ||
    startingProgram != null ||
    startingOnDemand != null ||
    resumingWorkout != null
  const pausedWorkouts = paused ?? []
  const onDemandWorkouts = listOnDemandWorkouts()
  const recentSorted = (recent ?? []).sort(
    (a, b) => (b.completedAt ?? b.startedAt ?? 0) - (a.completedAt ?? a.startedAt ?? 0),
  )
  const templateList = templates ?? []
  const normalizedTemplateQuery = templateQuery.trim().toLowerCase()
  const filteredTemplateList = normalizedTemplateQuery
    ? templateList.filter(({ template, templateExercises }) => {
        const searchableNames = [
          template.name,
          ...(templateExercises ?? []).map((slot) => getExercise(slot.exerciseId)?.name ?? slot.exerciseId),
        ]
        return searchableNames.some((name) => name.toLowerCase().includes(normalizedTemplateQuery))
      })
    : templateList
  const gymProfileList: GymProfileSummary[] = gymProfiles ?? []
  const activeGymProfile = gymProfileList.find(({ profile }) => profile.id === plan.activeGymProfileId) ?? null
  const activeProgram = (programs ?? []).find(({ program }) => program.status === 'active') ?? null
  const scheduleContext = getWorkoutScheduleContext(activeProgram?.program ?? plan, today.getTime())
  const activeProgramDays = useLiveQuery(
    () => activeProgram ? listProgramDaySummaries(activeProgram.program.id) : Promise.resolve([]),
    [activeProgram?.program.id],
  )
  const activeProgramDay =
    activeProgram && activeProgramDays && activeProgramDays.length > 0
      ? activeProgramDays[
          Math.min(
            Math.max(Math.round(activeProgram.program.currentTemplateIndex), 0),
            activeProgramDays.length - 1,
          )
        ]
      : null
  const activeProgramDayNeedsExercises =
    activeProgramDay != null &&
    activeProgramDay.template.isRestDay !== true &&
    activeProgramDay.exerciseCount === 0
  const templateIsRegenerating = (templateId: string) => templateOptions[templateId]?.regenerate === true
  const templateWeightAdaptation = (templateId: string) =>
    templateOptions[templateId]?.weightAdaptation ?? 'original_template'
  const analyticsProgramId = analyticsScope === 'active_program'
    ? activeProgram?.program.id ?? null
    : undefined

  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      <div>
        <p className="eyebrow text-accent">Today</p>
        <h1 className="ol-screen-title mt-1 text-ink">Train</h1>
        <p className="mt-1 text-sm text-muted">Build a workout and log your sets.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Today's plan schedule">
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
              scheduleContext.isTrainingDay
                ? 'border-accent/30 bg-focus text-accent'
                : 'border-ink/8 bg-surface text-muted'
            }`}
          >
            {scheduleContext.isTrainingDay
              ? `Training day · ${scheduleContext.sessionDurationMin} minutes`
              : scheduleContext.nextTrainingDayLabel
                ? `Rest day · next ${scheduleContext.nextTrainingDayLabel}`
                : 'Rest day · no days set'}
          </span>
          <NavLink
            to="/plan"
            className="ol-text-action"
          >
            Edit schedule
          </NavLink>
        </div>
        <a
          href="#on-demand-workouts"
          className="ol-text-action mt-2"
        >
          Jump to ready workouts
        </a>
      </div>

      {/* Deliberate raw exception: the in-progress workout is a full card row with nested content. */}
      {activeWorkout ? (
        <button
          type="button"
          onClick={() => navigate(`/workout/${activeWorkout.id}`)}
          className="rounded-card border border-accent/40 bg-focus p-4 text-left"
        >
          <p className="eyebrow text-accent">In progress</p>
          <p className="ol-card-title mt-1 wrap-break-word text-ink">{activeWorkout.name}</p>
          <p className="mt-2 text-sm font-semibold text-accent">Resume workout -&gt;</p>
        </button>
      ) : (
        <div className="flex flex-col gap-2.5">
          {activeProgram && (
            <section className="rounded-card border border-accent/30 bg-focus p-4">
              <p className="eyebrow text-accent">Active program</p>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="ol-card-title min-w-0 wrap-break-word text-ink">
                    {activeProgram.program.name}
                  </h2>
                  {activeProgramDay && (
                    <p className="mt-1 min-w-0 wrap-break-word text-sm font-semibold text-ink">
                      Next: {activeProgramDay.template.isRestDay === true
                        ? `${activeProgramDay.template.name} · rest day`
                        : activeProgramDay.template.name}
                    </p>
                  )}
                  {activeProgramDayNeedsExercises && (
                    <p className="mt-1 text-xs text-muted-deep">
                      Add at least one exercise in My plan before starting this day.
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted">
                    {formatProgramProgress(activeProgram.program, activeProgram.dayCount)}
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  radius="lg"
                  type="button"
                  aria-label={activeProgramActionName(
                    activeProgram.program.name,
                    activeProgramDay?.template.name,
                    activeProgramDay?.template.isRestDay === true,
                    activeProgramDay?.template.isRestDay === true
                      ? skippingProgram === activeProgram.program.id
                      : startingProgram === activeProgram.program.id,
                  )}
                  onClick={() => {
                    if (activeProgramDay?.template.isRestDay === true) {
                      void skipCurrentProgramRestDay(activeProgram.program.id)
                    } else {
                      void startNextProgramWorkout(activeProgram.program.id)
                    }
                  }}
                  disabled={
                    skippingProgram != null ||
                    workoutStartPending ||
                    activeProgram.dayCount === 0 ||
                    activeProgramDay == null ||
                    activeProgramDayNeedsExercises
                  }
                  className="min-h-11 gap-2 uppercase tracking-label"
                >
                  {activeProgramDay?.template.isRestDay === true
                    ? skippingProgram === activeProgram.program.id ? 'Skipping...' : 'Skip rest day'
                    : <>
                        <PlayIcon className="h-4 w-4" />
                        {startingProgram === activeProgram.program.id ? 'Starting...' : 'Start next'}
                      </>}
                </Button>
              </div>
            </section>
          )}
          <Button
            variant="primary"
            size="md"
            radius="card"
            type="button"
            onClick={generate}
            disabled={workoutStartPending}
            className="w-full uppercase tracking-label"
          >
            {generating ? 'Generating...' : 'Generate workout'}
          </Button>
          <Button
            variant={musclePickerOpen ? 'selected' : 'outline'}
            size="md"
            radius="card"
            type="button"
            onClick={() => setMusclePickerOpen((open) => !open)}
            disabled={workoutStartPending}
            aria-expanded={musclePickerOpen}
            className="w-full uppercase tracking-label"
          >
            {musclePickerOpen ? 'Hide muscle picker' : 'Pick muscles'}
          </Button>
          {musclePickerOpen && (
            <section className="rounded-card border border-ink/[0.07] bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-accent">Custom workout</p>
                  <p className="mt-1 text-sm text-muted">
                    Choose one or more muscles. Recovery, equipment, feedback, and progression rules still apply.
                  </p>
                </div>
                {selectedMuscleIds.length > 0 && (
                  <Button
                    variant="tertiary" size="none" className="shrink-0 text-xs font-semibold uppercase tracking-label"
                    type="button"
                    onClick={() => setSelectedMuscleIds([])}
                  >
                    Clear
                  </Button>
                )}
              </div>
              <MusclePickerChips selectedMuscleIds={selectedMuscleIds} onToggle={toggleMuscle} />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-muted-deep">
                  Workout duration (minutes)
                  <input
                    type="number"
                    inputMode="decimal"
                    enterKeyHint="done"
                    onKeyDown={dismissNumericKeyboardOnEnter}
                    min={10}
                    max={180}
                    step={5}
                    value={sessionDurationDraft}
                    onChange={(event) => {
                      setSessionDurationDraft(event.target.value)
                      setSessionOverrideError(null)
                    }}
                    placeholder={`Plan: ${plan.sessionDurationMin}`}
                    aria-label="Custom workout duration (minutes)"
                    className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm font-normal text-ink"
                  />
                </label>
                <label className="text-xs font-semibold text-muted-deep">
                  Equipment for this workout
                  <select
                    value={sessionEquipmentMode}
                    onChange={(event) => chooseSessionEquipmentMode(event.target.value as SessionEquipmentMode)}
                    aria-label="Custom workout equipment mode"
                    className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm font-normal text-ink"
                  >
                    <option value="plan">Use plan / gym profile</option>
                    <option value="bodyweight">Bodyweight only</option>
                    <option value="custom">Choose equipment</option>
                  </select>
                </label>
              </div>
              {sessionEquipmentMode === 'custom' && (
                <div className="mt-3 rounded-lg border border-ink/8 bg-base-deep p-3">
                  <p className="text-xs text-muted-deep">Choose one or more equipment types for this workout only.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Custom workout equipment choices">
                    {sessionEquipmentOptions.map((equipment) => {
                      const selected = sessionEquipment.includes(equipment)
                      return (
                        <Button
                          variant={selected ? 'selected' : 'secondary'}
                          size="xs"
                          radius="lg"
                          key={equipment}
                          type="button"
                          aria-pressed={selected}
                          aria-label={`${selected ? 'Remove' : 'Select'} ${equipment} for this workout`}
                          onClick={() => toggleSessionEquipment(equipment)}
                        >
                          {equipment}
                        </Button>
                      )
                    })}
                  </div>
                </div>
              )}
              <p className="mt-3 text-xs text-muted-deep">
                These controls apply only to the generated workout; your saved plan and gym profile stay unchanged.
              </p>
              {sessionOverrideError && <p className="mt-2 text-xs text-danger" role="alert">{sessionOverrideError}</p>}
              <Button
                variant="primary"
                size="md"
                radius="lg"
                type="button"
                onClick={() => void generateForMuscles()}
                disabled={workoutStartPending || selectedMuscleIds.length === 0 || (sessionEquipmentMode === 'custom' && sessionEquipment.length === 0)}
                className="mt-3 w-full uppercase tracking-label"
              >
                {generating
                  ? 'Generating...'
                  : selectedMuscleIds.length === 0
                    ? 'Select a muscle'
                    : sessionEquipmentMode === 'custom' && sessionEquipment.length === 0
                      ? 'Choose equipment'
                    : `Generate ${selectedMuscleIds.length} muscle${selectedMuscleIds.length === 1 ? '' : 's'}`}
              </Button>
            </section>
          )}
          <div className="flex gap-2.5">
            <Button
              variant="secondary"
              size="md"
              radius="card"
              type="button"
              onClick={start}
              disabled={workoutStartPending}
              className="flex-1 uppercase tracking-label"
            >
              {startingBlank ? 'Starting...' : 'Start blank'}
            </Button>
            <NavLink
              to="/plan"
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-card border border-ink/[0.07] bg-surface py-3 text-center text-xs font-semibold uppercase tracking-label text-muted"
            >
              My plan
            </NavLink>
          </div>
        </div>
      )}

      {/* Below the primary actions: profiles load after first paint and must not shift those buttons. */}
      {gymProfiles !== undefined && (
        <section className="rounded-card border border-ink/8 bg-surface px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow text-muted">Gym profile</p>
              <h2 className="mt-0.5 min-w-0 wrap-break-word text-sm font-semibold text-ink">
                {activeGymProfile?.profile.name ?? 'Using My plan equipment'}
              </h2>
              {activeGymProfile && (
                <p className="mt-0.5 text-xs text-muted">
                  {activeGymProfile.equipment.length} equipment · {activeGymProfile.profile.machineStationProfiles?.length ?? 0} machine stations · {formatWeight(activeGymProfile.profile.loadingIncrementKg, settings.units, settings.units === 'kg' ? 2 : 1)} step
                </p>
              )}
            </div>
            <NavLink
              to="/plan"
              className="ol-text-action shrink-0"
            >
              {gymProfileList.length === 0 ? 'Set up profile' : 'Edit plan'}
            </NavLink>
          </div>
          {gymProfileList.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {gymProfileList.map(({ profile }) => {
                const active = plan.activeGymProfileId === profile.id
                return (
                  <Button
                    variant={active ? 'selected' : 'outline'}
                    size="xs"
                    radius="lg"
                    key={profile.id}
                    type="button"
                    aria-label={active ? `${profile.name} active` : `Use ${profile.name}`}
                    aria-pressed={active}
                    onClick={() => void switchGymProfile(profile.id)}
                    disabled={active || switchingProfile != null}
                    className={active ? 'disabled:opacity-100' : undefined}
                  >
                    {switchingProfile === profile.id ? 'Switching...' : active ? 'Active' : profile.name}
                  </Button>
                )
              })}
            </div>
          )}
        </section>
      )}

      <details
        className="group rounded-card border border-ink/8 bg-surface"
        onToggle={(event) => setInsightsOpen(event.currentTarget.open)}
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-ink">Training insights</span>
            <span className="block text-xs text-muted">Recovery, weekly targets and progress</span>
          </span>
          <ChevronDownIcon className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        {insightsOpen && (
          <div className="border-t border-ink/8 p-4">
            {activeProgram && (
              <section className="mb-4 rounded-lg border border-ink/8 bg-base-deep p-3" aria-labelledby="dashboard-analytics-heading">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h2 id="dashboard-analytics-heading" className="text-sm font-semibold text-ink">Analytics scope</h2>
                    <p className="mt-1 text-xs text-muted">Choose which logged workouts feed these insights.</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2" role="group" aria-label="Dashboard analytics scope">
                    <Button
                      variant={analyticsScope === 'all_workouts' ? 'selected' : 'outline'}
                      size="xs"
                      radius="lg"
                      type="button"
                      aria-pressed={analyticsScope === 'all_workouts'}
                      onClick={() => setAnalyticsScope('all_workouts')}
                    >
                      All logged workouts
                    </Button>
                    <Button
                      variant={analyticsScope === 'active_program' ? 'selected' : 'outline'}
                      size="xs"
                      radius="lg"
                      type="button"
                      aria-pressed={analyticsScope === 'active_program'}
                      onClick={() => setAnalyticsScope('active_program')}
                    >
                      Active program
                    </Button>
                  </div>
                </div>
                <p className="mt-2 text-xs text-muted-deep">
                  Showing {analyticsScope === 'active_program' ? `${activeProgram.program.name} history` : 'history from every logged workout'}.
                </p>
              </section>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <NextWorkoutWidget
                onStartWorkout={(programId) => { void startNextProgramWorkout(programId) }}
                onSkipRestDay={(programId) => { void skipCurrentProgramRestDay(programId) }}
                disabled={activeWorkout != null || skippingProgram != null || workoutStartPending}
              />
              <RecoveryStatusWidget />
              <WeeklyTargetWidget programId={analyticsProgramId} scope={analyticsScope} />
              <StrengthTrendWidget programId={analyticsProgramId} scope={analyticsScope} />
              <RecentPRsWidget programId={analyticsProgramId} scope={analyticsScope} />
              <VolumeMixWidget programId={analyticsProgramId} scope={analyticsScope} />
              <TopExercisesWidget programId={analyticsProgramId} scope={analyticsScope} />
              <ProgramAdherenceWidget />
              <ProgramCycleComparisonWidget />
              <MaxEffortPromptWidget />
              <BodyCompositionWidget />
            </div>
          </div>
        )}
      </details>

      {pausedWorkouts.length > 0 && (
        <section className="rounded-card border border-ink/8 bg-surface p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="eyebrow text-muted">Paused workouts</p>
            <p className="text-xs text-muted-deep">Saved locally</p>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {pausedWorkouts.map((workout) => (
              <li
                key={workout.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-ink/[0.07] bg-base-deep px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="min-w-0 wrap-break-word text-sm font-medium text-ink">{workout.name}</p>
                  <p className="text-xs text-muted-deep">
                    Paused {workout.startedAt ? new Date(workout.startedAt).toLocaleDateString() : 'workout'}
                  </p>
                </div>
                <Button
                  size="sm" className="shrink-0"
                  type="button"
                  onClick={() => void resumePausedWorkout(workout.id)}
                  disabled={activeWorkout != null || resumingWorkout != null}
                >
                  {resumingWorkout === workout.id ? 'Resuming...' : 'Resume'}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Saved workouts</p>
          <Button
            variant="outline"
            size="xs"
            radius="lg"
            type="button"
            onClick={() => templateFileRef.current?.click()}
            disabled={importingTemplate}
          >
            {importingTemplate ? 'Importing...' : 'Import'}
          </Button>
        </div>
        <input
          ref={templateFileRef}
          type="file"
          accept=".json,application/json"
          onChange={onTemplateFile}
          className="hidden"
        />
        {templateMessage && <p className="text-xs text-muted">{templateMessage}</p>}
        {templates !== undefined && templateList.length > 0 && (
          <input
            type="search"
            aria-label="Search saved workouts"
            value={templateQuery}
            onChange={(event) => setTemplateQuery(event.target.value)}
            placeholder="Workout or exercise"
            className="min-h-11 w-full rounded-sm border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink placeholder:text-muted-deep"
          />
        )}
        {normalizedTemplateQuery && filteredTemplateList.length > 0 && (
          <p className="sr-only" role="status" aria-atomic="true">
            Found {filteredTemplateList.length}{' '}
            {filteredTemplateList.length === 1 ? 'saved workout' : 'saved workouts'} matching {templateQuery.trim()}.
          </p>
        )}
        {templates === undefined ? (
          <LoadingState
            label="Loading saved workouts"
            variant="skeleton"
            className="border-0 bg-transparent p-0"
          />
        ) : templateList.length === 0 ? (
          <EmptyState
            title="No saved workouts yet"
            description="Import a template to add your first reusable workout."
            action={(
              <Button
                size="sm"
                type="button"
                onClick={() => templateFileRef.current?.click()}
              >
                Import a template
              </Button>
            )}
          />
        ) : filteredTemplateList.length === 0 ? (
          <div className="rounded-lg border border-ink/8 bg-surface p-3">
            <p className="text-sm text-muted" role="status">
              No saved workouts match “{templateQuery.trim()}”.
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-2 min-h-11"
              onClick={() => setTemplateQuery('')}
            >
              Clear search
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {filteredTemplateList.map(({ template, exerciseCount, templateExercises }) => (
              <li key={template.id} className="ol-card p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {/* Deliberate raw exception: the saved workout starter is a full card row with nested copy. */}
                  <button
                    type="button"
                    onClick={() => startFromTemplateWithOptions(template.id, templateOptions[template.id] || {})}
                    disabled={busyTemplate != null || exerciseCount === 0}
                    title={exerciseCount === 0 ? 'Add an exercise before starting this saved workout.' : undefined}
                    className="min-w-0 flex-1 text-left disabled:opacity-60"
                  >
                    <p className="min-w-0 wrap-break-word text-sm font-medium text-ink">{template.name}</p>
                    <p className="text-xs text-muted-deep">
                      {busyTemplate === template.id
                        ? 'Starting...'
                        : exerciseCount === 0
                          ? 'No exercises — add one before starting'
                          : `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'} · tap to start`}
                    </p>
                  </button>
                  <div className="flex shrink-0 flex-wrap gap-3">
                    <Button
                      variant="tertiary" size="none" className="text-xs font-medium"
                      onClick={() => setExpandedTemplate(expandedTemplate === template.id ? null : template.id)}
                    >
                      {expandedTemplate === template.id ? 'Done' : 'Edit'}
                    </Button>
                    <Button
                      variant="tertiary" size="none" className="text-xs font-medium"
                      onClick={() => exportTpl(template.id, template.name)}
                      disabled={exportingTemplate === template.id}
                    >
                      {exportingTemplate === template.id ? 'Exporting...' : 'Export'}
                    </Button>
                    <Button
                      variant="tertiary" size="none" className="text-xs font-medium"
                      onClick={() => duplicateTpl(template.id)}
                      disabled={duplicatingTemplate === template.id}
                    >
                      {duplicatingTemplate === template.id ? 'Duplicating...' : 'Duplicate'}
                    </Button>
                    <Button
                      variant="tertiary" size="none" className="text-xs font-medium"
                      onClick={() => renameTpl(template.id, template.name)}
                    >
                      Rename
                    </Button>
                    <Button
                      variant="tertiary"
                      size="none"
                      radius="md"
                      type="button"
                      onClick={() => removeTpl(template.id, template.name)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                {templateIsRegenerating(template.id) && exerciseCount > 0 ? (
                  <p className="mt-3 border-t border-ink/[0.07] pt-3 text-xs text-muted-deep">
                    Exercise choices and prescriptions will be generated from your current plan, recovery, and equipment when you start.
                  </p>
                ) : templateExercises && templateExercises.length > 0 && (
                  <div
                    role="group"
                    aria-label={`Exercise prescriptions for ${template.name}`}
                    className="mt-3 space-y-1 border-t border-ink/[0.07] pt-3 text-xs leading-5 text-muted-deep"
                  >
                    {templateExercises.map((slot) => (
                      <p key={slot.id} className="break-words">
                        <span className="font-medium text-ink">{getExercise(slot.exerciseId)?.name ?? slot.exerciseId}</span>
                        {' · '}
                        {summarizeTemplateExercise(
                          slot,
                          settings.units,
                          templateWeightAdaptation(template.id) !== 'original_template',
                        )}
                      </p>
                    ))}
                  </div>
                )}
                {!templateIsRegenerating(template.id) && templateWeightAdaptation(template.id) !== 'original_template' && (
                  <p className="mt-2 text-xs text-muted-deep">
                    Any listed loads are saved-template targets; starting loads will use {templateWeightAdaptation(template.id) === 'latest_logged' ? 'the latest logged values where available' : 'current recommendations where available'}.
                  </p>
                )}
                {expandedTemplate === template.id && (
                  <div>
                    <div className="mt-3 border-t border-ink/[0.07] pt-3">
                      <div className="flex flex-col gap-2">
                        <Toggle
                          label="Generate fresh workout from current recovery"
                          on={templateOptions[template.id]?.regenerate || false}
                          onChange={(checked) => {
                            setTemplateOptions(prev => ({
                              ...prev,
                              [template.id]: {
                                ...prev[template.id],
                                regenerate: checked
                              }
                            }))
                          }}
                        />
                        {templateOptions[template.id]?.regenerate && (
                          <p className="text-xs text-muted-deep">
                            Uses your current plan, recovery, and equipment. The saved template stays unchanged.
                          </p>
                        )}
                        <div className="flex items-center justify-between py-1">
                          <span className="text-sm text-ink">Weight adaptation</span>
                          <select
                            aria-label={`Weight adaptation for ${template.name}`}
                            className="rounded-sm border border-ink/20 bg-base px-2 py-1 text-sm"
                            disabled={templateOptions[template.id]?.regenerate || false}
                            value={templateOptions[template.id]?.weightAdaptation || 'original_template'}
                            onChange={(e) => {
                              setTemplateOptions(prev => ({
                                ...prev,
                                [template.id]: {
                                  ...prev[template.id],
                                  weightAdaptation: e.target.value as 'original_template' | 'latest_logged' | 'current_recommendation'
                                }
                              }))
                            }}
                          >
                            <option value="original_template">Keep template weights</option>
                            <option value="latest_logged">Use latest logged weight</option>
                            <option value="current_recommendation">Use current recommendation</option>
                          </select>
                        </div>
                      </div>
                    </div>
                    <TemplateExerciseEditor templateId={template.id} plan={plan} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div>
        <p className="eyebrow mb-2">Recent workouts</p>
        {recent === undefined ? (
          <LoadingState
            label="Loading recent workouts"
            variant="skeleton"
            className="border-0 bg-transparent p-0"
          />
        ) : recentSorted.length === 0 ? (
          <EmptyState
            title="No completed workouts yet"
            description="Generate a workout to create your first completed session."
            action={(
              <Button
                size="sm"
                type="button"
                onClick={() => void generate()}
                disabled={generating}
              >
                {generating ? 'Generating...' : 'Generate a workout'}
              </Button>
            )}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {recentSorted.map((w) => (
              <li key={w.id}>
                {/* Deliberate raw exception: recent workout history is presented as a full card row. */}
                <button
                  type="button"
                  onClick={() => navigate(`/log/${w.id}`)}
                  className="ol-card w-full p-3 text-left"
                >
                  <p className="text-sm font-medium text-ink">{w.name}</p>
                  <p className="text-xs text-muted-deep">
                    {w.completedAt ? new Date(w.completedAt).toLocaleDateString() : ''}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* The built-in catalog comes after the lifter's own saved and recent workouts. */}
      <OnDemandWorkoutSection
        workouts={onDemandWorkouts}
        onStartWorkout={(slug) => {
          void startOnDemand(slug)
        }}
        disabled={activeWorkout != null || skippingProgram != null || workoutStartPending}
        startingSlug={startingOnDemand}
        errorMessage={onDemandError}
      />

      {recentSorted.length > 0 && (
        <section className="rounded-card border border-accent/30 bg-focus p-4">
          <p className="eyebrow text-accent">Local data</p>
          <p className="mt-2 text-sm text-muted">
            {isNativeApp()
              ? 'Your log is saved in the app on this iPhone. Export a full backup before deleting the app or moving to a new phone.'
              : 'Your log is saved on this device. Export a full backup before clearing browser data, changing devices, or switching domains.'}
          </p>
          <LinkButton to="/settings" size="sm" className="mt-3 uppercase tracking-label">
            Open Settings
          </LinkButton>
        </section>
      )}
    </div>
  )
}

function TemplateExerciseEditor({ templateId, plan }: { templateId: string; plan: PlanConfig }) {
  const [editingSlot, setEditingSlot] = useState<string | null>(null)
  const [replacementSlot, setReplacementSlot] = useState<string | null>(null)
  const [replacementBusy, setReplacementBusy] = useState<string | null>(null)
  const exercises = useLiveQuery(() => getTemplateExercises(templateId), [templateId])
  const feedbackRows = useLiveQuery(() => db.exerciseFeedback.toArray(), [])
  const recentExerciseTimestampsById = useRecentExerciseTimestamps()
  // oxlint-disable-next-line react/purity -- replacement ranking deliberately evaluates history against a fresh render-time now
  const replacementAsOf = Date.now()
  const feedbackById = new Map((feedbackRows ?? []).map((feedback) => [feedback.exerciseId, feedback]))

  async function moveSlot(id: string, direction: -1 | 1) {
    if (editingSlot || replacementBusy) return
    setEditingSlot(id)
    try {
      await surface(moveTemplateExercise(id, direction), 'Could not move exercise', () => moveTemplateExercise(id, direction))
    } finally {
      setEditingSlot(null)
    }
  }

  async function removeSlot(id: string, exerciseLabel: string) {
    if (editingSlot || replacementBusy || !window.confirm(`Remove "${exerciseLabel}" from the saved workout?`)) return
    setEditingSlot(id)
    try {
      await surface(removeTemplateExercise(id), 'Could not remove exercise', () => removeTemplateExercise(id))
    } finally {
      setEditingSlot(null)
    }
  }

  async function replaceSlot(id: string, replacementExerciseId: string) {
    if (editingSlot || replacementBusy) return
    setReplacementBusy(id)
    try {
      await replaceTemplateExercise(id, replacementExerciseId)
      setReplacementSlot(null)
    } catch (err) {
      reportError(err, 'Could not replace saved exercise', {
        label: 'Retry',
        onClick: () => void replaceSlot(id, replacementExerciseId),
      })
    } finally {
      setReplacementBusy(null)
    }
  }

  if (exercises === undefined) {
    return <LoadingState label="Loading saved workout exercises" variant="skeleton" className="mt-3 border-0 bg-transparent p-0" />
  }
  if (exercises.length === 0) {
    return (
      <EmptyState
        className="mt-3"
        title="No exercises in this saved workout"
        description="Add an exercise above to build this reusable workout."
      />
    )
  }
  return (
    <ul className="mt-3 flex flex-col gap-2 border-t border-ink/[0.07] pt-3">
      {exercises.map((slot, index) => {
        const exercise = getExercise(slot.exerciseId)
        const exerciseName = exercise?.name ?? slot.exerciseId
        const exerciseLabel = `Exercise ${index + 1}: ${exerciseName}`
        const replacementCandidates = exercise
          ? listReplacementCandidates(exercise, {
              plan,
              exerciseFeedbackById: feedbackById,
              recentExerciseTimestampsById,
              now: replacementAsOf,
            })
          : []
        const disabled = editingSlot != null || replacementBusy != null
        return (
          <li key={slot.id} className="flex flex-col gap-2 rounded-lg bg-surface-2 px-3 py-2 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="min-w-0 wrap-break-word text-sm font-medium text-ink">{exerciseName}</p>
            <p className="text-xs text-muted-deep">Edit the future prescription below. Weights are entered in kilograms; add a duration to use timed rounds.</p>
              <TemplatePrescriptionForm
                key={`${slot.id}:${slot.exerciseId}`}
                slot={slot}
                exerciseName={exerciseName}
                exerciseContext={exerciseLabel}
                disabled={disabled}
                supportsWarmup={exercise?.category == null || exercise.category === 'strength'}
                onSave={(patch) => updateTemplateExercisePrescription(slot.id, patch)}
              />
              {replacementSlot === slot.id && (
                <div
                  className="mt-2 border-t border-ink/[0.07] pt-2"
                  aria-label={`Replace ${exerciseLabel}`}
                >
                  <p className="text-xs font-semibold text-ink">Choose a similar exercise</p>
                  {replacementCandidates.length === 0 ? (
                    <EmptyState
                      className="mt-2"
                      title="No eligible alternatives"
                      description="Try another exercise or adjust the plan to broaden replacements."
                    />
                  ) : (
                    <div className="mt-1.5 grid gap-1.5">
                      {/* Deliberate raw exception: replacement candidates are multi-line cards with custom layout. */}
                      {replacementCandidates.map((candidate) => (
                        <button
                          key={candidate.exercise.id}
                          type="button"
                          onClick={() => void replaceSlot(slot.id, candidate.exercise.id)}
                          disabled={replacementBusy != null}
                          className="rounded-lg border border-ink/8 bg-surface-2 px-2.5 py-2 text-left hover:border-accent/50 disabled:opacity-50"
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
            </div>
            {/* Deliberate raw exceptions: these icon-only controls use 44px touch targets. */}
            <div className="flex shrink-0 gap-1.5">
              <Button
                variant="subtle"
                size="xs"
                radius="md"
                type="button"
                onClick={() => setReplacementSlot((current) => current === slot.id ? null : slot.id)}
                disabled={disabled}
                aria-label={replacementSlot === slot.id
                  ? `Close replacement options for ${exerciseLabel}`
                  : `Replace ${exerciseLabel}`}
              >
                {replacementSlot === slot.id ? 'Close' : 'Replace'}
              </Button>
              <button
                type="button"
                onClick={() => {
                  void moveSlot(slot.id, -1)
                }}
                disabled={disabled || index === 0}
                aria-label={`Move ${exerciseLabel} up`}
                title={`Move ${exerciseLabel} up`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-sm bg-base-deep text-muted hover:text-ink disabled:opacity-30"
              >
                <ChevronUpIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void moveSlot(slot.id, 1)
                }}
                disabled={disabled || index === exercises.length - 1}
                aria-label={`Move ${exerciseLabel} down`}
                title={`Move ${exerciseLabel} down`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-sm bg-base-deep text-muted hover:text-ink disabled:opacity-30"
              >
                <ChevronDownIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void removeSlot(slot.id, exerciseLabel)
                }}
                disabled={disabled || exercises.length <= 1}
                aria-label={`Remove ${exerciseLabel} from saved workout`}
                title={`Remove ${exerciseLabel} from saved workout`}
                className="inline-flex h-11 w-11 items-center justify-center rounded-sm bg-base-deep text-muted hover:text-danger disabled:opacity-30"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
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


function safeFileNamePart(name: string): string {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return safe || 'template'
}

/**
 * Muscle chips for Pick Muscles, each with its current recovery. A muscle under the generator's
 * recovery threshold shows its percentage in amber (and "recovering" in its accessible name) so the
 * lifter sees why it would be skipped before picking it; it stays selectable alongside other muscles. Mounted only while the picker is open,
 * so Train home does not load recovery otherwise.
 */
function MusclePickerChips({
  selectedMuscleIds,
  onToggle,
}: {
  selectedMuscleIds: number[]
  onToggle: (id: number) => void
}) {
  const recovery = useRecovery()
  const threshold = GENERATOR_CONFIG.recoveryDropThreshold
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {MUSCLE_GROUPS.map((muscle) => {
        const selected = selectedMuscleIds.includes(muscle.id)
        const pct = recovery?.find((r) => r.muscleGroupId === muscle.id)?.recoveredPct
        const status = pct == null ? null : recoveryStatus(pct, threshold)
        const rounded = status?.shownPct ?? null
        const recovering = status?.recovering === true
        return (
          <Button
            variant={selected ? 'selected' : 'outline'}
            size="sm"
            radius="lg"
            align="left"
            key={muscle.id}
            type="button"
            aria-pressed={selected}
            aria-label={rounded == null ? muscle.name : `${muscle.name}, ${rounded}% recovered${recovering ? ', recovering' : ''}`}
            onClick={() => onToggle(muscle.id)}
            className="w-full justify-between gap-2"
          >
            <span className="min-w-0 flex-1 wrap-break-word">{muscle.name}</span>
            {rounded != null && (
              <span aria-hidden="true" className={`shrink-0 text-xs font-normal ${recovering ? 'text-warning' : 'text-muted-deep'}`}>
                {rounded}%
              </span>
            )}
          </Button>
        )
      })}
    </div>
  )
}
