import { useEffect, useRef, useState } from 'react'
import { updateSettings } from '../../db/db'
import {
  importWorkoutCsv,
  exportWorkoutsCsv,
  exportHypertrophyOSBackup,
  restoreHypertrophyOSBackup,
  clearImportedWorkouts,
  type ImportResult,
} from '../../db/operations'
import { useSettings } from '../../ui/hooks'
import { EXERCISES } from '../../db/content'
import { parseNonNegative } from '../../lib/num'
import { displayToKg, kgToDisplay } from '../../lib/units'
import { clearCachedExerciseImages } from '../../lib/offlineImages'
import {
  inspectStorageEstimate,
  inspectStoragePersistence,
  requestStoragePersistence,
  STORAGE_WARNING_PERCENT,
  type StorageEstimateStatus,
  type StoragePersistenceStatus,
} from '../../ui/storagePersistence'
import {
  applyPendingServiceWorkerUpdate,
  hasPendingServiceWorkerUpdate,
  SERVICE_WORKER_UPDATE_EVENT,
} from '../../ui/serviceWorker'
import { buildSampleWorkoutCsv } from '../../data/sampleWorkoutExport'
import { formatErrorMessage, reportError, surface, type ErrorAction } from '../../ui/errors'
import {
  getPwaInstallState,
  promptPwaInstall,
  subscribePwaInstall,
  type PwaInstallState,
} from '../../ui/pwaInstall'
import type { Units } from '../../types'

