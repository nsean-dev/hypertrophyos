import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import { exportHypertrophyOSBackup, saveWorkoutAsTemplate } from '../../db/operations'
import { reportError } from '../../ui/errors'
import { useSettings } from '../../ui/hooks'
import { effectiveLoad, totalVolumeKg } from '../../lib/volume'
import { formatWeight, kgToDisplay } from '../../lib/units'
import { formatActivityDuration } from '../../lib/activity'
import { effectiveSetType, SET_TYPE_LABELS } from '../../lib/setType'
import {
  buildPlannedWorkoutReport,
  buildEnhancedWorkoutReport,
  enhancedReportToText,
  type EnhancedWorkoutReport,
} from '../../lib/workoutReport'
import { buildWorkoutCardSvg } from '../../lib/workoutCard'
import { estimateCalories } from '../../engines/calories'
import WorkoutReportSections from './WorkoutReportSections'
import ExerciseFeedbackControl from '../library/ExerciseFeedbackControl'

function cardFileName(workoutName: string): string {
  const slug = workoutName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'workout'}-card.svg`
}

function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export default function WorkoutDetail() {
  const { workoutId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [copyStatus, setCopyStatus] = useState<string | null>(null)
  const [shareStatus, setShareStatus] = useState<string | null>(null)
  const [cardStatus, setCardStatus] = useState<string | null>(null)
  const [cardExporting, setCardExporting] = useState(false)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [templateStatus, setTemplateStatus] = useState<string | null>(null)
  const [backupExporting, setBackupExporting] = useState(false)
  const [backupStatus, setBackupStatus] = useState<string | null>(null)
  const [enhancedReport, setEnhancedReport] = useState<EnhancedWorkoutReport | null>(null)
  const [reportLoading, setReportLoading] = useState(false)
  const [reportStatus, setReportStatus] = useState<string | null>(null)

  const data = useLiveQuery(async () => {
    if (!workoutId) return null
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
    const blocks = []
    for (const we of wes) {
      const sets = await db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex')
      blocks.push({ we, exercise: getExercise(we.exerciseId), sets })
    }
    return { workout, blocks }
  }, [workoutId])

  const reportWorkoutId = data?.workout?.id
  const reportCompletedAt = data?.workout?.completedAt

  useEffect(() => {
    if (!reportWorkoutId || reportCompletedAt == null) {
      setEnhancedReport(null)
      setReportLoading(false)
      setReportStatus(null)
      return
    }

    let cancelled = false
    setReportLoading(true)
    setReportStatus(null)
    Promise.resolve(buildEnhancedWorkoutReport(reportWorkoutId))
      .then((report) => {
        if (!cancelled) setEnhancedReport(report ?? null)
      })
      .catch((err) => {
        if (cancelled) return
        reportError(err, 'Could not build workout report')
        setEnhancedReport(null)
        setReportStatus('Report unavailable; the workout details are still available below.')
      })
      .finally(() => {
        if (!cancelled) setReportLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [reportWorkoutId, reportCompletedAt])

  if (data === undefined) return <div className="p-6 text-center text-sm text-muted-deep">Loading...</div>
  if (data === null) return <div className="p-6 text-center text-sm text-muted-deep">Workout not found.</div>

  const { workout, blocks } = data
  const generationReasons = workout.generationReasons ?? []
  const allSets = blocks.flatMap((b) => b.sets)
  const volume = totalVolumeKg(allSets)
  const durationMin =
    workout.startedAt && workout.completedAt && workout.completedAt > workout.startedAt
      ? (workout.completedAt - workout.startedAt) / 60000
      : undefined
  const calories = estimateCalories(allSets, settings.bodyweightKg, durationMin)

  async function reportText(): Promise<string> {
    if (workout.completedAt != null) {
      const report = enhancedReport ?? (await buildEnhancedWorkoutReport(workout.id))
      if (!report) throw new Error('Workout report is unavailable.')
      return enhancedReportToText(report)
    }
    return buildPlannedWorkoutReport({
      workoutName: workout.name,
      statusLabel: workout.status === 'in_progress'
        ? 'In-progress workout'
        : workout.startedAt != null
          ? 'Paused workout'
          : 'Planned workout',
      units: settings.units,
      exercises: blocks.map(({ we, exercise }) => ({
        name: exercise?.name ?? we.exerciseId,
        targetSets: we.targetSets,
        targetReps: we.targetReps,
        minReps: we.minReps,
        maxReps: we.maxReps,
        targetWeightKg: we.targetWeightKg,
        targetDurationS: we.targetDurationS,
        roundDurationsS: we.roundDurationsS,
        restSeconds: we.restSeconds,
        targetRir: we.targetRir,
        setType: we.setType,
        tempoNotes: we.tempoNotes,
        isFocus: we.isFocus,
      })),
    })
  }

  async function copyReport() {
    if (!navigator.clipboard) {
      setCopyStatus('Clipboard unavailable')
      return
    }
    try {
      await navigator.clipboard.writeText(await reportText())
      setCopyStatus('Copied')
    } catch (err) {
      reportError(err, 'Could not prepare workout report')
      setCopyStatus('Copy failed')
    }
  }

  async function shareReport() {
    try {
      const textReport = await reportText()
      const shareNavigator = navigator as Navigator & {
        share?: (data: { title: string; text: string }) => Promise<void>
      }
      if (typeof shareNavigator.share === 'function') {
        await shareNavigator.share({ title: `${workout.name} report`, text: textReport })
        setShareStatus('Shared')
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(textReport)
        setShareStatus('Copied')
      } else {
        setShareStatus('Share unavailable')
      }
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError') {
        setShareStatus('Share canceled')
        return
      }
      reportError(err, 'Could not share workout report')
      setShareStatus('Share failed')
    }
  }

  async function exportCard() {
    if (cardExporting) return
    setCardExporting(true)
    setCardStatus(null)
    try {
      if (typeof URL.createObjectURL !== 'function') {
        throw new Error('Card downloads are unavailable in this browser.')
      }
      const svg = buildWorkoutCardSvg({
        workoutName: workout.name,
        completedLabel: workout.completedAt ? new Date(workout.completedAt).toLocaleDateString() : '',
        durationMin,
        volumeKg: volume,
        calories,
        units: settings.units,
        exercises: blocks.map(({ we, exercise, sets }) => ({
          name: exercise?.name ?? we.exerciseId,
          sets: sets.map((set) => ({
            reps: set.reps,
            weightKg: set.weightKg,
            isWarmup: set.isWarmup,
            multiplier: set.multiplier,
            partialReps: set.partialReps,
            rir: set.rir,
            hitFailure: set.hitFailure,
          })),
        })),
      })
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = cardFileName(workout.name)
      anchor.rel = 'noopener'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setCardStatus('Card downloaded')
    } catch (err) {
      reportError(err, 'Could not export workout card')
      setCardStatus('Card export failed')
    } finally {
      setCardExporting(false)
    }
  }

  async function saveTemplate() {
    if (savingTemplate) return // double-tap guard: saving is not idempotent
    setSavingTemplate(true)
    try {
      await saveWorkoutAsTemplate(workout.id)
      setTemplateStatus('Saved to templates')
    } catch (err) {
      reportError(err, 'Could not save template')
    } finally {
      setSavingTemplate(false)
    }
  }

  async function exportBackup() {
    if (backupExporting) return
    setBackupExporting(true)
    setBackupStatus(null)
    try {
      const json = await exportHypertrophyOSBackup()
      const day = new Date().toISOString().slice(0, 10)
      downloadText(`hypertrophyos-backup-${day}.json`, json, 'application/json')
      setBackupStatus('Backup downloaded')
    } catch (err) {
      reportError(err, 'Could not export backup')
      setBackupStatus('Backup export failed')
    } finally {
      setBackupExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <button onClick={() => navigate(-1)} className="self-start text-sm text-muted">
        Back
      </button>

      <div>
        <h1 className="font-display text-2xl tracking-tight text-ink">{workout.name}</h1>
        <p className="text-xs text-muted-deep">
          {workout.completedAt ? new Date(workout.completedAt).toLocaleString() : ''}
        </p>
        <div className="mt-2 flex gap-4 text-xs text-muted">
          <span>{blocks.length} exercises</span>
          {workout.completedAt != null
            ? <span>{formatWeight(volume, settings.units, 0)} volume</span>
            : <span>{workout.status === 'in_progress' ? 'In-progress prescription' : 'Planned prescription'}</span>}
          {calories > 0 && <span>{calories} kcal</span>}
        </div>
        {generationReasons.length > 0 && (
          <details className="mt-3 rounded-card border border-accent/20 bg-accent/[0.04] px-3 py-2">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Why this workout?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-muted-deep">
              {generationReasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          </details>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate(`/workout/${workout.id}`)}
            className="rounded-card bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink"
          >
            Edit Workout
          </button>
          <button
            onClick={copyReport}
            className="rounded-card border border-ink/10 px-3 py-1.5 text-xs font-medium text-muted"
          >
            Copy Report
          </button>
          <button
            onClick={shareReport}
            className="rounded-card border border-ink/10 px-3 py-1.5 text-xs font-medium text-muted"
          >
            Share Report
          </button>
          <button
            onClick={exportCard}
            disabled={cardExporting || blocks.length === 0 || workout.completedAt == null}
            className="rounded-card border border-ink/10 px-3 py-1.5 text-xs font-medium text-muted disabled:opacity-40"
          >
            {cardExporting ? 'Building Card...' : 'Export Card'}
          </button>
          <button
            onClick={saveTemplate}
            disabled={savingTemplate || blocks.length === 0}
            className="rounded-card border border-ink/10 px-3 py-1.5 text-xs font-medium text-muted disabled:opacity-40"
          >
            {savingTemplate ? 'Saving...' : 'Save as Template'}
          </button>
          {copyStatus && <span className="text-xs text-muted-deep">{copyStatus}</span>}
          {shareStatus && <span className="text-xs text-muted-deep">{shareStatus}</span>}
          {cardStatus && <span className="text-xs text-muted-deep">{cardStatus}</span>}
          {templateStatus && <span className="text-xs text-muted-deep">{templateStatus}</span>}
        </div>
      </div>

      {reportLoading && <p className="text-sm text-muted-deep">Building report...</p>}
      {reportStatus && <p className="text-sm text-muted-deep">{reportStatus}</p>}
      {enhancedReport && <WorkoutReportSections report={enhancedReport} />}

      {workout.completedAt != null && (
        <section
          aria-labelledby="backup-reminder-title"
          className="rounded-card border border-accent/25 bg-accent/[0.04] p-4"
        >
          <p className="eyebrow text-accent">Local data</p>
          <h2 id="backup-reminder-title" className="mt-1 font-display text-xl text-ink">
            Protect your workout history
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-deep">
            Your log stays in this browser on this device. Keep a full JSON backup before clearing
            browser data or moving devices. This download includes local app data and is separate
            from the report text or share card.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void exportBackup()}
              disabled={backupExporting}
              className="rounded-card bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-40"
            >
              {backupExporting ? 'Exporting backup...' : 'Export full backup'}
            </button>
            <Link to="/settings" className="text-xs font-medium text-muted hover:text-ink">
              Backup settings
            </Link>
            {backupStatus && <span className="text-xs text-muted-deep" aria-live="polite">{backupStatus}</span>}
          </div>
        </section>
      )}

      <div className="flex flex-col gap-3">
        {blocks.map(({ we, exercise, sets }) => (
          <div key={we.id} className="ol-card p-3">
            <Link
              to={`/exercise/${we.exerciseId}/history`}
              className="text-sm font-semibold text-ink"
            >
              {exercise?.name ?? we.exerciseId}
            </Link>
            {(we.selectionReasons ?? []).length > 0 && (
              <details className="mt-2 rounded-lg bg-base-deep px-2.5 py-2">
                <summary className="cursor-pointer text-[11px] font-semibold uppercase text-accent">
                  Why this exercise?
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted-deep">
                  {(we.selectionReasons ?? []).map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              </details>
            )}
            <div className="mt-2 flex flex-col gap-1">
              {sets.map((s, i) => (
                <div key={s.id} className="flex items-center gap-3 text-sm">
                  <span className={`w-5 text-xs ${s.isWarmup ? 'text-brand' : 'text-muted-deep'}`}>
                    {s.isWarmup ? 'W' : i + 1}
                  </span>
                  <span className="text-muted">
                    {s.durationS != null
                      ? `${formatActivityDuration(s.durationS)} timed`
                      : `${s.reps ?? '-'} reps${s.partialReps != null ? ` +${s.partialReps} partial` : ''}${
                          s.weightKg != null && s.weightKg > 0
                            ? ` x ${Number(kgToDisplay(s.weightKg, settings.units).toFixed(1))} ${settings.units}`
                            : ''
                        }`}
                    {effectiveSetType(s) !== 'normal' && effectiveSetType(s) !== 'warmup' && s.durationS == null
                      ? ` · ${SET_TYPE_LABELS[effectiveSetType(s)]}`
                      : ''}
                    {s.distanceM != null ? ` · ${s.distanceM} m` : ''}
                    {s.incline != null ? ` · ${s.incline}%` : ''}
                    {s.resistance != null ? ` · resistance ${s.resistance}` : ''}
                    {s.multiplier !== 1 ? ` (x${s.multiplier})` : ''}
                  </span>
                  {s.note && <span className="min-w-0 break-words text-xs italic text-muted-deep">Note: {s.note}</span>}
                  {!s.isWarmup && effectiveLoad(s) > 0 && (
                    <span className="ml-auto text-xs text-muted-deep">
                      {formatWeight(effectiveLoad(s), settings.units, 0)}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <ExerciseFeedbackControl exerciseId={we.exerciseId} compact />
          </div>
        ))}
      </div>
    </div>
  )
}
