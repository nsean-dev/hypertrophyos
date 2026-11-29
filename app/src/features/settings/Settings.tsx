import { useEffect, useMemo, useRef, useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { Link } from 'react-router'
import { isNativeApp } from '../../lib/platform'
import { appleHealthAvailable, connectAppleHealth } from '../../lib/appleHealth'
import { saveExportText } from '../../lib/saveExport'
import { eraseLocalUserData, updatePlanConfig, updateSettings } from '../../db/db'
import {
  importWorkoutCsv,
  importExternalWorkoutCsv,
  exportWorkoutsCsv,
  exportHypertrophyOSBackup,
  parseHypertrophyOSBackupJson,
  restoreHypertrophyOSBackup,
  clearImportedWorkouts,
  type ImportResult,
} from '../../db/operations'
import { usePlanConfig, useSettings } from '../../ui/hooks'
import { EXERCISES, getExercise, normalizeSearchText } from '../../db/content'
import { localDayKey } from '../../lib/date'
import { parseNonNegative } from '../../lib/num'
import { displayToKg, kgToDisplay } from '../../lib/units'
import { matchingBarbellPreset, standardBarbellEquipmentKg } from '../../lib/plates'
import { clearCachedExerciseImages } from '../../lib/offlineImages'
import { EXERCISE_PHOTOS_AVAILABLE } from '../../lib/exercisePhotos'
import {
  inspectStorageEstimate,
  inspectStoragePersistence,
  requestStoragePersistence,
  STORAGE_WARNING_PERCENT,
  type StorageEstimateStatus,
  type StoragePersistenceStatus,
} from '../../ui/storagePersistence'
import { buildSampleWorkoutCsv } from '../../data/sampleWorkoutExport'
import {
  applyExternalExerciseMatches,
  previewExternalWorkoutCsv,
  type ExternalWorkoutPreview,
  type StrongWeightUnit,
} from '../../lib/externalWorkoutCsv'
import { formatErrorMessage, reportError, surface, type ErrorAction } from '../../ui/errors'
import {
  getPwaInstallState,
  promptPwaInstall,
  subscribePwaInstall,
  type PwaInstallState,
} from '../../ui/pwaInstall'
import type { Units } from '../../types'
import { Button } from '../../ui'
import { HEALTH_DISCLAIMER } from '../../lib/healthDisclaimer'
import { plural } from '../../lib/plural'

const MAX_VISIBLE_UNMATCHED_EXERCISES = 50

export default function Settings({
  onLocalDataErased = () => window.location.reload(),
}: { onLocalDataErased?: () => void } = {}) {
  const settings = useSettings()
  const native = isNativeApp()
  const fileRef = useRef<HTMLInputElement>(null)
  const externalFileRef = useRef<HTMLInputElement>(null)
  const backupFileRef = useRef<HTMLInputElement>(null)
  const backupCheckFileRef = useRef<HTMLInputElement>(null)
  const csvTriggerRef = useRef<HTMLButtonElement>(null)
  const externalTriggerRef = useRef<HTMLButtonElement>(null)
  const backupTriggerRef = useRef<HTMLButtonElement>(null)
  const backupCheckTriggerRef = useRef<HTMLButtonElement>(null)
  const erasePendingRef = useRef(false)
  const [importing, setImporting] = useState(false)
  const [externalImporting, setExternalImporting] = useState(false)
  const [externalFocusRequest, setExternalFocusRequest] = useState(0)
  // Strong exports often carry no unit; start from the lifter's own unit, the likeliest match.
  const [strongWeightUnit, setStrongWeightUnit] = useState<StrongWeightUnit>(settings.units)
  const [externalPending, setExternalPending] = useState<{ text: string; preview: ExternalWorkoutPreview } | null>(null)
  const [externalMatches, setExternalMatches] = useState<Map<string, string>>(() => new Map())
  const [matchingName, setMatchingName] = useState<string | null>(null)
  const [matchQuery, setMatchQuery] = useState('')
  const [unmatchedQuery, setUnmatchedQuery] = useState('')
  const [externalMessage, setExternalMessage] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [checkingBackup, setCheckingBackup] = useState(false)
  const [backupCheckMessage, setBackupCheckMessage] = useState<string | null>(null)
  const [importFocusRequest, setImportFocusRequest] = useState(0)
  const [restoreFocusRequest, setRestoreFocusRequest] = useState(0)
  const [backupCheckFocusRequest, setBackupCheckFocusRequest] = useState(0)
  const [clearingOfflinePhotos, setClearingOfflinePhotos] = useState(false)
  const [erasingLocalData, setErasingLocalData] = useState(false)
  const [eraseWaiting, setEraseWaiting] = useState(false)
  const [eraseMessage, setEraseMessage] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [offlinePhotoMessage, setOfflinePhotoMessage] = useState<string | null>(null)
  const [storageStatus, setStorageStatus] = useState<StoragePersistenceStatus | 'checking'>('checking')
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateStatus | 'checking'>('checking')
  const bodyweightDisplay = Number(kgToDisplay(settings.bodyweightKg, settings.units).toFixed(1))
  const plan = usePlanConfig()
  // Offer to swap only a standard setup for the other unit's standard setup; custom plates are left alone.
  const barbellPreset = matchingBarbellPreset(plan)
  const barbellUnitMismatch = barbellPreset != null && barbellPreset !== settings.units
  const externalPreview = useMemo(
    () => externalPending ? applyExternalExerciseMatches(externalPending.preview, externalMatches) : null,
    [externalPending, externalMatches],
  )
  const filteredUnmatchedExercises = useMemo(() => {
    const names = externalPreview?.unmatchedExercises ?? []
    if (names.length <= MAX_VISIBLE_UNMATCHED_EXERCISES) return names
    const query = normalizeSearchText(unmatchedQuery)
    return query ? names.filter((name) => normalizeSearchText(name).includes(query)) : names
  }, [externalPreview, unmatchedQuery])
  const matchCandidates = useMemo(() => {
    const query = normalizeSearchText(matchQuery)
    if (query.length < 2) return []
    const terms = query.split(' ')
    return EXERCISES.filter((exercise) => terms.every((term) => normalizeSearchText(exercise.name).includes(term)))
      .sort((a, b) => Number(normalizeSearchText(b.name).startsWith(query)) - Number(normalizeSearchText(a.name).startsWith(query)) || a.name.localeCompare(b.name))
      .slice(0, 12)
  }, [matchQuery])

  useEffect(() => {
    let mounted = true
    void Promise.all([inspectStoragePersistence(), inspectStorageEstimate()]).then(([status, estimate]) => {
      if (mounted) {
        setStorageStatus(status)
        setStorageEstimate(estimate)
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (importing || importFocusRequest === 0) return
    csvTriggerRef.current?.focus()
  }, [importFocusRequest, importing])

  useEffect(() => {
    if (externalImporting || externalFocusRequest === 0) return
    externalTriggerRef.current?.focus()
  }, [externalFocusRequest, externalImporting])

  useEffect(() => {
    if (restoring || restoreFocusRequest === 0) return
    backupTriggerRef.current?.focus()
  }, [restoreFocusRequest, restoring])

  useEffect(() => {
    if (checkingBackup || backupCheckFocusRequest === 0) return
    backupCheckTriggerRef.current?.focus()
  }, [backupCheckFocusRequest, checkingBackup])

  function fail(context: string, err: unknown, action?: ErrorAction) {
    setResult(null)
    setMessage(formatErrorMessage(err, context, action))
    reportError(err, context, action)
  }

  async function runImport(text: string) {
    setImporting(true)
    setResult(null)
    setMessage(null)
    try {
      const res = await importWorkoutCsv(text)
      setResult(res)
    } catch (err) {
      fail('Import failed', err, { label: 'Retry', onClick: () => void runImport(text) })
    } finally {
      setImporting(false)
    }
  }

  async function importFile(file: File) {
    try {
      await runImport(await file.text())
    } catch (err) {
      fail('Could not read file', err, { label: 'Retry', onClick: () => void importFile(file) })
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      await importFile(file)
    } finally {
      input.value = '' // always reset so the same file can be re-selected
      setImportFocusRequest((request) => request + 1)
    }
  }

  async function onExternalFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    setExternalPending(null)
    setExternalMatches(new Map())
    setMatchingName(null)
    setMatchQuery('')
    setUnmatchedQuery('')
    setExternalMessage(null)
    setResult(null)
    setMessage(null)
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('CSV exceeds the 20 MB import limit.')
      const text = await file.text()
      setExternalPending({ text, preview: previewExternalWorkoutCsv(text, strongWeightUnit) })
    } catch (err) {
      setExternalMessage(formatErrorMessage(err, 'Could not preview workout CSV'))
      reportError(err, 'Could not preview workout CSV')
    } finally {
      input.value = ''
      setExternalFocusRequest((request) => request + 1)
    }
  }

  function changeStrongWeightUnit(unit: StrongWeightUnit) {
    setStrongWeightUnit(unit)
    if (!externalPending) return
    try {
      setExternalPending({ text: externalPending.text, preview: previewExternalWorkoutCsv(externalPending.text, unit) })
      setExternalMessage(null)
    } catch (err) {
      setExternalPending(null)
      setExternalMessage(formatErrorMessage(err, 'Could not preview workout CSV'))
    }
  }

  async function confirmExternalImport() {
    if (!externalPending || !externalPreview || externalImporting || externalPreview.matchedSets === 0) return
    setExternalImporting(true)
    setExternalMessage(null)
    try {
      const imported = await importExternalWorkoutCsv(externalPending.text, strongWeightUnit, externalMatches)
      setExternalPending(null)
      setExternalMatches(new Map())
      setResult(imported)
      setMessage(null)
    } catch (err) {
      setExternalMessage(formatErrorMessage(err, 'Import failed'))
      reportError(err, 'Import failed')
    } finally {
      setExternalImporting(false)
    }
  }

  function selectExternalExercise(sourceName: string, exerciseId: string) {
    setExternalMatches((current) => new Map(current).set(sourceName, exerciseId))
    setMatchingName(null)
    setMatchQuery('')
  }

  function removeExternalExerciseMatch(sourceName: string) {
    setExternalMatches((current) => {
      const next = new Map(current)
      next.delete(sourceName)
      return next
    })
  }

  async function restoreBackup(text: string) {
    setRestoring(true)
    setResult(null)
    setMessage(null)
    try {
      const restored = await restoreHypertrophyOSBackup(text)
      setMessage(
        `Restored ${plural(restored.setsRestored, 'set')} with ${plural(restored.setSegmentsRestored, 'grouped bout')}, ` +
          `${plural(restored.workoutsRestored, 'workout')}, ` +
          `${plural(restored.programsRestored, 'program')}, ${plural(restored.templatesRestored, 'template')}, ` +
          `${plural(restored.programCycleOverridesRestored, 'current-cycle override')}, ` +
          `${plural(restored.customExercisesRestored, 'custom exercise')}, ` +
          `${plural(restored.exerciseFeedbackRestored, 'exercise feedback record')}, ` +
          `${plural(restored.gymProfilesRestored, 'gym profile')}, ` +
          `${plural(restored.bodyMetricsRestored, 'body snapshot')}, and ${plural(restored.progressPhotosRestored, 'photo')}.`,
      )
    } catch (err) {
      fail('Restore failed', err, { label: 'Retry', onClick: () => void restoreBackup(text) })
    } finally {
      setRestoring(false)
    }
  }

  async function restoreBackupFile(file: File) {
    try {
      await restoreBackup(await file.text())
    } catch (err) {
      fail('Restore failed', err, { label: 'Retry', onClick: () => void restoreBackupFile(file) })
    }
  }

  async function onBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    const ok = confirm(
      'Restore this backup? It will replace local workout logs (including sets and grouped bouts), saved workout templates, programs and current-cycle changes, custom exercises, settings and plan, exercise feedback, body measurements and photos, and gym profiles and equipment on this device.',
    )
    if (!ok) {
      input.value = ''
      queueMicrotask(() => backupTriggerRef.current?.focus())
      setRestoreFocusRequest((request) => request + 1)
      return
    }
    try {
      await restoreBackupFile(file)
    } finally {
      input.value = ''
      setRestoreFocusRequest((request) => request + 1)
    }
  }

  async function onBackupCheckFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    setCheckingBackup(true)
    setBackupCheckMessage(null)
    try {
      const backup = parseHypertrophyOSBackupJson(await file.text())
      setBackupCheckMessage(
        `Backup file passed restore checks (${new Date(backup.exportedAt).toLocaleString()}): ` +
          `${plural(backup.data.workouts.length, 'workout')}, ` +
          `${plural(backup.data.exerciseSets.length, 'set')}, and ` +
          `${plural(backup.data.progressPhotos.length, 'photo')}. No data was changed.`,
      )
    } catch {
      setBackupCheckMessage('This file did not pass backup checks. Choose a complete HypertrophyOS JSON backup. No data was changed.')
    } finally {
      input.value = ''
      setCheckingBackup(false)
      setBackupCheckFocusRequest((request) => request + 1)
    }
  }

  async function loadSample() {
    // Sample rows are real imported workouts: one stray tap would feed recovery, targets, and PRs.
    if (!confirm(
      'Add the sample workouts to your history? They count toward recovery, targets, and records like real workouts. You can remove them later with Clear imported workouts.',
    )) return
    try {
      await runImport(buildSampleWorkoutCsv())
    } catch (err) {
      fail('Could not load sample', err, { label: 'Retry', onClick: () => void loadSample() })
    }
  }

  async function doExport() {
    try {
      const csv = await exportWorkoutsCsv()
      await saveExportText('hypertrophyos-workouts.csv', csv, 'text/csv')
    } catch (err) {
      fail('Could not export workout CSV', err, { label: 'Retry', onClick: () => void doExport() })
    }
  }

  async function doBackup() {
    setBackupCheckMessage(null)
    try {
      const json = await exportHypertrophyOSBackup()
      const day = localDayKey(Date.now())
      const exportResult = await saveExportText(`hypertrophyos-backup-${day}.json`, json, 'application/json')
      setResult(null)
      setMessage(exportResult === 'completed'
        ? native
          ? 'Backup share finished. Check where you saved the file.'
          : 'Backup download started. Check Downloads, then verify the file below.'
        : 'Backup export canceled. No file was shared or saved.')
    } catch (err) {
      fail('Could not export backup', err, { label: 'Retry', onClick: () => void doBackup() })
    }
  }

  async function clearImported() {
    if (!confirm('Remove all imported workouts?')) return
    try {
      const n = await clearImportedWorkouts()
      setResult(null)
      setMessage(`Removed ${n} imported workouts.`)
    } catch (err) {
      fail('Could not clear imported workouts', err, { label: 'Retry', onClick: () => void clearImported() })
    }
  }

  async function clearOfflinePhotos() {
    if (
      !confirm(
        'Clear saved exercise photos? This removes only cached photos and does not affect workouts or backups.',
      )
    ) {
      return
    }

    setClearingOfflinePhotos(true)
    setOfflinePhotoMessage(null)
    try {
      const cleared = await clearCachedExerciseImages()
      setOfflinePhotoMessage(
        cleared.unsupported
          ? 'Offline photo storage is not available in this browser.'
          : `Cleared ${cleared.removed} saved exercise photo${cleared.removed === 1 ? '' : 's'}.`,
      )
    } catch (err) {
      const action = { label: 'Retry', onClick: () => void clearOfflinePhotos() }
      setOfflinePhotoMessage(formatErrorMessage(err, 'Could not clear saved exercise photos', action))
      reportError(err, 'Could not clear saved exercise photos', action)
    } finally {
      setClearingOfflinePhotos(false)
    }
  }

  async function eraseLocalData() {
    if (erasePendingRef.current) return
    const storageLocation = native ? 'the HypertrophyOS app on this iPhone' : 'this browser'
    const confirmationFollowUp = native
      ? ''
      : ' Close other HypertrophyOS tabs first.'
    const unaffectedResources = native
      ? 'Other devices, downloaded backups, host logs, and the app’s bundled files are not deleted.'
      : 'Other devices, downloaded backups, host logs, and cached public app assets are not deleted.'
    if (!confirm(
      `Erase all locally stored HypertrophyOS data from ${storageLocation}, including workouts and sets, plans, saved programs and templates, gym profiles and equipment, exercise feedback, settings, custom exercises, body measurements, and progress photos?${confirmationFollowUp} This cannot be undone without a downloaded backup. ${unaffectedResources}`,
    )) return

    erasePendingRef.current = true
    setErasingLocalData(true)
    setEraseWaiting(false)
    setEraseMessage(null)
    // IndexedDB deletion can remain pending, not reject, while another tab keeps the database
    // open. Give an actionable status without pretending that a timeout cancelled the deletion.
    const waitWarning = window.setTimeout(() => setEraseWaiting(true), 10_000)
    try {
      await eraseLocalUserData()
    } catch (err) {
      reportError(err, 'Could not erase local data')
      setEraseMessage(native
        ? 'Could not finish erasing app data. Restart HypertrophyOS, then retry.'
        : 'Could not finish erasing local data. Close other HypertrophyOS tabs, check this browser’s data, and retry or clear this site’s data in browser settings.')
      setEraseWaiting(false)
      erasePendingRef.current = false
      setErasingLocalData(false)
      return
    } finally {
      window.clearTimeout(waitWarning)
    }
    onLocalDataErased()
  }

  async function protectLocalData() {
    setStorageStatus('checking')
    setStorageStatus(await requestStoragePersistence())
    void refreshStorageEstimate()
  }

  async function refreshStorageEstimate() {
    setStorageEstimate('checking')
    setStorageEstimate(await inspectStorageEstimate())
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-5">
      <h1 className="ol-screen-title text-ink">Settings</h1>

      <section className="flex flex-col gap-3">
        <h2 className="ol-card-title text-muted">Preferences</h2>

        <Row label="Units">
          <div className="flex overflow-hidden rounded-lg border border-ink/10">
            {(['lb', 'kg'] as Units[]).map((u) => (
              <Button
                key={u}
                variant={settings.units === u ? 'primary' : 'ghost'}
                size="md"
                radius="md"
                type="button"
                aria-pressed={settings.units === u}
                onClick={() => surface(
                  updateSettings({ units: u }),
                  'Could not save setting',
                  () => updateSettings({ units: u }),
                )}
              >
                {u === 'kg' ? 'Kilograms' : 'Pounds'}
              </Button>
            ))}
          </div>
        </Row>
        {barbellUnitMismatch && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-accent/30 bg-focus px-3 py-2.5">
            <p className="min-w-48 flex-1 text-xs leading-5 text-muted">
              You log in {settings.units === 'kg' ? 'kilograms' : 'pounds'}, but your barbell is set up with standard{' '}
              {barbellPreset === 'kg' ? 'kilogram' : 'pound'} plates, so suggested loads land on
              {settings.units === 'kg' ? ' odd kilogram' : ' odd pound'} numbers.
            </p>
            <Button
              size="sm"
              radius="lg"
              type="button"
              onClick={() => {
                const patch = { activeGymProfileId: null, ...standardBarbellEquipmentKg(settings.units) }
                void surface(updatePlanConfig(patch), 'Could not save plan', () => updatePlanConfig(patch))
              }}
            >
              Use standard {settings.units === 'kg' ? 'kg' : 'lb'} plates
            </Button>
          </div>
        )}

        <Row label="Default rest (seconds)">
          <input
            type="number"
            inputMode="decimal"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label="Default rest (seconds)"
            min={0}
            max={3600}
            step={5}
            defaultValue={settings.defaultRestSeconds}
            onBlur={(e) => {
              const defaultRestSeconds = parseNonNegative(e.target.value) ?? 0
              void surface(
                updateSettings({ defaultRestSeconds }),
                'Could not save setting',
                () => updateSettings({ defaultRestSeconds }),
              )
            }}
            className="w-24 rounded-lg border border-ink/10 bg-base-deep px-2 py-1.5 text-right text-sm text-ink"
          />
        </Row>

        <Row label="Haptic feedback">
          <Button
            variant={settings.hapticsEnabled !== false ? 'primary' : 'secondary'}
            size="md"
            radius="md"
            type="button"
            aria-label="Haptic feedback"
            aria-pressed={settings.hapticsEnabled !== false}
            onClick={() => {
              const hapticsEnabled = settings.hapticsEnabled === false
              void surface(
                updateSettings({ hapticsEnabled }),
                'Could not save setting',
                () => updateSettings({ hapticsEnabled }),
              )
            }}
          >
            {settings.hapticsEnabled !== false ? 'On' : 'Off'}
          </Button>
        </Row>
        <p className="-mt-2 text-xs leading-5 text-muted-deep">
          Vibrate when a set is saved or the rest timer completes. Timer sounds and notifications are separate.
        </p>

        <AppleHealthSetting enabled={settings.appleHealthEnabled === true} />

        <Row label={`Bodyweight (${settings.units === 'kg' ? 'kilograms' : 'pounds'})`}>
          <input
            key={settings.units}
            type="number"
            inputMode="decimal"
            enterKeyHint="done"
            onKeyDown={dismissNumericKeyboardOnEnter}
            aria-label={`Bodyweight (${settings.units === 'kg' ? 'kilograms' : 'pounds'})`}
            min={0}
            max={settings.units === 'kg' ? 1000 : 2205}
            step={0.5}
            defaultValue={bodyweightDisplay}
            onBlur={(e) => {
              const value = parseNonNegative(e.target.value) ?? 0
              void surface(
                updateSettings({ bodyweightKg: displayToKg(value, settings.units) }),
                'Could not save setting',
                () => updateSettings({ bodyweightKg: displayToKg(value, settings.units) }),
              )
            }}
            className="w-24 rounded-lg border border-ink/10 bg-base-deep px-2 py-1.5 text-right text-sm text-ink"
          />
        </Row>

        <Row label="Setup">
          <Button
            variant="secondary"
            size="sm"
            radius="card"
            type="button"
            onClick={() =>
              surface(
                updateSettings({ onboardingCompletedAt: null }),
                'Could not restart setup',
                () => updateSettings({ onboardingCompletedAt: null }),
              )
            }
          >
            Run again
          </Button>
        </Row>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="ol-card-title text-muted">Data</h2>
        <p className="text-xs text-muted-deep">
          Import your HypertrophyOS workout CSV, or bring over completed workouts from Strong, StrongLifts, Hevy, Fitbod, or FitNotes on iPhone and Android.
          Your existing history stays in place. Export a full backup before a large import.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button
            ref={csvTriggerRef}
            onClick={() => fileRef.current?.click()}
            disabled={importing}>
            {importing ? 'Importing...' : 'Import HypertrophyOS CSV'}
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="card"
            type="button"
            onClick={loadSample}
            disabled={importing}
          >
            Load sample export
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="card"
            type="button"
            onClick={doExport}
          >
            Export CSV
          </Button>
          <Button
            variant="danger"
            size="md"
            radius="card"
            type="button"
            onClick={clearImported}
          >
            Clear imported workouts
          </Button>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} className="hidden" />

        <div className="rounded-card border border-ink/[0.07] bg-surface p-3">
          <p className="text-sm font-medium text-ink">Move history from Strong, StrongLifts, Hevy, Fitbod, or FitNotes</p>
          <p className="mt-1 text-xs leading-5 text-muted-deep">
            Export completed workouts as CSV in the other app, then choose that file here. You can review matches before anything is saved.
          </p>
          <Button
            ref={externalTriggerRef}
            variant="secondary"
            size="md"
            radius="card"
            type="button"
            onClick={() => externalFileRef.current?.click()}
            disabled={externalImporting}
            className="mt-3"
          >
            Choose other app CSV
          </Button>
          <input ref={externalFileRef} type="file" accept=".csv,text/csv" onChange={onExternalFile} className="hidden" />
          {externalPending && externalPreview && (
            <div className="mt-3 space-y-2 text-xs text-muted" aria-live="polite">
              <p>
                {externalPreview.source} export: {plural(externalPreview.sessions.length, 'workout')} and{' '}
                {plural(externalPreview.setsFound, 'set')} found. {plural(externalPreview.matchedSets, 'set')}{' '}
                {externalPreview.matchedSets === 1 ? 'matches' : 'match'} the exercise library.
              </p>
              {externalPreview.needsStrongWeightUnit && (
                <label className="flex items-center gap-2">
                  Weight unit in this Strong CSV
                  <select
                    value={strongWeightUnit}
                    onChange={(event) => changeStrongWeightUnit(event.target.value as StrongWeightUnit)}
                    className="rounded-lg border border-ink/10 bg-base-deep px-2 py-1.5 text-ink"
                  >
                    <option value="kg">kg</option>
                    <option value="lb">lb</option>
                  </select>
                </label>
              )}
              {externalPreview.rowsSkipped > 0 && (
                <p className="text-brand">{plural(externalPreview.rowsSkipped, 'entry')} could not be read and will be skipped.</p>
              )}
              {externalPreview.unmatchedExercises.length > 0 && (
                <div className="rounded-lg border border-ink/10 p-2">
                  <p className="font-medium text-brand">
                    {plural(externalPreview.unmatchedExercises.length, 'exercise name')}{' '}
                    {externalPreview.unmatchedExercises.length === 1 ? 'needs' : 'need'} a match. Sets left unmatched will be skipped.
                  </p>
                  {externalPreview.unmatchedExercises.length > MAX_VISIBLE_UNMATCHED_EXERCISES && (
                    <label className="mt-2 block">
                      Find an unmatched exercise
                      <input type="search" value={unmatchedQuery} onChange={(event) => setUnmatchedQuery(event.target.value)}
                        placeholder="Search names in this file" className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink" />
                    </label>
                  )}
                  <ul className="mt-2 max-h-44 space-y-2 overflow-y-auto text-muted-deep">
                    {filteredUnmatchedExercises.slice(0, MAX_VISIBLE_UNMATCHED_EXERCISES).map((name) => (
                      <li key={name} className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 break-words">{name}</span>
                        <Button variant="secondary" size="sm" radius="card" type="button" aria-label={`Match ${name}`}
                          onClick={() => { setMatchingName(name); setMatchQuery('') }}>
                          Match
                        </Button>
                      </li>
                    ))}
                  </ul>
                  {filteredUnmatchedExercises.length > MAX_VISIBLE_UNMATCHED_EXERCISES && (
                    <p className="mt-2">Showing the first {MAX_VISIBLE_UNMATCHED_EXERCISES} names. Search this file to find another.</p>
                  )}
                  {filteredUnmatchedExercises.length === 0 && <p className="mt-2">No names in this file match that search.</p>}
                  {matchingName && externalPreview.unmatchedExercises.includes(matchingName) && (
                    <div className="mt-3 border-t border-ink/10 pt-3">
                      <p className="font-medium text-ink">Match “{matchingName}” to an exercise</p>
                      <label className="mt-2 block">
                        Search library exercise for {matchingName}
                        <input type="search" value={matchQuery} onChange={(event) => setMatchQuery(event.target.value)}
                          placeholder="Search exercises" className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink" />
                      </label>
                      {normalizeSearchText(matchQuery).length >= 2 && (
                        matchCandidates.length > 0 ? (
                          <ul className="mt-2 max-h-52 space-y-1 overflow-y-auto">
                            {matchCandidates.map((exercise) => (
                              <li key={exercise.id}>
                                <button type="button" className="w-full rounded-lg border border-ink/10 px-3 py-2 text-left text-ink"
                                  onClick={() => selectExternalExercise(matchingName, exercise.id)}>
                                  <span className="block text-sm">{exercise.name}</span>
                                  <span className="block text-xs text-muted-deep">{exercise.equipment ?? exercise.category}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : <p className="mt-2">No library exercises found. Try another search.</p>
                      )}
                      <p className="mt-2">Choose only the same movement. You can add a custom exercise in the <Link to="/library" className="text-accent underline">Library</Link> and preview the file again.</p>
                    </div>
                  )}
                </div>
              )}
              {externalMatches.size > 0 && (
                <div className="rounded-lg border border-ink/10 p-2">
                  <p className="font-medium text-ink">Your exercise matches</p>
                  <ul className="mt-2 space-y-2">
                    {[...externalMatches].map(([name, exerciseId]) => (
                      <li key={name} className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 break-words">{name} → {getExercise(exerciseId)?.name}</span>
                        <Button variant="secondary" size="sm" radius="card" type="button" aria-label={`Remove match for ${name}`}
                          onClick={() => removeExternalExerciseMatch(name)}>Remove</Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p>Workout notes, routines, and photos are not in these workout CSVs. Sets are added to local history and can be removed with Clear imported workouts.</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void confirmExternalImport()} disabled={externalImporting || externalPreview.matchedSets === 0}>
                  {externalImporting ? 'Importing...' : 'Import matched sets'}
                </Button>
                <Button variant="secondary" size="md" radius="card" onClick={() => {
                  setExternalPending(null)
                  setExternalMatches(new Map())
                  setMatchingName(null)
                }} disabled={externalImporting}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          {externalMessage && <p role="status" className="mt-2 text-xs text-muted">{externalMessage}</p>}
        </div>

        {message && <p className="text-xs text-muted">{message}</p>}
        {result && (
          <div className="rounded-card border border-ink/[0.07] bg-surface p-3 text-xs text-muted">
            <p className="font-medium text-success">
              Imported {result.setsImported} {result.setsImported === 1 ? 'set' : 'sets'} across{' '}
              {result.workoutsCreated} {result.workoutsCreated === 1 ? 'workout' : 'workouts'}.
              {result.duplicateSetsSkipped > 0 && (
                <> Skipped {result.duplicateSetsSkipped} {result.duplicateSetsSkipped === 1 ? 'set' : 'sets'} already in history.</>
              )}
            </p>
            {result.rowsSkipped > 0 && (
              <p className="mt-1 text-brand">
                {result.rowsSkipped} {result.rowsSkipped === 1 ? 'row' : 'rows'} skipped (unrecognized date or malformed).
              </p>
            )}
            {result.unmatchedExercises.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-brand">
                  {result.unmatchedExercises.length} exercise {result.unmatchedExercises.length === 1 ? "name didn't" : "names didn't"} match the library
                </summary>
                <ul className="mt-1 max-h-40 overflow-y-auto pl-4 text-muted-deep">
                  {result.unmatchedExercises.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </section>

      {/* Install, browser storage protection, and service-worker photo caches are browser concepts;
          the native app is installed, keeps its own storage, and runs no service worker. */}
      {native && (
        <section className="flex flex-col gap-3">
          <h2 className="ol-card-title text-muted">On this iPhone</h2>
          <p className="text-xs leading-5 text-muted-deep">
            Your workouts, plans, settings, custom exercises, and body data are stored inside the
            app on this device; there is no account sync yet. Deleting the app deletes this data,
            so export a full backup before removing the app or moving to a new phone.
          </p>
        </section>
      )}
      {!native && <section className="flex flex-col gap-3">
        <h2 className="ol-card-title text-muted">Install</h2>
        <p className="text-xs leading-5 text-muted-deep">
          HypertrophyOS is a local-first web app. Your workouts, plans, settings, custom exercises,
          and body data stay in this browser on this device; there is no account sync yet. Add it
          to your home screen from your browser menu for app-style launch, and keep full JSON
          backups before clearing browser data or moving devices.
        </p>
        <PwaInstallControl />
        <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] bg-surface p-3">
          <div aria-live="polite">
            <p className="text-sm font-medium text-ink">Local storage protection</p>
            <p className="mt-1 text-xs leading-5 text-muted-deep">{storageStatusMessage(storageStatus)}</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            radius="lg"
            type="button"
            onClick={() => void protectLocalData()}
            disabled={storageStatus === 'checking'}
            className="self-start"
          >
            {storageStatus === 'checking'
              ? 'Checking...'
              : storageStatus === 'persistent'
                ? 'Check again'
              : 'Protect local data'}
          </Button>
          <div className="flex items-center justify-between gap-3 border-t border-ink/[0.07] pt-3">
            <div aria-live="polite">
              <p className="text-sm font-medium text-ink">Browser storage estimate</p>
              <p className="mt-1 text-xs leading-5 text-muted-deep">
                {storageEstimateMessage(storageEstimate)}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              radius="lg"
              type="button"
              onClick={() => void refreshStorageEstimate()}
              disabled={storageEstimate === 'checking'}
              className="shrink-0"
            >
              {storageEstimate === 'checking' ? 'Checking...' : 'Refresh'}
            </Button>
          </div>
        </div>
      </section>}

      {!native && <section className="flex flex-col gap-3">
        <h2 className="ol-card-title text-muted">Offline content</h2>
        <p className="text-xs leading-5 text-muted-deep">
          {EXERCISE_PHOTOS_AVAILABLE
            ? 'Local development includes exercise photos. Optional runtime cache copies are separate from workouts and JSON backups; clear them here to reclaim browser storage.'
            : 'Exercise photos are unavailable in this public build while their distribution rights are reviewed. Clear previously saved copies here if needed; workouts and JSON backups are unaffected.'}
        </p>
        <Button
          variant="outline"
          size="md"
          radius="lg"
          type="button"
          onClick={() => void clearOfflinePhotos()}
          disabled={clearingOfflinePhotos}
          className="self-start"
        >
          {clearingOfflinePhotos ? 'Clearing saved photos...' : 'Clear saved exercise photos'}
        </Button>
        {offlinePhotoMessage && <p className="text-xs text-muted">{offlinePhotoMessage}</p>}
      </section>}

      <section className="flex flex-col gap-3">
        <h2 className="ol-card-title text-muted">Backup</h2>
        <p className="text-xs text-muted-deep">
          Full backups include local workouts, sets, custom exercises, programs, templates, exercise feedback, plan settings, app preferences, gym profiles, body snapshots, and photos.
        </p>
        <p className="text-xs text-muted-deep">After exporting, check the saved file here to confirm it can be read for restore. Checking does not change your data.</p>

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={doBackup}>
            Export backup
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="card"
            ref={backupCheckTriggerRef}
            type="button"
            onClick={() => backupCheckFileRef.current?.click()}
            disabled={checkingBackup}
          >
            {checkingBackup ? 'Checking...' : 'Check backup file'}
          </Button>
          <Button
            variant="secondary"
            size="md"
            radius="card"
            ref={backupTriggerRef}
            type="button"
            onClick={() => backupFileRef.current?.click()}
            disabled={restoring}
          >
            {restoring ? 'Restoring...' : 'Restore backup'}
          </Button>
        </div>
        <input
          ref={backupCheckFileRef}
          type="file"
          accept=".json,application/json"
          onChange={onBackupCheckFile}
          className="hidden"
        />
        {backupCheckMessage && <p role="status" className="text-xs leading-5 text-muted-deep">{backupCheckMessage}</p>}
        <input
          ref={backupFileRef}
          type="file"
          accept=".json,application/json"
          onChange={onBackupFile}
          className="hidden"
        />
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="data-privacy-heading">
        <h2 id="data-privacy-heading" className="ol-card-title text-muted">Your data &amp; privacy</h2>
        <p className="text-xs leading-5 text-muted-deep">
          Training and body data are stored {native ? 'inside this app on this iPhone' : 'in this browser'}.
          {' '}You can download a backup; full backups include progress photos. Read the data handling
          notice for storage and hosting details.
        </p>
        <a href="/privacy.html" className="inline-flex min-h-11 items-center self-start text-sm font-medium text-accent underline underline-offset-2">
          How HypertrophyOS handles data
        </a>
        <Link to="/settings/licenses" className="inline-flex min-h-11 items-center self-start text-sm font-medium text-accent underline underline-offset-2">
          Open-source licenses
        </Link>
        <div className="rounded-card border border-danger/25 bg-danger-surface p-3">
          <h3 className="text-sm font-semibold text-ink">
            {native ? 'Erase this app’s data' : 'Erase this browser’s data'}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-deep">
            Export a backup first if you want to keep your records. This removes all local user
            records, including workouts, saved programs, gym profiles, and photos. It cannot remove
            downloaded backups, other devices' data, or host logs.
            {native ? ' The app’s bundled files remain installed.' : ''}
            {native ? '' : ' Close other HypertrophyOS tabs first.'}
          </p>
          <Button
            variant="danger"
            size="sm"
            radius="lg"
            type="button"
            onClick={() => void eraseLocalData()}
            disabled={erasingLocalData}
            className="mt-3"
          >
            {erasingLocalData ? 'Erasing local data...' : 'Erase local data'}
          </Button>
          {eraseWaiting && (
            <p role="status" className="mt-2 text-xs text-muted-deep">
              {native
                ? 'Still waiting for app storage to release the data. Keep this screen open; the erase will finish when storage allows it.'
                : 'Still waiting for this browser to release the data. Close other HypertrophyOS tabs and keep this one open; the erase will finish when the browser allows it.'}
            </p>
          )}
          {eraseMessage && <p role="alert" className="mt-2 text-xs text-danger">{eraseMessage}</p>}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="ol-card-title text-muted">About</h2>
        <p className="text-xs leading-5 text-muted">{HEALTH_DISCLAIMER}</p>
      </section>

      <p className="ol-secondary text-center text-muted-deep">
        {EXERCISES.length} exercises — based on free-exercise-db plus local custom content — HypertrophyOS
      </p>
    </div>
  )
}

function PwaInstallControl() {
  const [installState, setInstallState] = useState<PwaInstallState>(() => getPwaInstallState())
  const [installing, setInstalling] = useState(false)

  useEffect(() => {
    return subscribePwaInstall(setInstallState)
  }, [])

  async function install() {
    if (!installState.installEvent || installing) return
    setInstalling(true)
    try {
      await promptPwaInstall()
    } finally {
      setInstalling(false)
    }
  }

  if (installState.installed) {
    return <p className="text-xs text-success">Installed for app-style launch on this device.</p>
  }

  return (
    <div className="flex flex-col gap-2">
      {installState.installEvent && (
        <Button
          variant="primary"
          size="md"
          radius="lg"
          type="button"
          onClick={() => void install()}
          disabled={installing}
          className="self-start"
        >
          {installing ? 'Installing...' : 'Install app'}
        </Button>
      )}
      <p className="text-xs leading-5 text-muted-deep">
        On iPhone or iPad, use Share then Add to Home Screen. On Android, use your browser menu's
        Install or Add to Home Screen action when available.
      </p>
    </div>
  )
}


function storageStatusMessage(status: StoragePersistenceStatus | 'checking'): string {
  switch (status) {
    case 'checking':
      return 'Checking whether this browser can protect local app data from eviction.'
    case 'persistent':
      return 'Persistent storage is enabled. Local data is less likely to be evicted, but keep JSON backups before moving or clearing this device.'
    case 'best-effort':
      return 'This browser is using best-effort storage. Keep JSON backups before clearing browser data or moving devices.'
    case 'unsupported':
      return 'This browser does not expose persistent-storage protection. Keep JSON backups before clearing browser data or moving devices.'
    case 'error':
      return 'The browser could not report storage protection. Keep JSON backups before clearing browser data or moving devices.'
  }
}

function storageEstimateMessage(status: StorageEstimateStatus | 'checking'): string {
  if (status === 'checking') return 'Checking browser storage usage and quota.'
  if (status === 'unsupported') {
    return 'This browser does not expose an origin storage estimate. Keep JSON backups before clearing browser data or moving devices.'
  }
  if (status === 'error') {
    return 'The browser could not report origin storage usage. Keep JSON backups before clearing browser data or moving devices.'
  }
  const message = `Using ${formatStorageBytes(status.usageBytes)} of ${formatStorageBytes(status.quotaBytes)} for this browser origin (${status.percentUsed}%).`
  return status.percentUsed >= STORAGE_WARNING_PERCENT
    ? `${message} Free space is getting low; export a JSON backup and clear optional exercise-photo cache if needed.`
    : message
}

function formatStorageBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  const decimals = value >= 10 ? 1 : 2
  return `${value.toFixed(decimals)} ${units[unitIndex]}`
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-muted">{label}</span>
      {children}
    </div>
  )
}

/**
 * Optional Apple Health write-through, shown only in the iOS app on a device with Health.
 * Turning it on asks iOS for write permission first; the setting is saved only once granted.
 */
function AppleHealthSetting({ enabled }: { enabled: boolean }) {
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    void appleHealthAvailable().then((value) => { if (active) setAvailable(value) })
    return () => { active = false }
  }, [])
  if (!available) return null

  async function toggle() {
    if (busy) return
    setBusy(true)
    setMessage(null)
    try {
      if (enabled) {
        await updateSettings({ appleHealthEnabled: false })
        setMessage('Workouts already in Apple Health stay there; new ones are no longer added.')
        return
      }
      const granted = await connectAppleHealth()
      if (!granted) {
        setMessage('Apple Health did not allow saving workouts. To allow it, open the Health app, tap your profile, then Apps, then HypertrophyOS.')
        return
      }
      await updateSettings({ appleHealthEnabled: true })
      setMessage('Finished workouts will be saved to Apple Health.')
    } catch (err) {
      reportError(err, 'Could not change Apple Health setting')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Row label="Save workouts to Apple Health">
        <Button
          variant={enabled ? 'primary' : 'secondary'}
          size="md"
          radius="md"
          type="button"
          aria-label="Save workouts to Apple Health"
          aria-pressed={enabled}
          disabled={busy}
          onClick={() => void toggle()}
        >
          {enabled ? 'On' : 'Off'}
        </Button>
      </Row>
      <p className="-mt-2 text-xs leading-5 text-muted-deep">
        Adds each finished workout to Apple Health as strength training, with its duration and estimated calories.
        HypertrophyOS only writes to Health; it never reads your Health data.
      </p>
      {message && <p role="status" className="-mt-1 text-xs leading-5 text-accent">{message}</p>}
    </>
  )
}