export default function Settings() {
  const settings = useSettings()
  const fileRef = useRef<HTMLInputElement>(null)
  const backupFileRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [clearingOfflinePhotos, setClearingOfflinePhotos] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [offlinePhotoMessage, setOfflinePhotoMessage] = useState<string | null>(null)
  const [storageStatus, setStorageStatus] = useState<StoragePersistenceStatus | 'checking'>('checking')
  const [storageEstimate, setStorageEstimate] = useState<StorageEstimateStatus | 'checking'>('checking')
  const [appUpdateReady, setAppUpdateReady] = useState(false)
  const [updatingApp, setUpdatingApp] = useState(false)
  const bodyweightDisplay = Number(kgToDisplay(settings.bodyweightKg, settings.units).toFixed(1))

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
    let mounted = true
    const onUpdateReady = () => setAppUpdateReady(true)
    window.addEventListener(SERVICE_WORKER_UPDATE_EVENT, onUpdateReady)
    void hasPendingServiceWorkerUpdate().then((pending) => {
      if (mounted && pending) setAppUpdateReady(true)
    })
    return () => {
      mounted = false
      window.removeEventListener(SERVICE_WORKER_UPDATE_EVENT, onUpdateReady)
    }
  }, [])

  function fail(context: string, err: unknown, action?: ErrorAction) {
    setResult(null)
    setMessage(formatErrorMessage(err, context, action))
    reportError(err, context, action)
  }

  async function runImport(text: string) {
    setImporting(true)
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
    await importFile(file)
    input.value = '' // always reset so the same file can be re-selected
  }

  async function restoreBackup(text: string) {
    setRestoring(true)
    setResult(null)
    setMessage(null)
    try {
      const restored = await restoreHypertrophyOSBackup(text)
      setMessage(
        `Restored ${restored.setsRestored} sets, ${restored.workoutsRestored} workouts, ` +
          `${restored.programsRestored} programs, ${restored.templatesRestored} templates, ` +
          `${restored.programCycleOverridesRestored} current-cycle overrides, ` +
          `${restored.customExercisesRestored} custom exercises, ` +
          `${restored.exerciseFeedbackRestored} exercise feedback records, ` +
          `${restored.gymProfilesRestored} gym profiles, ` +
          `${restored.bodyMetricsRestored} body snapshots, and ${restored.progressPhotosRestored} photos.`,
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
      'Restore this backup? It will replace local workouts, programs, custom exercises, settings, plan, exercise feedback, body data, gym profiles, and photos on this device.',
    )
    if (!ok) return
    await restoreBackupFile(file)
    input.value = ''
  }

  async function loadSample() {
    try {
      await runImport(buildSampleWorkoutCsv())
    } catch (err) {
      fail('Could not load sample', err, { label: 'Retry', onClick: () => void loadSample() })
    }
  }

  async function doExport() {
    try {
      const csv = await exportWorkoutsCsv()
      downloadText('hypertrophyos-workouts.csv', csv, 'text/csv')
    } catch (err) {
      fail('Could not export workout CSV', err, { label: 'Retry', onClick: () => void doExport() })
    }
  }

  async function doBackup() {
    try {
      const json = await exportHypertrophyOSBackup()
      const day = new Date().toISOString().slice(0, 10)
      downloadText(`hypertrophyos-backup-${day}.json`, json, 'application/json')
      setResult(null)
      setMessage('Backup exported.')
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

  async function protectLocalData() {
    setStorageStatus('checking')
    setStorageStatus(await requestStoragePersistence())
    void refreshStorageEstimate()
  }

  async function refreshStorageEstimate() {
    setStorageEstimate('checking')
    setStorageEstimate(await inspectStorageEstimate())
  }

  async function updateApp() {
    if (updatingApp) return
    setUpdatingApp(true)
    const applied = await applyPendingServiceWorkerUpdate(() => window.location.reload())
    if (!applied) {
      setAppUpdateReady(false)
      setUpdatingApp(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 px-4 py-5">
      <h1 className="font-display text-3xl tracking-tight text-ink">Settings</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-muted">Preferences</h2>

        <Row label="Units">
          <div className="flex overflow-hidden rounded-lg border border-ink/10">
            {(['kg', 'lb'] as Units[]).map((u) => (
              <button
                key={u}
                onClick={() => surface(
                  updateSettings({ units: u }),
                  'Could not save setting',
                  () => updateSettings({ units: u }),
                )}
                className={`px-4 py-1.5 text-sm font-medium ${
                  settings.units === u ? 'bg-accent text-accent-ink' : 'text-muted'
                }`}
              >
                {u === 'kg' ? 'Kilograms' : 'Pounds'}
              </button>
            ))}
          </div>
        </Row>

        <Row label="Default rest (seconds)">
          <input
            type="number"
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

        <Row label={`Bodyweight in ${settings.units === 'kg' ? 'kilograms' : 'pounds'}`}>
          <input
            key={settings.units}
            type="number"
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
          <button
            onClick={() =>
              surface(
                updateSettings({ onboardingCompletedAt: null }),
                'Could not restart setup',
                () => updateSettings({ onboardingCompletedAt: null }),
              )
            }
            className="ol-card px-3 py-1.5 text-sm text-ink"
          >
            Run again
          </button>
        </Row>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-muted">Data</h2>
        <p className="text-xs text-muted-deep">
          Import a portable workout CSV{' '}
          to populate your history, or export everything you've logged.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={importing}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink disabled:opacity-50"
          >
            {importing ? 'Importing...' : 'Import CSV'}
          </button>
          <button
            onClick={loadSample}
            disabled={importing}
            className="ol-card px-4 py-2 text-sm text-ink disabled:opacity-50"
          >
            Load sample export
          </button>
          <button onClick={doExport} className="ol-card px-4 py-2 text-sm text-ink">
            Export CSV
          </button>
          <button onClick={clearImported} className="ol-card px-4 py-2 text-sm text-rose-300">
            Clear imported workouts
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={onFile} className="hidden" />

        {message && <p className="text-xs text-muted">{message}</p>}
        {result && (
          <div className="rounded-card border border-ink/[0.07] bg-surface p-3 text-xs text-muted">
            <p className="font-medium text-success">
              Imported {result.setsImported} sets across {result.workoutsCreated} workouts.
            </p>
            {result.rowsSkipped > 0 && (
              <p className="mt-1 text-brand/80">
                {result.rowsSkipped} rows skipped (unrecognized date or malformed).
              </p>
            )}
            {result.unmatchedExercises.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer text-brand">
                  {result.unmatchedExercises.length} exercise names didn't match the library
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

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-muted">Install</h2>
        <p className="text-xs leading-5 text-muted-deep">
          HypertrophyOS is a local-first web app. Your workouts, plans, settings, custom exercises,
          and body data stay in this browser on this device; there is no account sync yet. Add it
          to your home screen from your browser menu for app-style launch, and keep full JSON
          backups before clearing browser data or moving devices.
        </p>
        <PwaInstallControl />
        {appUpdateReady && (
          <div className="flex flex-col gap-2 rounded-card border border-accent/25 bg-accent/5 p-3">
            <div aria-live="polite">
              <p className="text-sm font-medium text-ink">An app update is ready</p>
              <p className="mt-1 text-xs leading-5 text-muted-deep">
                Apply it when convenient. Your local workouts and backups stay on this device.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void updateApp()}
              disabled={updatingApp}
              className="self-start rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-50"
            >
              {updatingApp ? 'Updating...' : 'Update app'}
            </button>
          </div>
        )}
        <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] bg-surface p-3">
          <div aria-live="polite">
            <p className="text-sm font-medium text-ink">Local storage protection</p>
            <p className="mt-1 text-xs leading-5 text-muted-deep">{storageStatusMessage(storageStatus)}</p>
          </div>
          <button
            type="button"
            onClick={() => void protectLocalData()}
            disabled={storageStatus === 'checking'}
            className="self-start rounded-lg border border-ink/10 px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
          >
            {storageStatus === 'checking'
              ? 'Checking...'
              : storageStatus === 'persistent'
                ? 'Check again'
              : 'Protect local data'}
          </button>
          <div className="flex items-center justify-between gap-3 border-t border-ink/[0.07] pt-3">
            <div aria-live="polite">
              <p className="text-sm font-medium text-ink">Browser storage estimate</p>
              <p className="mt-1 text-xs leading-5 text-muted-deep">
                {storageEstimateMessage(storageEstimate)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshStorageEstimate()}
              disabled={storageEstimate === 'checking'}
              className="shrink-0 rounded-lg border border-ink/10 px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-50"
            >
              {storageEstimate === 'checking' ? 'Checking...' : 'Refresh'}
            </button>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-muted">Offline content</h2>
        <p className="text-xs leading-5 text-muted-deep">
          Bundled exercise photos work offline after installation. Optional runtime cache copies
          are separate from workouts and JSON backups; clear them here to reclaim browser storage.
        </p>
        <button
          type="button"
          onClick={() => void clearOfflinePhotos()}
          disabled={clearingOfflinePhotos}
          className="self-start rounded-lg border border-ink/10 px-4 py-2 text-sm text-ink disabled:opacity-50"
        >
          {clearingOfflinePhotos ? 'Clearing saved photos...' : 'Clear saved exercise photos'}
        </button>
        {offlinePhotoMessage && <p className="text-xs text-muted">{offlinePhotoMessage}</p>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-muted">Backup</h2>
        <p className="text-xs text-muted-deep">
          Full backups include local workouts, sets, custom exercises, programs, templates, exercise feedback, plan settings, app preferences, gym profiles, body snapshots, and photos.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={doBackup}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink"
          >
            Export backup
          </button>
          <button
            onClick={() => backupFileRef.current?.click()}
            disabled={restoring}
            className="ol-card px-4 py-2 text-sm text-ink disabled:opacity-50"
          >
            {restoring ? 'Restoring...' : 'Restore backup'}
          </button>
        </div>
        <input
          ref={backupFileRef}
          type="file"
          accept=".json,application/json"
          onChange={onBackupFile}
          className="hidden"
        />
      </section>

      <p className="text-center text-[11px] text-muted-deep">
        {EXERCISES.length} exercises — bundled free-exercise-db (Unlicense) plus local custom content — HypertrophyOS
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
        <button
          type="button"
          onClick={() => void install()}
          disabled={installing}
          className="self-start rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink disabled:opacity-50"
        >
          {installing ? 'Installing...' : 'Install app'}
        </button>
      )}
      <p className="text-xs leading-5 text-muted-deep">
        On iPhone or iPad, use Share then Add to Home Screen. On Android, use your browser menu's
        Install or Add to Home Screen action when available.
      </p>
    </div>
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
