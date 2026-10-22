import { useEffect, useState } from 'react'
import { Clipboard } from '@capacitor/clipboard'
import { saveExportText, saveExportBlob, shareText } from '../../lib/saveExport'
import { isNativeApp } from '../../lib/platform'
import { plural } from '../../lib/plural'
import { useLiveQuery } from 'dexie-react-hooks'
import { liveQuery } from 'dexie'
import { Link, useNavigate, useParams } from 'react-router'
import { db } from '../../db/db'
import { getExercise } from '../../db/content'
import {
  exportHypertrophyOSBackup,
  saveWorkoutAsTemplate,
  setSegmentsBySet,
} from '../../db/operations'
import { reportError } from '../../ui/errors'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import { useSettings } from '../../ui/hooks'
import { localDayKey } from '../../lib/date'
import { effectiveLoad, totalVolumeKg } from '../../lib/volume'
import { formatWeight, kgToDisplay } from '../../lib/units'
import { formatActivityDuration } from '../../lib/activity'
import { effectiveSetType, SET_TYPE_LABELS } from '../../lib/setType'
import { filterSetsAt, workoutReportAsOf } from '../../lib/historyTime'
import {
  buildPlannedWorkoutReport,
  buildEnhancedWorkoutReport,
  enhancedReportToText,
  type EnhancedWorkoutReport,
} from '../../lib/workoutReport'
import { buildWorkoutCardSvg, WORKOUT_CARD_DIMENSIONS } from '../../lib/workoutCard'
import { estimateCalories, workoutDurationMin, setsContainTimedActivity } from '../../engines/calories'
import WorkoutReportSections from './WorkoutReportSections'
import ExerciseFeedbackControl from '../library/ExerciseFeedbackControl'
import type { WorkoutExercise } from '../../types'
import { Button } from '../../ui'

type CardFormat = 'svg' | 'png'

const PROGRESSION_LABELS: Record<NonNullable<WorkoutExercise['progressionAction']>, string> = {
  add_reps: 'Add reps',
  increase_weight: 'Increase load',
  hold: 'Hold',
  deload: 'Deload',
  blocked: 'Blocked',
}

