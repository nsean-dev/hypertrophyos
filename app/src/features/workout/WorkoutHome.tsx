import { useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, NavLink } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import {
  createWorkout,
  createWorkoutFromProgramNextDay,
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
} from '../../db/operations'
import type { GymProfileSummary, TemplateStartOptions } from '../../db/operations'
import { updateTemplateExercisePrescription } from '../../db/operations'
import { formatProgramProgress } from '../../lib/programs'
import { listOnDemandWorkouts } from '../../lib/onDemandWorkouts'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import { parseFinite } from '../../lib/num'
import { getWorkoutScheduleContext } from '../../lib/workoutSchedule'
import { listReplacementCandidates } from '../../engines/replacement'
import { reportError, surface } from '../../ui/errors'
import { ChevronDownIcon, ChevronUpIcon, PlayIcon, TrashIcon } from '../../ui/icons'
import {
  NextWorkoutWidget,
  RecoveryStatusWidget,
  WeeklyTargetWidget,
  StrengthTrendWidget,
  RecentPRsWidget,
  ProgramAdherenceWidget,
  MaxEffortPromptWidget,
} from '../../ui/widgets'
import { OnDemandWorkoutSection } from '../../ui/widgets/OnDemandWorkoutSection'
import { usePlanConfig } from '../../ui/hooks'
import type { PlanConfig, TemplateExercise } from '../../types'

