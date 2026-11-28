import { useEffect, useMemo, useRef, useState } from 'react'
import { plural } from '../../lib/plural'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import {
  completeWorkout,
  deleteWorkout,
  groupWorkoutExercises,
  renameWorkout,
  saveWorkoutAsTemplate,
  pauseWorkout,
  setSegmentsBySet,
  ungroupWorkoutExercises,
} from '../../db/operations'
import { Button, EmptyState } from '../../ui'
import { reportError, surface } from '../../ui/errors'
import LoadingState from '../../ui/LoadingState'
import { useRecentExerciseTimestamps, useSettings } from '../../ui/hooks'
import { totalVolumeKg } from '../../lib/volume'
import { formatWeight } from '../../lib/units'
import { parseNonNegative } from '../../lib/num'
import { getExercise } from '../../db/content'
import { activityModeForWorkoutExercise } from '../../lib/activity'
import { keepScreenAwakeWhileWorkoutIsOpen } from '../../lib/screenWakeLock'
import { buildWorkoutSections, deriveGuidedIndex } from '../../lib/workoutSections'
import { filterRowsAt, filterSetsAt } from '../../lib/historyTime'
import type { SetSegment, WorkoutExercise } from '../../types'
import ExerciseLogCard from './ExerciseLogCard'
import GuidedExerciseLogCard from './GuidedExerciseLogCard'
import ActivityLogCard from './ActivityLogCard'
import RestTimer from './RestTimer'
import { restActivityDetail } from '../../lib/restActivityDetail'
import { endRestForWorkout } from '../../lib/restSession'
import { healthWorkoutSample, saveWorkoutToAppleHealth } from '../../lib/appleHealth'
import { hapticSetLogged } from '../../lib/haptics'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'

const EMPTY_EXERCISES: WorkoutExercise[] = []
const UNRESOLVED_WORKOUT = Symbol('unresolved active workout')
const MAX_TIMEOUT_MS = 2_147_483_647