function cardFileName(workoutName: string, format: CardFormat = 'svg'): string {
  const slug = workoutName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'workout'}-card.${format}`
}



function svgToPngBlob(svg: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    let sourceUrl: string | null = null
    const releaseSource = () => {
      if (sourceUrl != null && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(sourceUrl)
        sourceUrl = null
      }
    }
    const fail = (error: unknown) => {
      releaseSource()
      reject(error instanceof Error ? error : new Error(String(error)))
    }

    try {
      if (typeof Image !== 'function') throw new Error('PNG export is unavailable in this browser.')
      sourceUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
      const image = new Image()
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = WORKOUT_CARD_DIMENSIONS.width
          canvas.height = WORKOUT_CARD_DIMENSIONS.height
          const context = canvas.getContext('2d')
          if (!context) throw new Error('PNG export is unavailable in this browser.')
          if (typeof canvas.toBlob !== 'function') throw new Error('PNG export is unavailable in this browser.')
          context.drawImage(image, 0, 0)
          canvas.toBlob((blob) => {
            releaseSource()
            if (blob == null) {
              reject(new Error('The browser could not rasterize the workout card.'))
            } else {
              resolve(blob)
            }
          }, 'image/png')
        } catch (error) {
          fail(error)
        }
      }
      image.onerror = () => fail(new Error('The browser could not load the workout card for PNG export.'))
      image.src = sourceUrl
    } catch (error) {
      fail(error)
    }
  })
}

export default function WorkoutDetail() {
  const { workoutId } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const native = isNativeApp()
  const [copyStatus, setCopyStatus] = useState<string | null>(null)
  const [shareStatus, setShareStatus] = useState<string | null>(null)
  const [cardStatus, setCardStatus] = useState<string | null>(null)
  const [cardExporting, setCardExporting] = useState(false)
  const [cardFormat, setCardFormat] = useState<CardFormat | null>(null)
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
    const reportAt = workoutReportAsOf(workout, Date.now())
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
    const blocks = []
    for (const we of wes) {
      const queriedSets = await db.exerciseSets.where('workoutExerciseId').equals(we.id).sortBy('setIndex')
      const sets = filterSetsAt(queriedSets, reportAt)
      blocks.push({ we, exercise: getExercise(we.exerciseId), sets })
    }
    const segmentsBySet = await setSegmentsBySet(
      blocks.flatMap((block) => block.sets.map((set) => set.id)),
    )
    return { workout, blocks, segmentsBySet }
  }, [workoutId])

  const reportWorkoutId = data?.workout?.id
  const reportCompletedAt = data?.workout?.completedAt

  useEffect(() => {
    if (!reportWorkoutId || reportCompletedAt == null) {
      // oxlint-disable-next-line react/set-state-in-effect -- clears the async report load when the workout disappears
      setEnhancedReport(null)
      setReportLoading(false)
      setReportStatus(null)
      return
    }

    let cancelled = false
    setReportLoading(true)
    setReportStatus(null)
    const subscription = liveQuery(() => buildEnhancedWorkoutReport(reportWorkoutId)).subscribe({
      next: (report) => {
        if (cancelled) return
        setEnhancedReport(report ?? null)
        setReportLoading(false)
      },
      error: (err) => {
        if (cancelled) return
        reportError(err, 'Could not build workout report')
        setEnhancedReport(null)
        setReportStatus('Report unavailable. Your workout details remain available below; try again from this page.')
        setReportLoading(false)
      },
    })

    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [reportWorkoutId, reportCompletedAt])

  if (data === undefined) return <LoadingState label="Loading workout details" />
  if (data === null) {
    return (
      <EmptyState
        title="Workout not found"
        description="This workout is no longer available on this device. Return to your history to choose another one."
        action={(
          <Button
            size="sm"
            type="button"
            onClick={() => navigate('/log')}>
            Open history
          </Button>
        )}
      />
    )
  }

  const { workout, blocks, segmentsBySet } = data
  const reportAt = workoutReportAsOf(workout, Date.now())
  const generationReasons = workout.generationReasons ?? []
  const allSets = blocks.flatMap((b) => b.sets)
  const hasTimedActivity = setsContainTimedActivity(allSets)
  const volume = totalVolumeKg(allSets, segmentsBySet, reportAt)
  const completedExerciseCount = new Set(
    allSets
      .filter((set) => !set.isWarmup && set.setType !== 'warmup')
      .map((set) => set.workoutExerciseId),
  ).size
  const durationMin = workoutDurationMin(workout.startedAt, workout.completedAt)
  const calories = estimateCalories(allSets, settings.bodyweightKg, durationMin)

  async function reportText(): Promise<string> {
    if (workout.completedAt != null) {
      const report = await buildEnhancedWorkoutReport(workout.id)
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
    let textReport: string
    try {
      textReport = await reportText()
    } catch (err) {
      reportError(err, 'Could not prepare workout report', { label: 'Retry', onClick: () => void copyReport() })
      setCopyStatus('Report copy failed. Your workout and report data are safe; try again.')
      return
    }

    try {
      if (native) {
        await Clipboard.write({ string: textReport })
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(textReport)
      } else {
        setCopyStatus('Copy unavailable. Your workout is safe; use Share or export the card.')
        return
      }
      setCopyStatus('Copied')
    } catch (err) {
      reportError(err, 'Could not copy workout report', { label: 'Retry', onClick: () => void copyReport() })
      setCopyStatus('Report copy failed. Your workout and report data are safe; try again.')
    }
  }

  async function shareReport() {
    try {
      const textReport = await reportText()
      if (native) {
        const result = await shareText(`${workout.name} report`, textReport)
        setShareStatus(result === 'completed' ? 'Shared' : 'Share canceled')
        return
      }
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
        setShareStatus('Share unavailable. Your workout is safe; use Copy or export the card.')
      }
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'name' in err && err.name === 'AbortError') {
        setShareStatus('Share canceled')
        return
      }
      reportError(err, 'Could not share workout report', { label: 'Retry', onClick: () => void shareReport() })
      setShareStatus('Report sharing failed. Your workout and report data are safe; try again.')
    }
  }

  async function exportCard(format: CardFormat) {
    if (cardExporting) return
    setCardExporting(true)
    setCardFormat(format)
    setCardStatus(null)
    try {
      if (typeof URL.createObjectURL !== 'function') {
        throw new Error('Card downloads are unavailable in this browser.')
      }
      const svg = buildWorkoutCardSvg({
        workoutName: workout.name,
        completedLabel: workout.completedAt ? new Date(workout.completedAt).toLocaleDateString() : '',
        completedExerciseCount,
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
            durationS: set.durationS,
            setType: set.setType,
            rir: set.rir,
            hitFailure: set.hitFailure,
          })),
        })),
      })
      if (format === 'png') {
        const exportResult = await saveExportBlob(cardFileName(workout.name, 'png'), await svgToPngBlob(svg))
        setCardStatus(exportResult === 'completed'
          ? native ? 'PNG card exported' : 'PNG card downloaded'
          : 'Export canceled. No file was shared.')
      } else {
        const exportResult = await saveExportBlob(cardFileName(workout.name), new Blob([svg], { type: 'image/svg+xml' }))
        setCardStatus(exportResult === 'completed'
          ? native ? 'Card exported' : 'Card downloaded'
          : 'Export canceled. No file was shared.')
      }
    } catch (err) {
      reportError(
        err,
        format === 'png' ? 'Could not export PNG workout card' : 'Could not export workout card',
        { label: 'Retry', onClick: () => void exportCard(format) },
      )
      setCardStatus(format === 'png'
        ? 'PNG card export failed. Your workout and logged sets are safe; try again.'
        : 'Card export failed. Your workout and logged sets are safe; try again.')
    } finally {
      setCardExporting(false)
      setCardFormat(null)
    }
  }

  async function saveTemplate() {
    if (savingTemplate) return // double-tap guard: saving is not idempotent
    setSavingTemplate(true)
    try {
      await saveWorkoutAsTemplate(workout.id)
      setTemplateStatus('Saved to templates')
    } catch (err) {
      reportError(err, 'Could not save template', { label: 'Retry', onClick: () => void saveTemplate() })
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
      const day = localDayKey(Date.now())
      const exportResult = await saveExportText(`hypertrophyos-backup-${day}.json`, json, 'application/json')
      setBackupStatus(exportResult === 'completed'
        ? native ? 'Backup share finished. Check where you saved the file.' : 'Backup download started. Check Downloads and verify the file in Settings.'
        : 'Backup export canceled. No file was shared or saved.')
    } catch (err) {
      reportError(err, 'Could not export backup', { label: 'Retry', onClick: () => void exportBackup() })
      setBackupStatus('Backup export failed. Your local data is still on this device; try again.')
    } finally {
      setBackupExporting(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <Button
        variant="ghost"
        size="sm"
        radius="md"
        className="self-start"
        onClick={() => navigate(-1)}
      >
        Back
      </Button>

      <div>
        <h1 className="ol-screen-title text-ink">{workout.name}</h1>
        <p className="text-xs text-muted-deep">
          {workout.completedAt ? new Date(workout.completedAt).toLocaleString() : ''}
        </p>
        <div className="mt-2 flex gap-4 text-xs text-muted">
          <span>{plural(blocks.length, 'exercise')}</span>
          {workout.completedAt != null
            ? <span>{formatWeight(volume, settings.units, 0)} volume</span>
            : <span>{workout.status === 'in_progress' ? 'In-progress prescription' : 'Planned prescription'}</span>}
          {calories > 0 && <span>{calories} kcal</span>}
        </div>
        {generationReasons.length > 0 && (
          <details className="mt-3 rounded-card border border-accent/20 bg-accent/4 px-3 py-2">
            <summary className="cursor-pointer text-sm font-semibold text-ink">Why this workout?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-muted-deep">
              {generationReasons.map((reason) => <li key={reason}>{reason}</li>)}
            </ul>
          </details>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            radius="card"
            onClick={() => navigate(`/workout/${workout.id}`)}
          >
            Edit workout
          </Button>
          <Button
            variant="outline" radius="card" size="sm"
            onClick={copyReport}>
            Copy report
          </Button>
          <Button
            variant="outline" radius="card" size="sm"
            onClick={shareReport}>
            Share report
          </Button>
          <Button
            variant="outline" radius="card" size="sm"
            onClick={() => void exportCard('svg')}
            disabled={cardExporting || blocks.length === 0 || workout.completedAt == null}>
            {cardExporting && cardFormat === 'svg' ? 'Building card...' : 'Export card'}
          </Button>
          <Button
            variant="outline" radius="card" size="sm"
            onClick={() => void exportCard('png')}
            disabled={cardExporting || blocks.length === 0 || workout.completedAt == null}>
            {cardExporting && cardFormat === 'png' ? 'Building PNG...' : 'Export PNG'}
          </Button>
          <Button
            variant="outline" radius="card" size="sm"
            onClick={saveTemplate}
            disabled={savingTemplate || blocks.length === 0}>
            {savingTemplate ? 'Saving...' : 'Save as template'}
          </Button>
          {copyStatus && <span className="text-xs text-muted-deep">{copyStatus}</span>}
          {shareStatus && <span className="text-xs text-muted-deep">{shareStatus}</span>}
          {cardStatus && <span className="text-xs text-muted-deep">{cardStatus}</span>}
          {templateStatus && <span className="text-xs text-muted-deep">{templateStatus}</span>}
        </div>
      </div>

      {reportLoading && <LoadingState label="Building workout report" className="border-0 bg-transparent p-0" />}
      {reportStatus && <p className="text-sm text-muted-deep">{reportStatus}</p>}
      {enhancedReport && (
        <WorkoutReportSections report={enhancedReport} hasTimedActivity={hasTimedActivity} />
      )}

      {workout.completedAt != null && (
        <section
          aria-labelledby="backup-reminder-title"
          className="rounded-card border border-accent/25 bg-accent/4 p-4"
        >
          <p className="eyebrow text-accent">Local data</p>
          <h2 id="backup-reminder-title" className="ol-card-title mt-1 text-ink">
            Protect your workout history
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-deep">
            {native
              ? 'Your log stays in this app on this iPhone. Keep a full JSON backup before deleting the app or moving devices.'
              : 'Your log stays in this browser on this device. Keep a full JSON backup before clearing browser data or moving devices.'}
            {' '}This export includes local app data and is separate from the report text or share card.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              radius="card" size="sm"
              type="button"
              onClick={() => void exportBackup()}
              disabled={backupExporting}>
              {backupExporting ? 'Exporting backup...' : 'Export full backup'}
            </Button>
            <Link to="/settings" className="inline-flex min-h-11 items-center text-xs font-medium text-muted hover:text-ink">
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
              className="flex min-h-11 items-center text-sm font-semibold text-ink"
            >
              {exercise?.name ?? we.exerciseId}
            </Link>
            {((we.progressionReasons ?? []).length > 0 || we.progressionAction != null) && (
              <div className="mt-2 rounded-lg bg-base-deep px-2.5 py-2">
                <p className="text-eyebrow font-semibold uppercase text-accent">
                  {we.progressionAction ? PROGRESSION_LABELS[we.progressionAction] : 'Recommendation'}
                </p>
                {(we.progressionReasons ?? []).length > 0 && (
                  <p className="mt-0.5 text-xs leading-5 text-muted-deep">
                    {(we.progressionReasons ?? []).join(' ')}
                  </p>
                )}
              </div>
            )}
            {(we.selectionReasons ?? []).length > 0 && (
              <details className="mt-2 rounded-lg bg-base-deep px-2.5 py-2">
                <summary className="cursor-pointer text-eyebrow font-semibold uppercase text-accent">
                  Why this exercise?
                </summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5 text-muted-deep">
                  {(we.selectionReasons ?? []).map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              </details>
            )}
            <div className="mt-2 flex flex-col gap-1">
              {sets.map((s, i) => {
                const note = s.note?.trim()
                const load = s.isWarmup
                  ? 0
                  : effectiveLoad(s, segmentsBySet.get(s.id) ?? [], reportAt)
                return (
                  <div
                    key={s.id}
                    className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm"
                  >
                    <span className={`text-xs ${s.isWarmup ? 'text-brand' : 'text-muted-deep'}`}>
                      {s.isWarmup ? 'W' : i + 1}
                    </span>
                    <span className="min-w-0 text-muted">
                      {s.durationS != null
                        ? `${formatActivityDuration(s.durationS)} timed`
                        : `${s.reps ?? '—'} reps${s.partialReps != null ? ` +${s.partialReps} partial` : ''}${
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
                    {load > 0 && (
                      <span className="justify-self-end text-xs text-muted-deep">
                        {formatWeight(load, settings.units, 0)}
                      </span>
                    )}
                    {note && (
                      <span className="col-span-2 col-start-2 min-w-0 whitespace-pre-wrap wrap-break-word text-xs italic text-muted-deep">
                        Note: {note}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
            <ExerciseFeedbackControl
              exerciseId={we.exerciseId}
              exerciseName={exercise?.name ?? we.exerciseId}
              compact
            />
          </div>
        ))}
      </div>
    </div>
  )
}