export default function WorkoutHome() {
  const navigate = useNavigate()
  const plan = usePlanConfig()
  const templateFileRef = useRef<HTMLInputElement>(null)
  const [generating, setGenerating] = useState(false)
  const [musclePickerOpen, setMusclePickerOpen] = useState(false)
  const [selectedMuscleIds, setSelectedMuscleIds] = useState<number[]>([])
  const [busyTemplate, setBusyTemplate] = useState<string | null>(null)
  const [duplicatingTemplate, setDuplicatingTemplate] = useState<string | null>(null)
  const [expandedTemplate, setExpandedTemplate] = useState<string | null>(null)
  const [exportingTemplate, setExportingTemplate] = useState<string | null>(null)
  const [importingTemplate, setImportingTemplate] = useState(false)
  const [startingProgram, setStartingProgram] = useState<string | null>(null)
  const [startingOnDemand, setStartingOnDemand] = useState<string | null>(null)
  const [resumingWorkout, setResumingWorkout] = useState<string | null>(null)
  const [switchingProfile, setSwitchingProfile] = useState<string | null>(null)
  const [templateMessage, setTemplateMessage] = useState<string | null>(null)

  const [templateOptions, setTemplateOptions] = useState<Record<string, TemplateStartOptions>>({})
  const active = useLiveQuery(() => db.workouts.where('status').equals('in_progress').toArray(), [])
  const paused = useLiveQuery(
    () => db.workouts.where('status').equals('planned').toArray().then(sortPausedWorkouts),
    [],
  )
  const recent = useLiveQuery(
    () => db.workouts.where('status').equals('completed').reverse().limit(3).sortBy('completedAt'),
    [],
  )
  const templates = useLiveQuery(() => listTemplateSummaries(), [])
  const programs = useLiveQuery(() => listProgramSummaries(), [])
  const gymProfiles = useLiveQuery(() => listGymProfileSummaries(), [])

  async function start() {
    let id: string
    try {
      id = await createWorkout('New Workout')
    } catch (err) {
      reportError(err, 'Could not start workout')
      return
    }
    navigate(`/workout/${id}`)
  }

  async function generate() {
    setGenerating(true)
    let id: string
    try {
      id = await generateAndCreateWorkout()
    } catch (err) {
      reportError(err, 'Could not generate workout')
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
    if (selectedMuscleIds.length === 0) return
    setGenerating(true)
    let id: string
    try {
      id = await generateAndCreateWorkout({ muscleGroupIds: selectedMuscleIds })
    } catch (err) {
      reportError(err, 'Could not generate workout')
      return
    } finally {
      setGenerating(false)
    }
    navigate(`/workout/${id}`)
  }

  async function resumePausedWorkout(id: string) {
    if (resumingWorkout || active?.length) return
    setResumingWorkout(id)
    try {
      await resumeWorkout(id)
      navigate(`/workout/${id}`)
    } catch (err) {
      reportError(err, 'Could not resume workout')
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
      reportError(err, 'Could not switch gym profile')
    } finally {
      setSwitchingProfile(null)
    }
  }

  async function startFromTemplateWithOptions(id: string, options: TemplateStartOptions) {
    if (busyTemplate) return
    setBusyTemplate(id)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromTemplateWithOptions(id, options)
    } catch (err) {
      reportError(err, 'Could not start from template')
      setBusyTemplate(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  async function startNextProgramWorkout(programId: string) {
    if (startingProgram) return
    setStartingProgram(programId)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromProgramNextDay(programId)
    } catch (err) {
      reportError(err, 'Could not start program workout')
      setStartingProgram(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  async function startOnDemand(slug: string) {
    if (startingOnDemand) return
    setStartingOnDemand(slug)
    let workoutId: string
    try {
      workoutId = await createWorkoutFromOnDemand(slug)
    } catch (err) {
      reportError(err, 'Could not start on-demand workout')
      setStartingOnDemand(null)
      return
    }
    navigate(`/workout/${workoutId}`)
  }

  function renameTpl(id: string, current: string) {
    const next = window.prompt('Rename template', current)
    if (next == null) return // cancelled (distinct from an empty string)
    void surface(renameTemplate(id, next), 'Could not rename template')
  }

  function removeTpl(id: string, name: string) {
    if (!window.confirm(`Delete template "${name}"?`)) return
    void surface(deleteTemplate(id), 'Could not delete template')
  }

  async function duplicateTpl(id: string) {
    if (duplicatingTemplate) return
    setDuplicatingTemplate(id)
    setTemplateMessage(null)
    try {
      await duplicateTemplate(id)
      setTemplateMessage('Saved workout duplicated.')
    } catch (err) {
      reportError(err, 'Could not duplicate template')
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
      const day = new Date().toISOString().slice(0, 10)
      downloadText(
        `hypertrophyos-template-${safeFileNamePart(name)}-${day}.json`,
        json,
        'application/json',
      )
      setTemplateMessage('Saved workout exported.')
    } catch (err) {
      reportError(err, 'Could not export template')
    } finally {
      setExportingTemplate(null)
    }
  }

  async function onTemplateFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    try {
      const file = input.files?.[0]
      if (!file) return
      setImportingTemplate(true)
      setTemplateMessage(null)
      await importWorkoutTemplateJson(await file.text())
      setTemplateMessage('Saved workout imported.')
    } catch (err) {
      reportError(err, 'Could not import template')
    } finally {
      setImportingTemplate(false)
      input.value = ''
    }
  }
  const activeWorkout = active?.[0]
  const pausedWorkouts = paused ?? []
  const onDemandWorkouts = listOnDemandWorkouts()
  const recentSorted = (recent ?? []).sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
  const templateList = templates ?? []
  const gymProfileList: GymProfileSummary[] = gymProfiles ?? []
  const activeGymProfile = gymProfileList.find(({ profile }) => profile.id === plan.activeGymProfileId) ?? null
  const activeProgram = (programs ?? []).find(({ program }) => program.status === 'active') ?? null
  const scheduleContext = getWorkoutScheduleContext(activeProgram?.program ?? plan)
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

  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      <div>
        <p className="eyebrow text-accent">Today</p>
        <h1 className="mt-1 font-display text-4xl tracking-tight text-ink">Train</h1>
        <p className="mt-1 text-sm text-muted">Build a session and log your sets.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Today's plan schedule">
          <span
            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
              scheduleContext.isTrainingDay
                ? 'border-accent/30 bg-focus text-accent'
                : 'border-ink/[0.08] bg-surface text-muted'
            }`}
          >
            {scheduleContext.isTrainingDay
              ? `Training day · ${scheduleContext.sessionDurationMin} min`
              : scheduleContext.nextTrainingDayLabel
                ? `Rest day · next ${scheduleContext.nextTrainingDayLabel}`
                : 'Rest day · no days set'}
          </span>
          <NavLink
            to="/plan"
            className="text-xs font-semibold uppercase tracking-label text-accent"
          >
            Edit schedule
          </NavLink>
        </div>
      </div>

      {gymProfiles !== undefined && (
        <section className="rounded-card border border-ink/[0.08] bg-surface p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="eyebrow text-accent">Gym profile</p>
              <h2 className="mt-1 truncate font-display text-2xl text-ink">
                {activeGymProfile?.profile.name ?? 'Inline plan settings'}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {activeGymProfile
                  ? `${activeGymProfile.equipment.length} equipment · ${activeGymProfile.profile.loadingIncrementKg} kg step`
                  : 'No saved profile is active. Workout generation uses the settings in My Plan.'}
              </p>
            </div>
            <NavLink
              to="/plan"
              className="shrink-0 text-xs font-semibold uppercase tracking-label text-accent"
            >
              Edit plan
            </NavLink>
          </div>
          {gymProfileList.length === 0 ? (
            <NavLink
              to="/plan"
              className="mt-3 inline-flex rounded-lg border border-accent/30 bg-focus px-3 py-2 text-xs font-semibold text-accent"
            >
              Set up a gym profile
            </NavLink>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {gymProfileList.map(({ profile }) => {
                const active = plan.activeGymProfileId === profile.id
                return (
                  <button
                    key={profile.id}
                    type="button"
                    aria-label={active ? `${profile.name} active` : `Use ${profile.name}`}
                    aria-pressed={active}
                    onClick={() => void switchGymProfile(profile.id)}
                    disabled={active || switchingProfile != null}
                    className={
                      active
                        ? 'rounded-lg border border-accent/40 bg-focus px-3 py-2 text-xs font-semibold text-accent disabled:opacity-100'
                        : 'rounded-lg border border-ink/[0.08] bg-base-deep px-3 py-2 text-xs font-semibold text-muted hover:border-accent/50 hover:text-ink disabled:opacity-50'
                    }
                  >
                    {switchingProfile === profile.id ? 'Switching...' : active ? 'Active' : profile.name}
                  </button>
                )
              })}
            </div>
          )}
        </section>
      )}

      {/* Dashboard Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <NextWorkoutWidget 
          onStartWorkout={(programId) => {
            void startNextProgramWorkout(programId)
          }}
          disabled={activeWorkout != null || startingProgram != null || startingOnDemand != null || generating}
        />
        <RecoveryStatusWidget />
        <WeeklyTargetWidget />
        <StrengthTrendWidget />
        <RecentPRsWidget />
        <ProgramAdherenceWidget />
        <MaxEffortPromptWidget />
      </div>

      {activeWorkout ? (
        <button
          onClick={() => navigate(`/workout/${activeWorkout.id}`)}
          className="rounded-card border border-accent/40 bg-focus p-4 text-left"
        >
          <p className="eyebrow text-accent">In progress</p>
          <p className="mt-1 font-display text-2xl text-ink">{activeWorkout.name}</p>
          <p className="mt-2 text-sm font-semibold text-accent">Resume workout -&gt;</p>
        </button>
      ) : (
        <div className="flex flex-col gap-2.5">
          {activeProgram && (
            <section className="rounded-card border border-accent/30 bg-focus p-4">
              <p className="eyebrow text-accent">Active program</p>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-2xl text-ink">
                    {activeProgram.program.name}
                  </h2>
                  {activeProgramDay && (
                    <p className="mt-1 truncate text-sm font-semibold text-ink">
                      Next: {activeProgramDay.template.name}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted">
                    {formatProgramProgress(activeProgram.program, activeProgram.dayCount)}
                  </p>
                </div>
                <button
                  onClick={() => {
                    void startNextProgramWorkout(activeProgram.program.id)
                  }}
                  disabled={
                    startingProgram != null ||
                    startingOnDemand != null ||
                    generating ||
                    activeProgram.dayCount === 0
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-bold uppercase tracking-label text-accent-ink shadow-lg shadow-accent/20 disabled:opacity-50"
                >
                  <PlayIcon className="h-4 w-4" />
                  {startingProgram === activeProgram.program.id ? 'Starting...' : 'Start next'}
                </button>
              </div>
            </section>
          )}
          <button
            onClick={generate}
            disabled={generating}
            className="rounded-card bg-accent py-4 text-center text-sm font-bold uppercase tracking-label text-accent-ink shadow-lg shadow-accent/20 disabled:opacity-60"
          >
            {generating ? 'Generating...' : 'Generate Workout'}
          </button>
          <button
            type="button"
            onClick={() => setMusclePickerOpen((open) => !open)}
            disabled={generating}
            aria-expanded={musclePickerOpen}
            className="rounded-card border border-accent/30 bg-surface py-3 text-center text-xs font-semibold uppercase tracking-label text-accent disabled:opacity-60"
          >
            {musclePickerOpen ? 'Hide muscle picker' : 'Pick muscles'}
          </button>
          {musclePickerOpen && (
            <section className="rounded-card border border-ink/[0.07] bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow text-accent">Custom session</p>
                  <p className="mt-1 text-sm text-muted">
                    Choose one or more muscles. Recovery, equipment, feedback, and progression rules still apply.
                  </p>
                </div>
                {selectedMuscleIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedMuscleIds([])}
                    className="shrink-0 text-xs font-semibold uppercase tracking-label text-muted-deep hover:text-ink"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {MUSCLE_GROUPS.map((muscle) => {
                  const selected = selectedMuscleIds.includes(muscle.id)
                  return (
                    <button
                      key={muscle.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleMuscle(muscle.id)}
                      className={
                        selected
                          ? 'rounded-lg border border-accent bg-accent/10 px-3 py-2.5 text-left text-sm font-semibold text-accent'
                          : 'rounded-lg border border-ink/[0.08] bg-base-deep px-3 py-2.5 text-left text-sm font-semibold text-muted hover:border-accent/50 hover:text-ink'
                      }
                    >
                      {muscle.name}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                onClick={() => void generateForMuscles()}
                disabled={generating || selectedMuscleIds.length === 0}
                className="mt-3 w-full rounded-lg bg-accent py-3 text-xs font-bold uppercase tracking-label text-accent-ink disabled:opacity-50"
              >
                {generating
                  ? 'Generating...'
                  : selectedMuscleIds.length === 0
                    ? 'Select a muscle'
                    : `Generate ${selectedMuscleIds.length} muscle${selectedMuscleIds.length === 1 ? '' : 's'}`}
              </button>
            </section>
          )}
          <div className="flex gap-2.5">
            <button
              onClick={start}
              className="flex-1 rounded-card border border-ink/[0.07] bg-surface py-3 text-xs font-semibold uppercase tracking-label text-muted"
            >
              + Start blank
            </button>
            <NavLink
              to="/plan"
              className="flex-1 rounded-card border border-ink/[0.07] bg-surface py-3 text-center text-xs font-semibold uppercase tracking-label text-muted"
            >
              My Plan
            </NavLink>
          </div>
        </div>
      )}

      {pausedWorkouts.length > 0 && (
        <section className="rounded-card border border-ink/[0.08] bg-surface p-4">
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
                  <p className="truncate text-sm font-medium text-ink">{workout.name}</p>
                  <p className="text-xs text-muted-deep">
                    Paused {workout.startedAt ? new Date(workout.startedAt).toLocaleDateString() : 'session'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void resumePausedWorkout(workout.id)}
                  disabled={activeWorkout != null || resumingWorkout != null}
                  className="shrink-0 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
                >
                  {resumingWorkout === workout.id ? 'Resuming...' : 'Resume'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <OnDemandWorkoutSection
        workouts={onDemandWorkouts}
        onStartWorkout={(slug) => {
          void startOnDemand(slug)
        }}
        disabled={activeWorkout != null || startingProgram != null || generating}
        startingSlug={startingOnDemand}
      />

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Saved workouts</p>
          <button
            onClick={() => templateFileRef.current?.click()}
            disabled={importingTemplate}
            className="rounded-lg border border-ink/[0.07] bg-surface px-3 py-1.5 text-xs font-semibold uppercase tracking-label text-muted disabled:opacity-50"
          >
            {importingTemplate ? 'Importing...' : 'Import'}
          </button>
        </div>
        <input
          ref={templateFileRef}
          type="file"
          accept=".json,application/json"
          onChange={onTemplateFile}
          className="hidden"
        />
        {templateMessage && <p className="text-xs text-muted">{templateMessage}</p>}
        {templateList.length === 0 ? (
          <p className="rounded-card border border-dashed border-ink/10 p-4 text-center text-sm text-muted-deep">
            Save a finished workout as a template, or import one from another HypertrophyOS device.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {templateList.map(({ template, exerciseCount }) => (
              <li key={template.id} className="ol-card p-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    onClick={() => startFromTemplateWithOptions(template.id, templateOptions[template.id] || {})}
                    disabled={busyTemplate != null}
                    className="min-w-0 flex-1 text-left disabled:opacity-60"
                  >
                    <p className="truncate text-sm font-medium text-ink">{template.name}</p>
                    <p className="text-xs text-muted-deep">
                      {busyTemplate === template.id
                        ? 'Starting...'
                        : `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'} - tap to start`}
                    </p>
                  </button>
                  <div className="flex shrink-0 flex-wrap gap-3">
                    <button
                      onClick={() => setExpandedTemplate(expandedTemplate === template.id ? null : template.id)}
                      className="text-xs font-medium text-muted-deep hover:text-ink"
                    >
                      {expandedTemplate === template.id ? 'Done' : 'Edit'}
                    </button>
                    <button
                      onClick={() => exportTpl(template.id, template.name)}
                      disabled={exportingTemplate === template.id}
                      className="text-xs font-medium text-muted-deep hover:text-ink disabled:opacity-50"
                    >
                      {exportingTemplate === template.id ? 'Exporting...' : 'Export'}
                    </button>
                    <button
                      onClick={() => duplicateTpl(template.id)}
                      disabled={duplicatingTemplate === template.id}
                      className="text-xs font-medium text-muted-deep hover:text-ink disabled:opacity-50"
                    >
                      {duplicatingTemplate === template.id ? 'Duplicating...' : 'Duplicate'}
                    </button>
                    <button
                      onClick={() => renameTpl(template.id, template.name)}
                      className="text-xs font-medium text-muted-deep hover:text-ink"
                    >
                      Rename
                    </button>
                    <button
                      onClick={() => removeTpl(template.id, template.name)}
                      className="text-xs font-medium text-muted-deep hover:text-rose-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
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
                            className="rounded border border-ink/20 bg-base px-2 py-1 text-sm"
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
        {recentSorted.length === 0 ? (
          <p className="rounded-card border border-dashed border-ink/10 p-4 text-center text-sm text-muted-deep">
            No workouts yet. Start one above, or import your history from{' '}
            <span className="text-muted">Settings</span>.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recentSorted.map((w) => (
              <li key={w.id}>
                <button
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

      {recentSorted.length > 0 && (
        <section className="rounded-card border border-accent/30 bg-focus p-4">
          <p className="eyebrow text-accent">Local data</p>
          <p className="mt-2 text-sm text-muted">
            Your log is saved on this device. Export a full backup before clearing browser data,
            changing devices, or switching domains.
          </p>
          <NavLink
            to="/settings"
            className="mt-3 inline-flex rounded-lg bg-accent px-3 py-2 text-xs font-semibold uppercase tracking-label text-accent-ink"
          >
            Open Settings
          </NavLink>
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
  const feedbackById = new Map((feedbackRows ?? []).map((feedback) => [feedback.exerciseId, feedback]))

  async function moveSlot(id: string, direction: -1 | 1) {
    if (editingSlot || replacementBusy) return
    setEditingSlot(id)
    try {
      await surface(moveTemplateExercise(id, direction), 'Could not move exercise')
    } finally {
      setEditingSlot(null)
    }
  }

  async function removeSlot(id: string) {
    if (editingSlot || replacementBusy || !window.confirm('Remove this exercise from the saved workout?')) return
    setEditingSlot(id)
    try {
      await surface(removeTemplateExercise(id), 'Could not remove exercise')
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
      reportError(err, 'Could not replace saved exercise')
    } finally {
      setReplacementBusy(null)
    }
  }

  if (exercises === undefined) {
    return <p className="mt-3 text-xs text-muted-deep">Loading exercises...</p>
  }
  if (exercises.length === 0) {
    return <p className="mt-3 text-xs text-muted-deep">No exercises in this saved workout.</p>
  }
  return (
    <ul className="mt-3 flex flex-col gap-2 border-t border-ink/[0.07] pt-3">
      {exercises.map((slot, index) => {
        const exercise = getExercise(slot.exerciseId)
        const exerciseName = exercise?.name ?? slot.exerciseId
        const replacementCandidates = exercise
          ? listReplacementCandidates(exercise, { plan, exerciseFeedbackById: feedbackById })
          : []
        const disabled = editingSlot != null || replacementBusy != null
        return (
          <li key={slot.id} className="flex flex-col gap-2 rounded-lg bg-surface-2 px-3 py-2 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-ink">{exerciseName}</p>
              <p className="text-xs text-muted-deep">Edit the future prescription below. Weights are entered in kg.</p>
              <TemplatePrescriptionForm
                key={`${slot.id}:${slot.exerciseId}`}
                slot={slot}
                exerciseName={exerciseName}
                disabled={disabled}
              />
              {replacementSlot === slot.id && (
                <div
                  className="mt-2 border-t border-ink/[0.07] pt-2"
                  aria-label={`Replace ${exerciseName}`}
                >
                  <p className="text-xs font-semibold text-ink">Choose a similar exercise</p>
                  {replacementCandidates.length === 0 ? (
                    <p className="mt-1 text-xs text-muted-deep">
                      No eligible alternatives match this exercise and your current plan.
                    </p>
                  ) : (
                    <div className="mt-1.5 grid gap-1.5">
                      {replacementCandidates.map((candidate) => (
                        <button
                          key={candidate.exercise.id}
                          type="button"
                          onClick={() => void replaceSlot(slot.id, candidate.exercise.id)}
                          disabled={replacementBusy != null}
                          className="rounded-lg border border-ink/[0.08] bg-surface-1 px-2.5 py-2 text-left hover:border-accent/50 disabled:opacity-50"
                        >
                          <span className="block text-xs font-semibold text-ink">{candidate.exercise.name}</span>
                          {candidate.reasons.length > 0 && (
                            <span className="mt-0.5 block text-[11px] leading-4 text-muted-deep">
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
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => setReplacementSlot((current) => current === slot.id ? null : slot.id)}
                disabled={disabled}
                className="rounded bg-base-deep px-2 py-1 text-xs font-semibold text-muted hover:text-ink disabled:opacity-30"
              >
                {replacementSlot === slot.id ? 'Close' : 'Replace'}
              </button>
              <button
                onClick={() => {
                  void moveSlot(slot.id, -1)
                }}
                disabled={disabled || index === 0}
                aria-label="Move exercise up"
                title="Move exercise up"
                className="inline-flex h-8 w-8 items-center justify-center rounded bg-base-deep text-muted hover:text-ink disabled:opacity-30"
              >
                <ChevronUpIcon className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  void moveSlot(slot.id, 1)
                }}
                disabled={disabled || index === exercises.length - 1}
                aria-label="Move exercise down"
                title="Move exercise down"
                className="inline-flex h-8 w-8 items-center justify-center rounded bg-base-deep text-muted hover:text-ink disabled:opacity-30"
              >
                <ChevronDownIcon className="h-4 w-4" />
              </button>
              <button
                onClick={() => {
                  void removeSlot(slot.id)
                }}
                disabled={disabled || exercises.length <= 1}
                aria-label="Remove exercise"
                title="Remove exercise"
                className="inline-flex h-8 w-8 items-center justify-center rounded bg-base-deep text-muted hover:text-rose-400 disabled:opacity-30"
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

interface TemplatePrescriptionDraft {
  targetSets: string
  targetReps: string
  targetWeightKg: string
  restSeconds: string
}

function draftForTemplateExercise(slot: TemplateExercise): TemplatePrescriptionDraft {
  return {
    targetSets: slot.targetSets == null ? '' : String(slot.targetSets),
    targetReps: slot.targetReps == null ? '' : String(slot.targetReps),
    targetWeightKg: slot.targetWeightKg == null ? '' : String(slot.targetWeightKg),
    restSeconds: slot.restSeconds == null ? '' : String(slot.restSeconds),
  }
}

function parsePrescriptionDraftValue(raw: string, label: string): number | null {
  if (raw.trim() === '') return null
  const value = parseFinite(raw)
  if (value == null || value < 0) throw new Error(`${label} must be blank or a non-negative number.`)
  return value
}

function TemplatePrescriptionForm({
  slot,
  exerciseName,
  disabled,
}: {
  slot: TemplateExercise
  exerciseName: string
  disabled: boolean
}) {
  const [draft, setDraft] = useState(() => draftForTemplateExercise(slot))
  const [saving, setSaving] = useState(false)

  function change(field: keyof TemplatePrescriptionDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }))
  }

  async function save() {
    if (disabled || saving) return
    setSaving(true)
    try {
      await surface(
        updateTemplateExercisePrescription(slot.id, {
          targetSets: parsePrescriptionDraftValue(draft.targetSets, 'Sets'),
          targetReps: parsePrescriptionDraftValue(draft.targetReps, 'Reps'),
          targetWeightKg: parsePrescriptionDraftValue(draft.targetWeightKg, 'Weight'),
          restSeconds: parsePrescriptionDraftValue(draft.restSeconds, 'Rest'),
        }),
        'Could not save exercise prescription',
      )
    } catch (err) {
      reportError(err, 'Could not save exercise prescription')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Sets
        <input
          type="number"
          min={1}
          step={1}
          value={draft.targetSets}
          aria-label={`Sets for ${exerciseName}`}
          onChange={(e) => change('targetSets', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Reps
        <input
          type="number"
          min={1}
          step={1}
          value={draft.targetReps}
          aria-label={`Reps for ${exerciseName}`}
          onChange={(e) => change('targetReps', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Weight (kg)
        <input
          type="number"
          min={0}
          step={0.25}
          value={draft.targetWeightKg}
          aria-label={`Weight for ${exerciseName}`}
          onChange={(e) => change('targetWeightKg', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <label className="flex flex-col gap-1 text-[11px] text-muted-deep">
        Rest (s)
        <input
          type="number"
          min={0}
          step={5}
          value={draft.restSeconds}
          aria-label={`Rest for ${exerciseName}`}
          onChange={(e) => change('restSeconds', e.target.value)}
          className="w-full rounded border border-ink/10 bg-base-deep px-2 py-1.5 text-xs text-ink"
        />
      </label>
      <button
        type="button"
        onClick={() => void save()}
        disabled={disabled || saving}
        className="col-span-2 justify-self-start rounded bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-40 sm:col-span-4"
      >
        {saving ? 'Saving...' : 'Save prescription'}
      </button>
    </div>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} className="flex items-center justify-between py-1 text-left">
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

function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

function safeFileNamePart(name: string): string {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return safe || 'template'
}