export default function ActiveWorkout() {
  const { workoutId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const recentExerciseTimestampsById = useRecentExerciseTimestamps()
  const [restToken, setRestToken] = useState(0)
  const [restSeconds, setRestSeconds] = useState<number | null>(null)
  const [sessionRestDraft, setSessionRestDraft] = useState('')
  const [sessionRestOverride, setSessionRestOverride] = useState<number | null>(null)
  const [sessionRestError, setSessionRestError] = useState<string | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateStatus, setTemplateStatus] = useState<string | null>(null)
  const [finishOpen, setFinishOpen] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [pausing, setPausing] = useState(false)
  const [guidedMode, setGuidedMode] = useState(false)
  const [guidedIndex, setGuidedIndex] = useState(0)
  const [supersetEditorOpen, setSupersetEditorOpen] = useState(false)
  const [selectedForSuperset, setSelectedForSuperset] = useState<string[]>([])
  const [supersetBusy, setSupersetBusy] = useState(false)
  const [supersetMessage, setSupersetMessage] = useState<string | null>(null)
  const savingTemplateRef = useRef(false)
  const finishingRef = useRef(false)
  const discardingRef = useRef(false)
  const pausingRef = useRef(false)
  const supersetBusyRef = useRef(false)
  const dialogReturnFocusRef = useRef<HTMLButtonElement | null>(null)
  const finishCancelRef = useRef<HTMLButtonElement>(null)
  const discardCancelRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const dialogWasOpenRef = useRef(false)
  const guidedCardRef = useRef<HTMLDivElement>(null)
  const lastGuidedExerciseIdRef = useRef<string | null>(null)

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- the route reuses this component across workout ids; drafts reset per workout
    setSessionRestDraft('')
    setSessionRestOverride(null)
    setSessionRestError(null)
  }, [workoutId])

  const workoutQuery = useLiveQuery(
    () => (workoutId ? db.workouts.get(workoutId) : undefined),
    [workoutId],
    UNRESOLVED_WORKOUT,
  )
  const workout = workoutQuery === UNRESOLVED_WORKOUT ? undefined : workoutQuery
  const [setBoundaryRevision, setSetBoundaryRevision] = useState(0)
  const nextSetBoundaryRef = useRef<number | null>(null)
  const nextSegmentBoundaryRef = useRef<number | null>(null)
  useEffect(() => {
    if (workout?.status !== 'in_progress') return
    return keepScreenAwakeWhileWorkoutIsOpen()
  }, [workout?.status])
  const exercises = useLiveQuery(
    () => (workoutId ? db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex') : []),
    [workoutId],
  )
  const allSets = useLiveQuery(async () => {
    if (exercises == null) return undefined
    const ids = exercises.map((e) => e.id)
    const now = Date.now()
    const queriedSets = await db.exerciseSets.where('workoutExerciseId').anyOf(ids).toArray()
    const nextBoundary = queriedSets.reduce<number>(
      (nearest, set) => Number.isFinite(set.loggedAt) && set.loggedAt > now
        ? Math.min(nearest, set.loggedAt)
        : nearest,
      Number.POSITIVE_INFINITY,
    )
    nextSetBoundaryRef.current = Number.isFinite(nextBoundary) ? nextBoundary : null
    return filterSetsAt(queriedSets, now)
  }, [exercises, setBoundaryRevision])
  const segmentsBySet = useLiveQuery(async () => {
    if (allSets == null) return undefined
    const queriedSegments = await setSegmentsBySet(allSets.map((set) => set.id))
    const now = Date.now()
    const visibleSegments = new Map<string, SetSegment[]>()
    let nextBoundary = Number.POSITIVE_INFINITY
    for (const [setId, segments] of queriedSegments) {
      for (const segment of segments) {
        if (Number.isFinite(segment.loggedAt) && segment.loggedAt > now) {
          nextBoundary = Math.min(nextBoundary, segment.loggedAt)
        }
      }
      visibleSegments.set(setId, filterRowsAt(segments, now))
    }
    nextSegmentBoundaryRef.current = Number.isFinite(nextBoundary) ? nextBoundary : null
    return visibleSegments
  }, [allSets, setBoundaryRevision])

  useEffect(() => {
    function refreshSetBoundary() {
      if (document.visibilityState === 'hidden') return
      setSetBoundaryRevision((revision) => revision + 1)
    }

    window.addEventListener('focus', refreshSetBoundary)
    window.addEventListener('pageshow', refreshSetBoundary)
    document.addEventListener('visibilitychange', refreshSetBoundary)
    return () => {
      window.removeEventListener('focus', refreshSetBoundary)
      window.removeEventListener('pageshow', refreshSetBoundary)
      document.removeEventListener('visibilitychange', refreshSetBoundary)
    }
  }, [])

  useEffect(() => {
    const nextBoundary = [nextSetBoundaryRef.current, nextSegmentBoundaryRef.current]
      .filter((timestamp): timestamp is number => timestamp != null)
      .reduce((nearest, timestamp) => Math.min(nearest, timestamp), Number.POSITIVE_INFINITY)
    if (!Number.isFinite(nextBoundary)) return
    const delay = Math.max(0, Math.min(MAX_TIMEOUT_MS, nextBoundary - Date.now() + 25))
    const timeoutId = window.setTimeout(() => {
      setSetBoundaryRevision((revision) => revision + 1)
    }, delay)
    return () => window.clearTimeout(timeoutId)
  }, [allSets, segmentsBySet])

  const exerciseList = exercises ?? EMPTY_EXERCISES
  const workoutSections = useMemo(() => buildWorkoutSections(exerciseList), [exerciseList])
  const executionExerciseList = useMemo(
    () => workoutSections.flatMap((section) => section.exercises),
    [workoutSections],
  )
  const guidedExerciseId = guidedMode ? executionExerciseList[guidedIndex]?.id ?? null : null
  const supersetGroups = useMemo(
    () =>
      [...new Set(exerciseList.flatMap((exercise) =>
        exercise.supersetGroup == null ? [] : [exercise.supersetGroup],
      ))].sort((a, b) => a - b),
    [exerciseList],
  )

  useEffect(() => {
    const count = executionExerciseList.length
    // oxlint-disable-next-line react/set-state-in-effect -- clamps the guided position when the exercise list from the database shrinks
    setGuidedIndex((current) => count === 0 ? 0 : Math.min(current, count - 1))
  }, [executionExerciseList])

  useEffect(() => {
    if (!guidedMode) {
      return
    }
    if (allSets == null) return
    // oxlint-disable-next-line react/set-state-in-effect -- follows logged sets from the live database query
    setGuidedIndex(deriveGuidedIndex(executionExerciseList, allSets))
  }, [allSets, executionExerciseList, guidedMode])

  useEffect(() => {
    if (!guidedMode || guidedExerciseId == null) {
      lastGuidedExerciseIdRef.current = null
      return
    }
    const previousExerciseId = lastGuidedExerciseIdRef.current
    lastGuidedExerciseIdRef.current = guidedExerciseId
    if (previousExerciseId == null || previousExerciseId === guidedExerciseId) return

    const card = guidedCardRef.current
    if (!card?.scrollIntoView) return
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    card.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    })
  }, [guidedExerciseId, guidedMode])

  useEffect(() => {
    const dialogOpen = finishOpen || discardOpen
    if (dialogOpen && !dialogWasOpenRef.current) {
      const cancel = finishOpen ? finishCancelRef.current : discardCancelRef.current
      cancel?.focus()
    } else if (!dialogOpen && dialogWasOpenRef.current) {
      const trigger = dialogReturnFocusRef.current
      if (trigger?.isConnected && !trigger.disabled) trigger.focus()
      dialogReturnFocusRef.current = null
    }
    dialogWasOpenRef.current = dialogOpen
  }, [discardOpen, finishOpen])

  useEffect(() => {
    if ((finishOpen && finishing) || (discardOpen && discarding)) {
      dialogRef.current?.focus()
    }
  }, [discardOpen, discarding, finishOpen, finishing])

  useEffect(() => {
    if ((!finishOpen && !discardOpen) || finishing || discarding) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (finishOpen) {
        setFinishOpen(false)
      } else {
        setDiscardOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [discardOpen, discarding, finishOpen, finishing])

  if (workoutQuery === UNRESOLVED_WORKOUT) return <LoadingState label="Loading active workout" />
  if (!workout) {
    return (
      <EmptyState
        title="Workout not found"
        description="This workout is no longer available on this device. Return to Workout Home to choose another session."
        action={(
          <Button size="sm" type="button" onClick={() => navigate('/')}>
            Open Workout Home
          </Button>
        )}
      />
    )
  }
  if (exercises === undefined || allSets === undefined || segmentsBySet === undefined) {
    return <LoadingState label="Loading active workout" />
  }

  const isCompleted = workout.status === 'completed'
  const canUpdateProgram =
    workout.source === 'program' &&
    workout.programId != null &&
    workout.programTemplateId != null
  const volume = totalVolumeKg(allSets ?? [], segmentsBySet, Date.now())
  const workingSets = (allSets ?? []).filter((set) => !set.isWarmup)
  const loggedWorkingSetCount = workingSets.length
  const loggedExerciseCount = new Set(workingSets.map((set) => set.workoutExerciseId)).size
  const loggedSetCount = allSets?.length ?? 0
  const setsReady = allSets != null
  const generationReasons = workout.generationReasons ?? []
  const currentExercise = guidedMode ? executionExerciseList[guidedIndex] : undefined
  const currentActivityMode = currentExercise
    ? activityModeForWorkoutExercise(
      getExercise(currentExercise.exerciseId) ?? { category: '' },
      currentExercise,
    )
    : null

  // What comes after this rest, for the Lock Screen countdown.
  const restDetail = restActivityDetail(
    executionExerciseList.map((we) => ({
      id: we.id,
      name: getExercise(we.exerciseId)?.name ?? 'Exercise',
      targetSets: we.targetSets,
    })),
    allSets ?? [],
  )

  function onSetLogged(seconds?: number | null) {
    hapticSetLogged(settings.hapticsEnabled !== false)
    setRestSeconds(sessionRestOverride ?? seconds ?? settings.defaultRestSeconds)
    setRestToken((t) => t + 1)
  }

  function applySessionRestOverride() {
    const raw = sessionRestDraft.trim()
    if (raw === '') {
      setSessionRestOverride(null)
      setSessionRestError(null)
      return
    }
    const parsed = parseNonNegative(raw)
    if (parsed == null) {
      setSessionRestError('Enter a non-negative number of seconds, or leave the field blank. The workout is unchanged.')
      return
    }
    const seconds = Math.round(parsed)
    setSessionRestOverride(seconds)
    setSessionRestDraft(String(seconds))
    setSessionRestError(null)
  }

  function clearSessionRestOverride() {
    setSessionRestOverride(null)
    setSessionRestDraft('')
    setSessionRestError(null)
  }

  async function pause() {
    if (pausingRef.current) return
    pausingRef.current = true
    setPausing(true)
    try {
      await pauseWorkout(workout!.id)
    } catch (err) {
      pausingRef.current = false
      setPausing(false)
      reportError(err, 'Could not pause workout', { label: 'Retry', onClick: () => void pause() })
      return
    }
    pausingRef.current = false
    setPausing(false)
    navigate('/')
  }

  async function finish() {
    if (finishingRef.current) return
    finishingRef.current = true
    setFinishing(true)
    try {
      await completeWorkout(workout!.id)
      endRestForWorkout(workout!.id)
    } catch (err) {
      finishingRef.current = false
      setFinishing(false)
      reportError(err, 'Could not finish workout', { label: 'Retry', onClick: () => void finish() })
      return
    }
    finishingRef.current = false
    setFinishing(false)
    if (settings.appleHealthEnabled === true) void sendToAppleHealth(workout!.id)
    navigate(`/log/${workout!.id}`)
  }

  /** Best-effort: the workout is already saved here; Health only gets a copy. */
  async function sendToAppleHealth(id: string) {
    try {
      const finished = await db.workouts.get(id)
      if (!finished) return
      await saveWorkoutToAppleHealth(id, healthWorkoutSample(finished, allSets ?? [], settings.bodyweightKg))
    } catch {
      // Health is optional; a failure here never affects the finished workout.
    }
  }

  async function discard() {
    if (discardingRef.current) return
    discardingRef.current = true
    setDiscarding(true)
    try {
      await deleteWorkout(workout!.id)
      endRestForWorkout(workout!.id)
    } catch (err) {
      discardingRef.current = false
      setDiscarding(false)
      reportError(err, 'Could not discard workout', { label: 'Retry', onClick: () => void discard() })
      return
    }
    discardingRef.current = false
    setDiscarding(false)
    navigate('/')
  }

  async function saveTemplate() {
    if (savingTemplateRef.current) return // Saving is not idempotent; acquire before state rerenders.
    savingTemplateRef.current = true
    setSavingTemplate(true)
    try {
      await saveWorkoutAsTemplate(workout!.id)
      setTemplateStatus('Saved to your templates')
    } catch (err) {
      savingTemplateRef.current = false
      setSavingTemplate(false)
      reportError(err, 'Could not save template', { label: 'Retry', onClick: () => void saveTemplate() })
      return
    }
    savingTemplateRef.current = false
    setSavingTemplate(false)
  }

  function toggleSupersetSelection(exerciseId: string) {
    setSelectedForSuperset((current) =>
      current.includes(exerciseId)
        ? current.filter((id) => id !== exerciseId)
        : [...current, exerciseId],
    )
    setSupersetMessage(null)
  }

  async function groupSelectedExercises() {
    if (supersetBusyRef.current || selectedForSuperset.length < 2) return
    supersetBusyRef.current = true
    setSupersetBusy(true)
    setSupersetMessage(null)
    try {
      const group = await groupWorkoutExercises(workout!.id, selectedForSuperset)
      setSelectedForSuperset([])
      setSupersetMessage(`Superset S${group} created.`)
    } catch (err) {
      reportError(err, 'Could not group exercises', { label: 'Retry', onClick: () => void groupSelectedExercises() })
    } finally {
      supersetBusyRef.current = false
      setSupersetBusy(false)
    }
  }

  async function ungroup(group: number) {
    if (supersetBusyRef.current) return
    supersetBusyRef.current = true
    setSupersetBusy(true)
    setSupersetMessage(null)
    try {
      await ungroupWorkoutExercises(workout!.id, group)
      setSupersetMessage(`Superset S${group} ungrouped.`)
    } catch (err) {
      reportError(err, 'Could not ungroup exercises', { label: 'Retry', onClick: () => void ungroup(group) })
    } finally {
      supersetBusyRef.current = false
      setSupersetBusy(false)
    }
  }

  function renderExerciseCard(we: WorkoutExercise) {
    const exercise = getExercise(we.exerciseId)
    if (exercise && activityModeForWorkoutExercise(exercise, we) != null) {
      return <ActivityLogCard key={we.id} we={we} onSetLogged={onSetLogged} />
    }
    return (
      <ExerciseLogCard
        key={we.id}
        we={we}
        units={settings.units}
        onSetLogged={onSetLogged}
        segmentsBySet={segmentsBySet}
        canUpdateProgram={canUpdateProgram}
        recentExerciseTimestampsById={recentExerciseTimestampsById}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      {/* The visible title is an editable input, so the page heading is for assistive tech only. */}
      <h1 className="sr-only">Active workout: {workout.name}</h1>
      <input
        aria-label="Workout name"
        defaultValue={workout.name}
        onBlur={(e) => {
          const name = e.target.value
          void surface(renameWorkout(workout.id, name), 'Could not rename workout', () => renameWorkout(workout.id, name))
        }}
        className="ol-card-title bg-transparent text-ink"
      />
      <div className="flex gap-4 text-xs text-muted">
        <span>{plural(executionExerciseList.length, 'exercise')}</span>
        <span>{formatWeight(volume, settings.units, 0)} volume</span>
      </div>

      {generationReasons.length > 0 && (
        <details className="rounded-card border border-accent/20 bg-accent/4 px-3 py-2">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Why this workout?</summary>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-muted-deep">
            {generationReasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        </details>
      )}

      {!isCompleted && (
        // Collapsed by default so the first exercise is on screen without scrolling on a phone.
        <details
          aria-label="Workout rest settings"
          className="group rounded-card border border-ink/[0.07] bg-surface px-3 py-1"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span className="text-sm font-semibold text-ink">Rest between sets</span>
            <span className="text-xs font-medium text-muted">
              {sessionRestOverride == null ? 'Exercise targets' : `${sessionRestOverride} s override`}
              <span aria-hidden="true" className="ml-1 inline-block transition group-open:rotate-180">⌄</span>
            </span>
          </summary>
          <div className="flex flex-wrap items-end justify-between gap-3 pb-2">
            <div className="min-w-48 flex-1">
              <p className="text-sm font-semibold text-ink">Workout rest override</p>
              <p className="mt-0.5 text-xs leading-5 text-muted-deep">
                Apply one rest target to subsequent non-warm-up sets without changing exercise prescriptions.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="ol-secondary text-muted-deep">
                Seconds
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={15}
                  value={sessionRestDraft}
                  onChange={(e) => setSessionRestDraft(e.target.value)}
                  aria-label="Workout rest override (seconds)"
                  enterKeyHint="done"
                  onKeyDown={dismissNumericKeyboardOnEnter}
                  placeholder="Exercise targets"
                  /*
                   * w-40, not w-32. On a coarse pointer index.css raises every text input to the
                   * 16px iOS zoom floor, and at 16px this placeholder needs 110px against the 106px
                   * that w-32 leaves inside its padding - so it rendered visibly clipped on a phone
                   * while looking fine on a desktop pointer. The row has width to spare, so the
                   * field grows rather than the placeholder losing a word.
                   */
                  className="mt-1 w-40 rounded-lg border border-ink/10 bg-base-deep px-2.5 py-1.5 text-sm text-ink"
                />
              </label>
              <Button
                size="sm"
                type="button"
                onClick={applySessionRestOverride}
              >
                Apply rest override
              </Button>
              {sessionRestOverride != null && (
                <Button
                  variant="outline"
                  size="xs"
                  radius="lg"
                  type="button"
                  onClick={clearSessionRestOverride}
                >
                  Use exercise rest targets
                </Button>
              )}
            </div>
          </div>
          <p className="ol-secondary pb-2 text-muted-deep" aria-live="polite">
            {sessionRestOverride == null
              ? `Using each exercise's rest target; the Settings default of ${settings.defaultRestSeconds} seconds applies when one is blank.`
              : `Subsequent non-warm-up sets use ${sessionRestOverride} seconds. The current timer is unchanged.`}
          </p>
          {sessionRestError && <p className="mt-1 pb-2 text-xs text-danger" role="alert">{sessionRestError}</p>}
        </details>
      )}

      {executionExerciseList.length > 0 && (
        <div className="flex items-center justify-between rounded-card border border-ink/[0.07] bg-surface px-3 py-2">
          <div>
            <p className="text-sm font-semibold text-ink">Guided mode</p>
            {guidedMode && (
              <>
                <p role="status" aria-atomic="true" className="text-xs text-muted-deep">
                  <span>Exercise {guidedIndex + 1} of {executionExerciseList.length}</span>
                  {currentExercise && (
                    <span>: {getExercise(currentExercise.exerciseId)?.name ?? 'current exercise'}</span>
                  )}
                </p>
                <p className="ol-secondary mt-1 leading-4 text-muted-deep">
                  The final prescribed set or round advances automatically.
                </p>
              </>
            )}
          </div>
          {/*
            * Deliberate raw exception: the switch has fixed h-6/w-11 track-and-knob geometry.
            * The track is an inner span, not the button itself: on touch screens index.css gives every
            * button a 44x44 minimum, which turned a button-as-track into a circle with the knob stuck
            * in its corner. The button is now only the (44px) hit area around the pill.
            */}
          <button
            type="button"
            aria-pressed={guidedMode}
            aria-label={guidedMode ? 'Disable guided mode' : 'Enable guided mode'}
            onClick={() => {
              setGuidedMode((value) => !value)
              setSupersetEditorOpen(false)
              setSelectedForSuperset([])
            }}
            className="inline-flex shrink-0 items-center justify-center"
          >
            <span
              data-testid="guided-mode-track"
              className={`relative block h-6 w-11 rounded-full transition ${guidedMode ? 'bg-accent' : 'bg-raised'}`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
                  guidedMode ? 'left-[22px]' : 'left-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      )}

      {!guidedMode && executionExerciseList.length > 0 && (
        <div className="rounded-card border border-ink/[0.07] bg-surface px-3 py-2">
          {/* Deliberate raw exception: this is a full-width card-row disclosure, not a centered action. */}
          <button
            type="button"
            onClick={() => {
              setSupersetEditorOpen((open) => !open)
              setSelectedForSuperset([])
              setSupersetMessage(null)
            }}
            aria-expanded={supersetEditorOpen}
            aria-label={supersetEditorOpen ? 'Close superset editor' : 'Edit supersets'}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <span>
              <span className="block text-sm font-semibold text-ink">Superset editor</span>
              <span className="block text-xs text-muted-deep">Group strength exercises into a superset or circuit.</span>
            </span>
            <span className="text-xs font-medium text-muted">{supersetEditorOpen ? 'Close' : 'Edit'}</span>
          </button>

          {supersetEditorOpen && (
            <section aria-label="Edit supersets" className="mt-3 border-t border-ink/[0.07] pt-3">
              <p className="text-xs leading-5 text-muted-deep">
                Select two or more ungrouped strength exercises. Cardio, timed activities, timed intervals, and warm-up plans stay separate.
              </p>
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {exerciseList.map((we) => {
                  const exercise = getExercise(we.exerciseId)
                  const name = exercise?.name ?? we.exerciseId
                  const selected = selectedForSuperset.includes(we.id)
                  const group = we.supersetGroup
                  const canSelect =
                    group == null &&
                    exercise != null &&
                    activityModeForWorkoutExercise(exercise, we) == null &&
                    (we.warmupSets?.length ?? 0) === 0
                  // Deliberate raw exception: selectable exercise cards own their border, padding, and row layout.
                  return (
                    <button
                      key={we.id}
                      type="button"
                      aria-pressed={selected}
                      aria-label={
                        group != null
                          ? `${name} is in Superset S${group}`
                          : canSelect
                            ? `Select ${name} for superset`
                            : `${name} cannot be grouped`
                      }
                      disabled={!canSelect || supersetBusy}
                      onClick={() => toggleSupersetSelection(we.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected ? 'border-accent bg-accent/10 text-ink' : 'border-ink/8 bg-base-deep text-muted'
                      }`}
                    >
                      <span className="min-w-0 flex-1 wrap-break-word">{name}</span>
                      <span className="shrink-0 text-eyebrow uppercase tracking-wide">
                        {group != null ? `S${group}` : selected ? 'Selected' : 'Select'}
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  type="button"
                  onClick={() => void groupSelectedExercises()}
                  disabled={supersetBusy || selectedForSuperset.length < 2}
                >
                  {supersetBusy ? 'Saving...' : 'Group selected exercises'}
                </Button>
                {supersetGroups.map((group) => (
                  <Button
                    key={group}
                    variant="outline"
                    size="xs"
                    radius="lg"
                    type="button"
                    onClick={() => void ungroup(group)}
                    disabled={supersetBusy}
                  >
                    Ungroup S{group}
                  </Button>
                ))}
              </div>
              {supersetMessage && <p role="status" className="mt-2 text-xs text-muted-deep">{supersetMessage}</p>}
            </section>
          )}
        </div>
      )}

      <div ref={guidedCardRef} className="scroll-mt-3 flex flex-col gap-3">
        {guidedMode && currentExercise ? (
          currentActivityMode ? (
            <ActivityLogCard
              key={currentExercise.id}
              we={currentExercise}
              onSetLogged={onSetLogged}
              onPrevious={() => setGuidedIndex((index) => Math.max(0, index - 1))}
              onNext={() => setGuidedIndex((index) => Math.min(executionExerciseList.length - 1, index + 1))}
              isFirst={guidedIndex === 0}
              isLast={guidedIndex >= executionExerciseList.length - 1}
            />
          ) : (
            <GuidedExerciseLogCard
              key={currentExercise.id}
              we={currentExercise}
              units={settings.units}
              onSetLogged={onSetLogged}
              segmentsBySet={segmentsBySet}
              onPrevious={() => setGuidedIndex((index) => Math.max(0, index - 1))}
              onNext={() => setGuidedIndex((index) => Math.min(executionExerciseList.length - 1, index + 1))}
              isFirst={guidedIndex === 0}
              isLast={guidedIndex >= executionExerciseList.length - 1}
            />
          )
        ) : (
          workoutSections.map((section) => {
            if (section.supersetGroup == null) return renderExerciseCard(section.exercises[0])
            const isCircuit = section.exercises.length > 2
            const groupLabel = `${isCircuit ? 'Circuit' : 'Superset'} S${section.supersetGroup}`
            return (
              <section
                key={`superset-${section.supersetGroup}`}
                aria-label={groupLabel}
                className="rounded-card border border-accent/25 bg-accent/4 p-2"
              >
                <div className="flex items-baseline justify-between gap-2 px-1 pb-1.5">
                  <p className="text-xs font-bold uppercase tracking-label text-accent">
                    {groupLabel}
                  </p>
                  <p className="ol-secondary text-muted-deep">
                    {isCircuit ? 'Complete one round in order' : 'Alternate one set of each'}
                  </p>
                </div>
                <div className="flex flex-col gap-3">{section.exercises.map(renderExerciseCard)}</div>
              </section>
            )
          })
        )}
      </div>

      <Button
        variant="outline"
        size="md"
        radius="card"
        type="button"
        onClick={() => navigate(`/library?pick=${workout.id}`)}
        className="w-full border-dashed"
      >
        + Add exercise
      </Button>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="xs"
          radius="card"
          type="button"
          onClick={saveTemplate}
          disabled={savingTemplate || executionExerciseList.length === 0}
        >
          {savingTemplate ? 'Saving...' : 'Save as template'}
        </Button>
        {templateStatus && <span className="text-xs text-muted-deep">{templateStatus}</span>}
      </div>

      {discardOpen && !isCompleted && (
        <section
          ref={dialogRef}
          role="dialog"
          aria-labelledby="discard-workout-title"
          tabIndex={-1}
          className="rounded-card border border-danger/35 bg-danger-surface p-4"
        >
          <h2 id="discard-workout-title" className="ol-card-title text-ink">Discard this workout?</h2>
          {!setsReady ? (
            <p className="mt-1 text-sm text-muted-deep">Checking logged sets...</p>
          ) : loggedSetCount === 0 ? (
            <p className="mt-1 text-sm text-muted-deep">
              No logged sets are attached. Discarding removes this empty workout from this device.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-deep">
              {loggedSetCount} logged {loggedSetCount === 1 ? 'set' : 'sets'}, including warm-ups, and this
              workout will be permanently removed from this device.
            </p>
          )}
          <p className="mt-2 text-xs text-muted-deep">Pause instead if you may want to return to this workout.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              radius="card"
              type="button"
              ref={discardCancelRef}
              onClick={() => setDiscardOpen(false)}
              disabled={discarding}
            >
              Keep workout
            </Button>
            <Button
              variant="danger"
              size="sm"
              radius="card"
              type="button"
              onClick={() => void discard()}
              disabled={discarding}
            >
              {discarding ? 'Discarding...' : 'Discard workout'}
            </Button>
          </div>
        </section>
      )}

      {finishOpen && !isCompleted && (
        <section
          ref={dialogRef}
          role="dialog"
          aria-labelledby="finish-workout-title"
          tabIndex={-1}
          className="rounded-card border border-accent/35 bg-focus p-4"
        >
          <h2 id="finish-workout-title" className="ol-card-title text-ink">Finish this workout?</h2>
          {!setsReady ? (
            <p className="mt-1 text-sm text-muted-deep">Checking logged sets...</p>
          ) : loggedWorkingSetCount === 0 ? (
            <p className="mt-1 text-sm text-muted-deep">
              No working sets are logged. Finishing now keeps this empty workout in your history;
              warm-ups do not count as working sets.
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-deep">
              {loggedWorkingSetCount} working {loggedWorkingSetCount === 1 ? 'set' : 'sets'} across{' '}
              {loggedExerciseCount} {loggedExerciseCount === 1 ? 'exercise' : 'exercises'} will be saved
              to history. Warm-ups are excluded from this count.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              radius="card"
              type="button"
              ref={finishCancelRef}
              onClick={() => setFinishOpen(false)}
              disabled={finishing}
            >
              Keep editing
            </Button>
            <Button
              variant="primary"
              size="sm"
              radius="card"
              type="button"
              onClick={() => void finish()}
              disabled={finishing}
            >
              {finishing ? 'Finishing...' : 'Confirm finish'}
            </Button>
          </div>
        </section>
      )}

      <div className="mt-2 flex gap-2">
        {!isCompleted && (
          <>
            <Button
              variant="outline"
              size="sm"
              radius="card"
              type="button"
              onClick={(event) => {
                dialogReturnFocusRef.current = event.currentTarget
                setDiscardOpen(true)
                setFinishOpen(false)
              }}
              disabled={finishOpen || discardOpen || finishing || discarding || pausing}
            >
              Discard
            </Button>
            <Button
              variant="outline"
              size="sm"
              radius="card"
              type="button"
              onClick={pause}
              disabled={finishOpen || discardOpen || finishing || discarding || pausing}
            >
              {/* "Workout" disambiguates it from the rest timer's own Pause. */}
              {pausing ? 'Pausing workout...' : 'Pause workout'}
            </Button>
            <Button
              variant="primary"
              size="md"
              radius="card"
              type="button"
              onClick={(event) => {
                dialogReturnFocusRef.current = event.currentTarget
                setFinishOpen(true)
                setDiscardOpen(false)
              }}
              disabled={finishOpen || discardOpen || finishing || discarding || pausing}
              className="flex-1"
            >
              Finish workout
            </Button>
          </>
        )}
        {isCompleted && (
          <Button
            variant="primary"
            size="md"
            radius="card"
            type="button"
            onClick={() => navigate(`/log/${workout.id}`)}
            className="flex-1"
          >
            Done editing
          </Button>
        )}
      </div>

      <RestTimer
        seconds={restSeconds ?? settings.defaultRestSeconds}
        startToken={restToken}
        detail={restDetail}
        workoutId={workoutId ?? ""}
        hapticsEnabled={settings.hapticsEnabled !== false}
      />
    </div>
  )
}
