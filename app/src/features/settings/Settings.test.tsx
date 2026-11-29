// @vitest-environment jsdom

import type { ReactNode } from 'react'
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackupRestoreResult, ImportResult } from '../../db/operations'
import { localDateInputToMs, localDayKey } from '../../lib/date'
import { initializePwaInstall } from '../../ui/pwaInstall'
import { updateSettings } from '../../db/db'
import { HEALTH_DISCLAIMER } from '../../lib/healthDisclaimer'
import Settings from './Settings'
import { standardBarbellEquipmentKg } from '../../lib/plates'

const mocks = vi.hoisted(() => ({
  native: false,
  exportBackup: vi.fn<() => Promise<string>>(),
  parseBackup: vi.fn<(text: string) => {
    exportedAt: number
    data: { workouts: unknown[]; exerciseSets: unknown[]; progressPhotos: unknown[] }
  }>(),
  exportCsv: vi.fn<() => Promise<string>>(),
  saveExportTextOverride: undefined as (
    (filename: string, text: string, type: string) => Promise<'completed' | 'cancelled'>
  ) | undefined,
  clearImportedWorkouts: vi.fn<() => Promise<number>>(),
  importCsv: vi.fn<(text: string) => Promise<ImportResult>>(),
  importExternal: vi.fn<(text: string, unit: 'kg' | 'lb', matches: ReadonlyMap<string, string>) => Promise<ImportResult>>(),
  restoreBackup: vi.fn<(text: string) => Promise<BackupRestoreResult>>(),
  clearOfflinePhotos: vi.fn<
    () => Promise<{ removed: number; unsupported: boolean }>
  >(),
  eraseLocalData: vi.fn<() => Promise<void>>(),
  inspectStorageEstimate: vi.fn(),
  inspectStoragePersistence: vi.fn(),
  requestStoragePersistence: vi.fn(),
  updatePlanConfig: vi.fn(),
  // Standard kg barbell setup (the long-standing default) unless a test changes it.
  plan: {
    barWeightKg: 20,
    availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
    loadingIncrementKg: 2.5,
  } as { barWeightKg: number; availablePlatesKg: number[]; loadingIncrementKg: number },
  settings: {
    id: 'singleton',
    // Widened from `as const` so tests can exercise the pounds path, which is where the
    // conversion actually matters.
    units: 'kg' as 'kg' | 'lb',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  },
}))

vi.mock('react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => <a href={to} {...rest}>{children}</a>,
}))

vi.mock('../../lib/platform', () => ({ isNativeApp: () => mocks.native }))
const health = vi.hoisted(() => ({ available: false, granted: true, connect: vi.fn() }))
vi.mock('../../lib/appleHealth', () => ({
  appleHealthAvailable: async () => health.available,
  connectAppleHealth: (...args: unknown[]) => health.connect(...args),
}))

vi.mock('../../lib/saveExport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/saveExport')>()
  return {
    ...actual,
    saveExportText: (...args: Parameters<typeof actual.saveExportText>) => mocks.saveExportTextOverride
      ? mocks.saveExportTextOverride(...args)
      : actual.saveExportText(...args),
  }
})

vi.mock('../../db/db', () => ({
  eraseLocalUserData: mocks.eraseLocalData,
  updatePlanConfig: (...args: unknown[]) => mocks.updatePlanConfig(...args),
  updateSettings: vi.fn(),
}))

vi.mock('../../db/operations', () => ({
  clearImportedWorkouts: mocks.clearImportedWorkouts,
  exportHypertrophyOSBackup: mocks.exportBackup,
  parseHypertrophyOSBackupJson: mocks.parseBackup,
  exportWorkoutsCsv: mocks.exportCsv,
  importWorkoutCsv: mocks.importCsv,
  importExternalWorkoutCsv: mocks.importExternal,
  restoreHypertrophyOSBackup: mocks.restoreBackup,
}))

vi.mock('../../lib/offlineImages', () => ({
  clearCachedExerciseImages: mocks.clearOfflinePhotos,
}))

vi.mock('../../db/content', () => ({
  EXERCISES: [
    { id: 'exercise-1', name: 'Bench Press (Barbell)', equipment: 'barbell', category: 'strength' },
    { id: 'exercise-2', name: 'Bicycling, Stationary', equipment: 'machine', category: 'cardio' },
  ],
  findExerciseByName: (name: string) => name === 'Bench Press (Barbell)' ? { id: 'exercise-1' } : undefined,
  getExercise: (id: string) => id === 'exercise-1'
    ? { id, name: 'Bench Press (Barbell)' }
    : id === 'exercise-2' ? { id, name: 'Bicycling, Stationary' } : undefined,
  normalizeSearchText: (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
}))

vi.mock('../../ui/hooks', () => ({
  useSettings: () => mocks.settings,
  usePlanConfig: () => mocks.plan,
}))

vi.mock('../../ui/storagePersistence', () => ({
  inspectStorageEstimate: (...args: unknown[]) => mocks.inspectStorageEstimate(...args),
  inspectStoragePersistence: (...args: unknown[]) => mocks.inspectStoragePersistence(...args),
  requestStoragePersistence: (...args: unknown[]) => mocks.requestStoragePersistence(...args),
  STORAGE_WARNING_PERCENT: 80,
}))

const RESTORE_CONFIRMATION =
  'Restore this backup? It will replace local workout logs (including sets and grouped bouts), saved workout templates, programs and current-cycle changes, custom exercises, settings and plan, exercise feedback, body measurements and photos, and gym profiles and equipment on this device.'

const RESTORED_COUNTS: BackupRestoreResult = {
  workoutsRestored: 3,
  workoutExercisesRestored: 4,
  setsRestored: 12,
  setSegmentsRestored: 7,
  bodyMetricsRestored: 5,
  progressPhotosRestored: 6,
  gymProfilesRestored: 1,
  gymEquipmentRestored: 2,
  programsRestored: 2,
  templatesRestored: 4,
  templateExercisesRestored: 7,
  programCycleOverridesRestored: 1,
  exerciseFeedbackRestored: 3,
  customExercisesRestored: 2,
}

function getBackupInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelectorAll<HTMLInputElement>(
    'input[type="file"][accept=".json,application/json"]',
  )[1]
  if (!input) throw new Error('Backup file input was not rendered')
  return input
}

function getBackupCheckInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>('input[type="file"][accept=".json,application/json"]')
  if (!input) throw new Error('Backup check input was not rendered')
  return input
}

function getCsvInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>('input[type="file"][accept=".csv,text/csv"]')
  if (!input) throw new Error('CSV file input was not rendered')
  return input
}

function getExternalCsvInput(container: HTMLElement): HTMLInputElement {
  const inputs = container.querySelectorAll<HTMLInputElement>('input[type="file"][accept=".csv,text/csv"]')
  if (!inputs[1]) throw new Error('External CSV file input was not rendered')
  return inputs[1]
}

async function renderSettingsAndWaitForStorage() {
  const view = render(<Settings />)
  await waitFor(() => {
    expect(screen.queryAllByRole('button', { name: 'Checking...' })).toHaveLength(0)
  })
  return view
}

describe('Settings backup controls', () => {
  beforeEach(() => {
    mocks.saveExportTextOverride = undefined
    mocks.exportBackup.mockReset()
    mocks.parseBackup.mockReset().mockReturnValue({
      exportedAt: Date.UTC(2026, 9, 21, 12),
      data: { workouts: [{}, {}], exerciseSets: [{}, {}, {}], progressPhotos: [{}] },
    })
    mocks.exportCsv.mockReset().mockResolvedValue('Date,Exercise\n')
    mocks.clearImportedWorkouts.mockReset().mockResolvedValue(0)
    mocks.importCsv.mockReset().mockResolvedValue({
      workoutsCreated: 1,
      setsImported: 3,
      unmatchedExercises: [],
      rowsSkipped: 0,
      duplicateSetsSkipped: 0,
    })
    mocks.importExternal.mockReset().mockResolvedValue({
      workoutsCreated: 1,
      setsImported: 1,
      unmatchedExercises: [],
      rowsSkipped: 0,
      duplicateSetsSkipped: 0,
    })
    mocks.restoreBackup.mockReset()
    mocks.exportBackup.mockResolvedValue('{"app":"HypertrophyOS"}')
    mocks.clearOfflinePhotos.mockReset().mockResolvedValue({ removed: 0, unsupported: false })
    mocks.eraseLocalData.mockReset().mockResolvedValue(undefined)
    mocks.inspectStorageEstimate.mockReset().mockResolvedValue({
      usageBytes: 50_000_000,
      quotaBytes: 100_000_000,
      percentUsed: 50,
    })
    mocks.inspectStoragePersistence.mockReset().mockResolvedValue('best-effort')
    mocks.requestStoragePersistence.mockReset().mockResolvedValue('persistent')
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('shows the health disclaimer in the About section', async () => {
    await renderSettingsAndWaitForStorage()

    expect(screen.getByRole('heading', { name: 'About' })).toBeVisible()
    expect(screen.getByText(HEALTH_DISCLAIMER)).toBeVisible()
  })

  it('exports a JSON backup and starts a download dated with the local calendar date', async () => {
    vi.stubEnv('TZ', 'America/Phoenix')
    vi.useFakeTimers({ toFake: ['Date'] })
    const localMidday = localDateInputToMs('2026-08-10')
    if (localMidday == null) throw new Error('Expected a valid local test date')
    const localEvening = localMidday + 6 * 60 * 60 * 1000
    vi.setSystemTime(localEvening)

    const createObjectURL = vi.fn<(object: Blob | MediaSource) => string>(
      () => 'blob:hypertrophyos-backup',
    )
    const revokeObjectURL = vi.fn<(url: string) => void>()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    let clickedAnchor: HTMLAnchorElement | undefined
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
      const element = createElement(tagName, options)
      if (tagName.toLowerCase() === 'a') clickedAnchor = element as HTMLAnchorElement
      return element
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Export backup' }))

    expect(mocks.exportBackup).toHaveBeenCalledOnce()
    expect(screen.getByText('Backup download started. Check Downloads, then verify the file below.')).toBeVisible()
    expect(createObjectURL).toHaveBeenCalledOnce()

    const blob = createObjectURL.mock.calls[0]?.[0]
    expect(blob).toBeInstanceOf(Blob)
    const backupBlob = blob as Blob
    expect(backupBlob.type).toBe('application/json')
    expect(await backupBlob.text()).toBe('{"app":"HypertrophyOS"}')
    const anchor = clickedAnchor!
    expect(anchor.download).toBe(`hypertrophyos-backup-${localDayKey(localEvening)}.json`)
    expect(anchor.href).toBe('blob:hypertrophyos-backup')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:hypertrophyos-backup')
  })

  it('does not report backup success when the native share sheet is canceled', async () => {
    mocks.saveExportTextOverride = vi.fn().mockResolvedValue('cancelled')
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Export backup' }))

    expect(screen.getByText('Backup export canceled. No file was shared or saved.')).toBeVisible()
    expect(screen.queryByText('Backup download started. Check Downloads, then verify the file below.')).not.toBeInTheDocument()
  })

  it('checks a saved backup file without restoring or changing local records', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const input = getBackupCheckInput(container)
    const file = new File(['{"app":"HypertrophyOS"}'], 'saved-backup.json', { type: 'application/json' })

    await user.upload(input, file)

    expect(mocks.parseBackup).toHaveBeenCalledWith('{"app":"HypertrophyOS"}')
    expect(screen.getByText(/Backup file passed restore checks \(.+\): 2 workouts, 3 sets, and 1 photo\. No data was changed\./)).toBeVisible()
    expect(mocks.restoreBackup).not.toHaveBeenCalled()
    expect(input.value).toBe('')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Check backup file' }))

    mocks.parseBackup.mockImplementationOnce(() => { throw new Error('invalid backup') })
    await user.upload(input, file)
    expect(screen.getByText('This file did not pass backup checks. Choose a complete HypertrophyOS JSON backup. No data was changed.')).toBeVisible()
    expect(mocks.restoreBackup).not.toHaveBeenCalled()
  })

  it('shows an error when backup export fails', async () => {
    mocks.exportBackup.mockRejectedValue(new Error('storage unavailable'))
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Export backup' }))

    expect(
      await screen.findByText(
        'The backup was not exported. Your local data is still on this device; check browser downloads. Tap Retry.',
      ),
      ).toBeVisible()
  })

  it('exports CSV through the deterministic download helper', async () => {
    const createObjectURL = vi.fn<(object: Blob | MediaSource) => string>(() => 'blob:hypertrophyos-csv')
    const revokeObjectURL = vi.fn<(url: string) => void>()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    let clickedAnchor: HTMLAnchorElement | undefined
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
      const element = createElement(tagName, options)
      if (tagName.toLowerCase() === 'a') clickedAnchor = element as HTMLAnchorElement
      return element
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

    const user = userEvent.setup()
    render(<Settings />)
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    expect(mocks.exportCsv).toHaveBeenCalledOnce()
    const blob = createObjectURL.mock.calls[0]?.[0]
    expect(blob).toBeInstanceOf(Blob)
    expect((blob as Blob).type).toBe('text/csv')
    expect(await (blob as Blob).text()).toBe('Date,Exercise\n')
    expect(clickedAnchor?.download).toBe('hypertrophyos-workouts.csv')
    expect(clickedAnchor?.href).toBe('blob:hypertrophyos-csv')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:hypertrophyos-csv')
  })

  it('reports an actionable error when a CSV import is rejected', async () => {
    mocks.importCsv.mockRejectedValue(new Error('CSV payload is malformed'))
    const user = userEvent.setup()
    const { container } = render(<Settings />)

    await user.upload(
      getCsvInput(container),
      new File(['not a workout export'], 'wrong-format.csv', { type: 'text/csv' }),
    )

    expect(
      await screen.findByText(
        'This CSV is not a valid HypertrophyOS workout export. No workouts were added. Choose a HypertrophyOS CSV export. Tap Retry.',
      ),
    ).toBeVisible()
  })

  it('reports an actionable error when a JSON restore is rejected without showing success counts', async () => {
    mocks.restoreBackup.mockRejectedValue(new Error('Backup file is not a HypertrophyOS file.'))
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    const user = userEvent.setup()
    const { container } = render(<Settings />)

    await user.upload(
      getBackupInput(container),
      new File(['{"app":"OtherApp"}'], 'wrong-format.json', { type: 'application/json' }),
    )

    expect(
      await screen.findByText(
        'This file is not a valid HypertrophyOS backup. Nothing was replaced. Choose a JSON backup exported by HypertrophyOS. Tap Retry.',
      ),
    ).toBeVisible()
    expect(screen.queryByText(/Restored \d+ sets/)).not.toBeInTheDocument()
  })

  it('clears an earlier import result when a later import is rejected', async () => {
    mocks.importCsv
      .mockResolvedValueOnce({
        workoutsCreated: 1,
        setsImported: 3,
        unmatchedExercises: [],
        rowsSkipped: 0,
        duplicateSetsSkipped: 0,
      })
      .mockRejectedValueOnce(new Error('CSV payload is malformed'))
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const input = getCsvInput(container)

    await user.upload(
      input,
      new File(['first'], 'first.csv', { type: 'text/csv' }),
    )
    expect(await screen.findByText('Imported 3 sets across 1 workout.')).toBeVisible()

    await user.upload(
      input,
      new File(['second'], 'second.csv', { type: 'text/csv' }),
    )
    expect(
      await screen.findByText(
        'This CSV is not a valid HypertrophyOS workout export. No workouts were added. Choose a HypertrophyOS CSV export. Tap Retry.',
      ),
    ).toBeVisible()
    expect(screen.queryByText('Imported 3 sets across 1 workout.')).not.toBeInTheDocument()
  })

  it('shows skipped rows and unmatched exercise details after a successful import', async () => {
    mocks.importCsv.mockResolvedValueOnce({
      workoutsCreated: 2,
      setsImported: 4,
      unmatchedExercises: ['Mystery movement'],
      rowsSkipped: 2,
      duplicateSetsSkipped: 1,
    })
    const user = userEvent.setup()
    const { container } = render(<Settings />)

    await user.upload(
      getCsvInput(container),
      new File(['workout export'], 'workouts.csv', { type: 'text/csv' }),
    )

    expect(await screen.findByText(/Imported 4 sets across 2 workouts\. Skipped 1 set already in history\./)).toBeVisible()
    expect(screen.getByText('2 rows skipped (unrecognized date or malformed).')).toBeVisible()
    await user.click(screen.getByText("1 exercise name didn't match the library"))
    expect(screen.getByText('Mystery movement')).toBeVisible()
  })

  it('ignores file-input changes that contain no file', async () => {
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const { container } = await renderSettingsAndWaitForStorage()

    fireEvent.change(getCsvInput(container), { target: { files: [] } })
    fireEvent.change(getBackupInput(container), { target: { files: [] } })

    expect(mocks.importCsv).not.toHaveBeenCalled()
    expect(mocks.restoreBackup).not.toHaveBeenCalled()
    expect(screen.queryByText(/file could not be read/i)).not.toBeInTheDocument()
    expect(confirmMock).not.toHaveBeenCalled()
  })

  it('cancels clearing imported workouts without changing local data', async () => {
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Clear imported workouts' }))

    expect(confirmMock).toHaveBeenCalledWith('Remove all imported workouts?')
    expect(mocks.clearImportedWorkouts).not.toHaveBeenCalled()
  })

  it('clears imported workouts and reports the removed count', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    mocks.clearImportedWorkouts.mockResolvedValueOnce(4)
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Clear imported workouts' }))

    expect(mocks.clearImportedWorkouts).toHaveBeenCalledOnce()
    expect(await screen.findByText('Removed 4 imported workouts.')).toBeVisible()
  })

  it('shows local-first installation guidance and the browser-data backup reminder', async () => {
    await renderSettingsAndWaitForStorage()

    expect(screen.getByRole('heading', { name: 'Install' })).toBeVisible()
    expect(
      screen.getByText(
        /HypertrophyOS is a local-first web app\. Your workouts, plans, settings, custom exercises, and body data stay in this browser on this device; there is no account sync yet\. Add it to your home screen from your browser menu for app-style launch, and keep full JSON backups before clearing browser data or moving devices\./,
      ),
      ).toBeVisible()
    expect(
      screen.getByText(
        /On iPhone or iPad, use Share then Add to Home Screen\. On Android, use your browser menu's Install or Add to Home Screen action when available\./,
      ),
    ).toBeVisible()
  })

  it('links the data notice and leaves records alone if erasure is cancelled', async () => {
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const onErased = vi.fn()
    const user = userEvent.setup()
    render(<Settings onLocalDataErased={onErased} />)

    expect(screen.getByRole('link', { name: 'How HypertrophyOS handles data' }))
      .toHaveAttribute('href', '/privacy.html')
    await user.click(screen.getByRole('button', { name: 'Erase local data' }))

    expect(confirmMock).toHaveBeenCalledOnce()
    expect(confirmMock.mock.calls[0]?.[0]).toContain('downloaded backup')
    expect(confirmMock.mock.calls[0]?.[0]).toContain('saved programs and templates')
    expect(confirmMock.mock.calls[0]?.[0]).toContain('gym profiles and equipment')
    expect(confirmMock.mock.calls[0]?.[0]).toContain('exercise feedback')
    expect(mocks.eraseLocalData).not.toHaveBeenCalled()
    expect(onErased).not.toHaveBeenCalled()
  })

  it('erases once, prevents duplicate submissions, then returns to first run', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    let finishErase: () => void = () => undefined
    mocks.eraseLocalData.mockReturnValue(new Promise<void>((resolve) => { finishErase = resolve }))
    const onErased = vi.fn()
    const user = userEvent.setup()
    render(<Settings onLocalDataErased={onErased} />)

    await user.click(screen.getByRole('button', { name: 'Erase local data' }))
    expect(mocks.eraseLocalData).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Erasing local data...' })).toBeDisabled()
    expect(onErased).not.toHaveBeenCalled()

    finishErase()
    await waitFor(() => expect(onErased).toHaveBeenCalledOnce())
    expect(mocks.eraseLocalData).toHaveBeenCalledOnce()
  })

  it('gives actionable guidance if another tab keeps the deletion pending', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    let finishErase: () => void = () => undefined
    mocks.eraseLocalData.mockReturnValue(new Promise<void>((resolve) => { finishErase = resolve }))
    const onErased = vi.fn()
    render(<Settings onLocalDataErased={onErased} />)

    fireEvent.click(screen.getByRole('button', { name: 'Erase local data' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000) })

    expect(screen.getByRole('status')).toHaveTextContent('Close other HypertrophyOS tabs')
    expect(screen.getByRole('button', { name: 'Erasing local data...' })).toBeDisabled()
    expect(onErased).not.toHaveBeenCalled()

    await act(async () => { finishErase() })
    expect(onErased).toHaveBeenCalledOnce()
  })

  it('reports a failed erasure and allows a retry without claiming success', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    mocks.eraseLocalData.mockRejectedValueOnce(new Error('database blocked'))
    const onErased = vi.fn()
    const user = userEvent.setup()
    render(<Settings onLocalDataErased={onErased} />)

    await user.click(screen.getByRole('button', { name: 'Erase local data' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not finish erasing local data')
    expect(screen.getByRole('button', { name: 'Erase local data' })).toBeEnabled()
    expect(onErased).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Erase local data' }))
    await waitFor(() => expect(onErased).toHaveBeenCalledOnce())
    expect(mocks.eraseLocalData).toHaveBeenCalledTimes(2)
  })

  it('shows storage protection status and lets the user retry the browser request', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    expect(await screen.findByText(/This browser is using best-effort storage\./)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Protect local data' }))

    expect(mocks.requestStoragePersistence).toHaveBeenCalledOnce()
    expect(await screen.findByText(/Persistent storage is enabled\./)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Check again' })).toBeVisible()
  })

  it('shows unsupported storage protection when the browser has no persistence API', async () => {
    mocks.inspectStoragePersistence.mockResolvedValueOnce('unsupported')
    render(<Settings />)

    expect(
      await screen.findByText(/This browser does not expose persistent-storage protection\./),
    ).toBeVisible()
  })

  it('shows the advisory storage-protection error state after a rejected browser request', async () => {
    mocks.requestStoragePersistence.mockResolvedValue('error')
    const user = userEvent.setup()
    render(<Settings />)

    await screen.findByText(/This browser is using best-effort storage\./)
    await user.click(screen.getByRole('button', { name: 'Protect local data' }))

    expect(
      await screen.findByText(
        /The browser could not report storage protection\. Keep JSON backups before clearing browser data or moving devices\./,
      ),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Protect local data' })).toBeEnabled()
  })

  it('shows the origin storage estimate and refreshes a low-space warning', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    expect(await screen.findByText(/Using 47.7 MB of 95.4 MB for this browser origin \(50%\)\./)).toBeVisible()

    mocks.inspectStorageEstimate.mockResolvedValueOnce({
      usageBytes: 850_000_000,
      quotaBytes: 1_000_000_000,
      percentUsed: 85,
    })
    await user.click(screen.getByRole('button', { name: 'Refresh' }))

    expect(
      await screen.findByText(
        /Using 810.6 MB of 953.7 MB for this browser origin \(85%\)\. Free space is getting low/,
      ),
    ).toBeVisible()
  })

  it('shows unsupported and error origin storage estimate states', async () => {
    mocks.inspectStorageEstimate.mockResolvedValueOnce('unsupported')
    const first = render(<Settings />)
    expect(
      await screen.findByText(/This browser does not expose an origin storage estimate\./),
    ).toBeVisible()
    first.unmount()

    mocks.inspectStorageEstimate.mockResolvedValueOnce('error')
    render(<Settings />)
    expect(
      await screen.findByText(/The browser could not report origin storage usage\./),
    ).toBeVisible()
  })

  it('formats byte-sized origin storage estimates with precise small units', async () => {
    mocks.inspectStorageEstimate.mockResolvedValueOnce({
      usageBytes: 512,
      quotaBytes: 1024,
      percentUsed: 50,
    })
    render(<Settings />)

    expect(await screen.findByText(/Using 512 B of 1\.00 KB for this browser origin \(50%\)\./)).toBeVisible()
  })

  it('retains a browser install prompt that arrives before Settings is opened', async () => {
    let releasePrompt: () => void = () => undefined
    const prompt = vi.fn<() => Promise<void>>().mockReturnValue(new Promise<void>((resolve) => {
      releasePrompt = resolve
    }))
    const installEvent = Object.assign(new Event('beforeinstallprompt'), {
      prompt,
      userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
    })
    const user = userEvent.setup()

    initializePwaInstall()
    window.dispatchEvent(installEvent)
    render(<Settings />)

    await user.click(await screen.findByRole('button', { name: 'Install app' }))

    expect(prompt).toHaveBeenCalledOnce()
    const installingButton = screen.getByRole('button', { name: 'Installing...' })
    expect(installingButton).toBeDisabled()

    releasePrompt()
    expect(await screen.findByText('Installed for app-style launch on this device.')).toBeVisible()
  })

  it('requires confirmation before clearing saved exercise photos', async () => {
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Clear saved exercise photos' }))

    expect(confirmMock).toHaveBeenCalledWith(
      'Clear saved exercise photos? This removes only cached photos and does not affect workouts or backups.',
    )
    expect(mocks.clearOfflinePhotos).not.toHaveBeenCalled()
  })

  it('clears saved exercise photos and reports the removed count', async () => {
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmMock)
    mocks.clearOfflinePhotos.mockResolvedValue({ removed: 3, unsupported: false })
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Clear saved exercise photos' }))

    expect(mocks.clearOfflinePhotos).toHaveBeenCalledOnce()
    expect(await screen.findByText('Cleared 3 saved exercise photos.')).toBeVisible()
  })

  it('reports when the browser cannot clear cached exercise photos', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    mocks.clearOfflinePhotos.mockResolvedValueOnce({ removed: 0, unsupported: true })
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Clear saved exercise photos' }))

    expect(await screen.findByText('Offline photo storage is not available in this browser.')).toBeVisible()
  })

  it('uses singular copy when exactly one cached exercise photo is cleared', async () => {
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    mocks.clearOfflinePhotos.mockResolvedValueOnce({ removed: 1, unsupported: false })
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Clear saved exercise photos' }))

    expect(await screen.findByText('Cleared 1 saved exercise photo.')).toBeVisible()
  })

  it('asks before adding sample workouts to real history, and adds nothing when declined', async () => {
    const confirmSpy = vi.fn(() => false)
    vi.stubGlobal('confirm', confirmSpy)
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Load sample export' }))

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringMatching(/count toward recovery, targets, and records.*Clear imported workouts/))
    expect(mocks.importCsv).not.toHaveBeenCalled()
  })

  it('loads a synthetic sample without fetching private local files', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Load sample export' }))

    await waitFor(() => expect(mocks.importCsv).toHaveBeenCalledOnce())
    const csv = mocks.importCsv.mock.calls[0]?.[0] ?? ''
    expect(csv).toContain('Barbell Bench Press - Medium Grip')
    expect(csv).toContain('Barbell Squat')
    expect(csv).not.toContain('WorkoutExport')
  })

  it('returns focus to the CSV import trigger after a file is selected', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const trigger = screen.getByRole('button', { name: 'Import HypertrophyOS CSV' })
    const input = getCsvInput(container)

    trigger.focus()
    await user.upload(
      input,
      new File(['Date,Exercise,Reps,Weight\n2026-08-18,Barbell Squat,8,80'], 'workouts.csv', {
        type: 'text/csv',
      }),
    )

    await waitFor(() => {
      expect(mocks.importCsv).toHaveBeenCalledOnce()
      expect(document.activeElement).toBe(trigger)
    })
    expect(input.value).toBe('')
  })

  it('previews Strong history before changing data and uses the selected weight unit on confirmation', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2026-10-12 07:00:00,Push,45m,Bench Press (Barbell),1,100,8'

    await user.upload(getExternalCsvInput(container), new File([csv], 'strong.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/Strong export: 1 workout and 1 set found/)).toBeVisible()
    expect(mocks.importExternal).not.toHaveBeenCalled()
    await user.selectOptions(screen.getByLabelText('Weight unit in this Strong CSV'), 'lb')
    expect(mocks.importExternal).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Import matched sets' }))
    await waitFor(() => expect(mocks.importExternal).toHaveBeenCalledWith(csv, 'lb', new Map()))
    expect(await screen.findByText('Imported 1 set across 1 workout.')).toBeVisible()
  })

  it('does not offer to import an external CSV when every exercise name is unmatched', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2026-10-12 07:00:00,Push,45m,Mystery Lift,1,100,8'
    await user.upload(getExternalCsvInput(container), new File([csv], 'strong.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/0 sets match the exercise library/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Import matched sets' })).toBeDisabled()
    expect(mocks.importExternal).not.toHaveBeenCalled()
  })

  it('lets an unmatched exercise be mapped in preview before importing its sets', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps\n2026-10-12 07:00:00,Push,45m,Mystery Lift,1,100,8'
    await user.upload(getExternalCsvInput(container), new File([csv], 'strong.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/0 sets match the exercise library/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Match Mystery Lift' }))
    await user.type(screen.getByLabelText('Search library exercise for Mystery Lift'), 'bench press')
    await user.click(screen.getByRole('button', { name: /Bench Press \(Barbell\)/ }))
    expect(screen.getByText(/1 set matches the exercise library/)).toBeVisible()
    expect(screen.getByText('Mystery Lift → Bench Press (Barbell)')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Import matched sets' }))
    await waitFor(() => expect(mocks.importExternal).toHaveBeenCalledWith(
      csv, 'kg', new Map([['Mystery Lift', 'exercise-1']]),
    ))
  })

  it('can find an unknown exercise beyond the first 50 names in a large preview', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const header = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps'
    const rows = Array.from({ length: 60 }, (_, index) =>
      `2026-10-12 07:00:00,Push,45m,Mystery Lift ${index + 1},${index + 1},100,8`)
    await user.upload(getExternalCsvInput(container), new File([[header, ...rows].join('\n')], 'strong.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/60 exercise names need a match/)).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Match Mystery Lift 59' })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Find an unmatched exercise'), 'Mystery Lift 59')
    expect(screen.getByRole('button', { name: 'Match Mystery Lift 59' })).toBeVisible()
  })

  it('previews a FitNotes iOS workout and imports only after confirmation', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind\n2026-10-01,Bench Press (Barbell),Chest,80,,8,,,,Paused,wr'
    await user.upload(getExternalCsvInput(container), new File([csv], 'fitnotes.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/FitNotes iOS export: 1 workout and 1 set found/)).toBeVisible()
    expect(screen.queryByLabelText('Weight unit in this Strong CSV')).not.toBeInTheDocument()
    expect(mocks.importExternal).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Import matched sets' }))
    await waitFor(() => expect(mocks.importExternal).toHaveBeenCalledWith(csv, 'kg', new Map()))
  })

  it('previews a FitNotes Android spreadsheet export before adding it', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment\n2026-10-01,Bench Press (Barbell),Chest,80,kg,8,,,,Paused'
    await user.upload(getExternalCsvInput(container), new File([csv], 'fitnotes-android.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/FitNotes Android export: 1 workout and 1 set found/)).toBeVisible()
    expect(screen.queryByLabelText('Weight unit in this Strong CSV')).not.toBeInTheDocument()
    expect(mocks.importExternal).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Import matched sets' }))
    await waitFor(() => expect(mocks.importExternal).toHaveBeenCalledWith(csv, 'kg', new Map()))
  })

  it('previews a Fitbod export through the other-app import control', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier\n2026-10-03 07:00:00 +0000,Bench Press (Barbell),8,80,0,0,0,0,false,Working set,1'
    expect(screen.getByRole('button', { name: 'Choose other app CSV' })).toBeVisible()
    await user.upload(getExternalCsvInput(container), new File([csv], 'WorkoutExport.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/Fitbod export: 1 workout and 1 set found/)).toBeVisible()
    expect(mocks.importExternal).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Import matched sets' }))
    await waitFor(() => expect(mocks.importExternal).toHaveBeenCalledWith(csv, 'kg', new Map()))
  })

  it('previews a StrongLifts export before importing its numbered sets', async () => {
    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const csv = 'Date (yyyy/mm/dd),Start Time (h:mm),Workout Name,Duration (hours),Exercise,Set 1 (KG),Set 1 (Reps)\n' +
      '2026/10/03,7:00 AM,A,0.75,Bench Press (Barbell),80,5'
    await user.upload(getExternalCsvInput(container), new File([csv], 'stronglifts.csv', { type: 'text/csv' }))

    expect(await screen.findByText(/StrongLifts export: 1 workout and 1 set found/)).toBeVisible()
    expect(screen.queryByLabelText('Weight unit in this Strong CSV')).not.toBeInTheDocument()
    expect(mocks.importExternal).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Import matched sets' }))
    await waitFor(() => expect(mocks.importExternal).toHaveBeenCalledWith(csv, 'kg', new Map()))
  })

  it('asks for confirmation and does not restore when the destructive restore is cancelled', async () => {
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()
    const { container } = render(<Settings />)

    await user.upload(
      getBackupInput(container),
      new File(['backup payload'], 'hypertrophyos-backup.json', { type: 'application/json' }),
    )

    expect(confirmMock).toHaveBeenCalledOnce()
    expect(confirmMock).toHaveBeenCalledWith(RESTORE_CONFIRMATION)
    expect(RESTORE_CONFIRMATION).toContain('saved workout templates')
    expect(RESTORE_CONFIRMATION).toContain('programs and current-cycle changes')
    expect(RESTORE_CONFIRMATION).toContain('gym profiles and equipment')
    expect(mocks.restoreBackup).not.toHaveBeenCalled()
    expect(getBackupInput(container).value).toBe('')
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Restore backup' }))
    })
    expect(screen.getByRole('button', { name: 'Restore backup' })).toBeEnabled()
    expect(screen.queryByText(/Restored \d+ sets/)).not.toBeInTheDocument()
  })

  it('restores a confirmed backup, shows progress, and reports restored records', async () => {
    const confirmMock = vi.fn().mockReturnValue(true)
    vi.stubGlobal('confirm', confirmMock)

    let resolveRestore: (result: BackupRestoreResult) => void = () => undefined
    const restorePromise = new Promise<BackupRestoreResult>((resolve) => {
      resolveRestore = resolve
    })
    mocks.restoreBackup.mockReturnValue(restorePromise)

    const user = userEvent.setup()
    const { container } = render(<Settings />)
    const input = getBackupInput(container)
    await user.upload(
      input,
      new File(['{"backup":true}'], 'hypertrophyos-backup.json', { type: 'application/json' }),
    )

    await waitFor(() => expect(mocks.restoreBackup).toHaveBeenCalledWith('{"backup":true}'))
    expect(confirmMock).toHaveBeenCalledWith(RESTORE_CONFIRMATION)
    expect(screen.getByRole('button', { name: 'Restoring...' })).toBeDisabled()

    resolveRestore(RESTORED_COUNTS)

    expect(
      await screen.findByText(
        'Restored 12 sets with 7 grouped bouts, 3 workouts, 2 programs, 4 templates, 1 current-cycle override, 2 custom exercises, 3 exercise feedback records, 1 gym profile, 5 body snapshots, and 6 photos.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Restore backup' })).toBeEnabled()
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Restore backup' }))
    })
    expect(input.value).toBe('')
  })
})

/*
 * The existing tests cover backup, restore, CSV, photos and storage - every IO and destructive
 * path, including a cancelled confirmation. None of them touches units or bodyweight, which is the
 * one thing on this screen that feeds the rest of the app: bodyweight is stored in kg and used by
 * every bodyweight-loaded est-1RM.
 *
 * A conversion bug of exactly this shape was live in `BodyCompositionWidget` on 2026-09-07, so the
 * behaviour is pinned here even though it was already correct.
 */
describe('Settings units and bodyweight', () => {
  beforeEach(() => {
    mocks.settings.units = 'kg'
    mocks.settings.bodyweightKg = 80
    mocks.inspectStorageEstimate.mockReset().mockResolvedValue({
      usageBytes: 50_000_000,
      quotaBytes: 100_000_000,
      percentUsed: 50,
    })
    mocks.inspectStoragePersistence.mockReset().mockResolvedValue('best-effort')
    mocks.requestStoragePersistence.mockReset().mockResolvedValue('persistent')
    vi.mocked(updateSettings).mockReset().mockResolvedValue(undefined)
  })

  it('changes only the display unit, never the stored weight', async () => {
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Pounds' }))

    /*
     * The stored value is canonical kg. Writing a bodyweight here as well would either double-
     * convert it or overwrite it with the number that happened to be on screen.
     */
    expect(updateSettings).toHaveBeenCalledWith({ units: 'lb' })
    expect(updateSettings).not.toHaveBeenCalledWith(expect.objectContaining({ bodyweightKg: expect.anything() }))
  })

  it('shows the stored weight converted into the unit in use', async () => {
    mocks.settings.units = 'lb'
    await renderSettingsAndWaitForStorage()

    // 80 kg is about 176.4 lb. Showing "80" under a pounds label would make the lifter 36 kg lighter.
    const field = screen.getByRole('spinbutton', { name: 'Bodyweight (pounds)' })
    expect(Number((field as HTMLInputElement).value)).toBeCloseTo(176.4, 1)
  })

  it('stores a pounds entry as kilograms', async () => {
    mocks.settings.units = 'lb'
    const user = userEvent.setup()
    render(<Settings />)

    const field = screen.getByRole('spinbutton', { name: 'Bodyweight (pounds)' })
    await user.clear(field)
    await user.type(field, '220.5')
    await user.tab()

    const call = vi.mocked(updateSettings).mock.calls.at(-1)?.[0] as { bodyweightKg?: number }
    expect(call?.bodyweightKg).toBeCloseTo(220.5 * 0.45359237, 5)
  })

  it('stores a valid rest default and normalizes an invalid one to zero', async () => {
    const user = userEvent.setup()
    render(<Settings />)
    const field = screen.getByRole('spinbutton', { name: 'Default rest (seconds)' })

    await user.clear(field)
    await user.type(field, '120')
    await user.tab()
    expect(updateSettings).toHaveBeenCalledWith({ defaultRestSeconds: 120 })

    vi.mocked(updateSettings).mockClear()
    fireEvent.change(field, { target: { value: '-5' } })
    fireEvent.blur(field)

    expect(updateSettings).toHaveBeenCalledWith({ defaultRestSeconds: 0 })
  })

  it('stores zero for an invalid bodyweight entry', async () => {
    await renderSettingsAndWaitForStorage()
    const field = screen.getByRole('spinbutton', { name: 'Bodyweight (kilograms)' })

    fireEvent.change(field, { target: { value: '-5' } })
    fireEvent.blur(field)

    expect(updateSettings).toHaveBeenCalledWith({ bodyweightKg: 0 })
  })

  it('names the unit in the accessible name of the bodyweight field', async () => {
    mocks.settings.units = 'lb'
    await renderSettingsAndWaitForStorage()

    // Already correct here, unlike the three weight inputs fixed on 2026-09-07 - pinned so it stays.
    expect(screen.getByRole('spinbutton', { name: 'Bodyweight (pounds)' })).toBeVisible()
    expect(screen.queryByRole('spinbutton', { name: 'Bodyweight' })).toBeNull()
  })
})

describe('Settings barbell unit nudge', () => {
  const kgPlan = { ...mocks.plan }
  afterEach(() => {
    mocks.settings.units = 'kg'
    mocks.plan = { ...kgPlan }
    mocks.updatePlanConfig.mockReset()
  })

  it('offers pound plates to a pounds lifter still on the standard kg setup', async () => {
    mocks.settings.units = 'lb'
    mocks.updatePlanConfig.mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<Settings />)

    await user.click(screen.getByRole('button', { name: 'Use standard lb plates' }))

    expect(mocks.updatePlanConfig).toHaveBeenCalledWith({
      activeGymProfileId: null,
      ...standardBarbellEquipmentKg('lb'),
    })
  })

  it('says nothing when units and plates agree, or when the plates are custom', () => {
    const { unmount } = render(<Settings />)
    expect(screen.queryByRole('button', { name: /Use standard (kg|lb) plates/ })).not.toBeInTheDocument()
    unmount()

    mocks.settings.units = 'lb'
    mocks.plan = { ...kgPlan, availablePlatesKg: [20, 10, 5] }
    render(<Settings />)
    expect(screen.queryByRole('button', { name: /Use standard (kg|lb) plates/ })).not.toBeInTheDocument()
  })
})

describe('Settings in the native iOS app', () => {
  afterEach(() => {
    mocks.native = false
  })

  it('opens the license notices inside the app instead of a bare text file', () => {
    render(<Settings />)
    expect(screen.getByRole('link', { name: 'Open-source licenses' })).toHaveAttribute('href', '/settings/licenses')
  })

  it('keeps the web controls in the browser build', () => {
    render(<Settings />)
    expect(screen.getByRole('heading', { name: 'Install' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'On this iPhone' })).not.toBeInTheDocument()
  })

  it('replaces browser install, storage, and photo-cache controls with an on-device note', () => {
    mocks.native = true
    render(<Settings />)
    expect(screen.getByRole('heading', { name: 'On this iPhone' })).toBeVisible()
    expect(screen.getByText(/Deleting the app deletes this data/)).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Install' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Protect local data/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear saved exercise photos' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Export backup' })).toBeVisible()
  })

  it('uses app-specific privacy and erase copy in the iPhone app', async () => {
    mocks.native = true
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)
    const user = userEvent.setup()
    render(<Settings />)

    expect(screen.getByText(/Training and body data are stored inside this app on this iPhone/)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Erase this app’s data' })).toBeVisible()
    expect(screen.getByText(/It cannot remove downloaded backups, other devices' data, or host logs\./)).toBeVisible()
    expect(screen.queryByText(/this browser|other HypertrophyOS tabs|browser settings/i)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Erase local data' }))
    expect(confirmMock.mock.calls[0]?.[0]).toContain('from the HypertrophyOS app on this iPhone')
    expect(confirmMock.mock.calls[0]?.[0]).toContain('the app’s bundled files are not deleted')
    expect(confirmMock.mock.calls[0]?.[0]).not.toContain('browser')
    expect(confirmMock.mock.calls[0]?.[0]).not.toContain('cached public app assets')
    expect(mocks.eraseLocalData).not.toHaveBeenCalled()
  })

  it('gives app-specific guidance when native erasure fails', async () => {
    mocks.native = true
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    mocks.eraseLocalData.mockRejectedValueOnce(new Error('database blocked'))
    const onErased = vi.fn()
    const user = userEvent.setup()
    render(<Settings onLocalDataErased={onErased} />)

    await user.click(screen.getByRole('button', { name: 'Erase local data' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not finish erasing app data. Restart HypertrophyOS, then retry.',
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent(/browser|tabs/i)
    expect(onErased).not.toHaveBeenCalled()
  })
})

describe('Settings Apple Health', () => {
  beforeEach(() => {
    vi.mocked(updateSettings).mockReset().mockResolvedValue(undefined)
    health.available = false
    health.granted = true
    health.connect.mockReset().mockImplementation(async () => health.granted)
  })
  afterEach(() => {
    health.available = false
  })

  it('is hidden where Apple Health is unavailable (web, iPad without Health)', async () => {
    render(<Settings />)
    await act(async () => {})
    expect(screen.queryByRole('button', { name: 'Save workouts to Apple Health' })).toBeNull()
  })

  it('asks Health for permission before saving the opt-in', async () => {
    health.available = true
    render(<Settings />)
    const toggle = await screen.findByRole('button', { name: 'Save workouts to Apple Health' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(toggle)
    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ appleHealthEnabled: true }))
    expect(health.connect).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Finished workouts will be saved to Apple Health.')).toBeVisible()
  })

  it('leaves it off and explains how to allow it when Health refuses', async () => {
    health.available = true
    health.granted = false
    render(<Settings />)
    fireEvent.click(await screen.findByRole('button', { name: 'Save workouts to Apple Health' }))
    expect(await screen.findByText(/did not allow saving workouts/)).toBeVisible()
    expect(updateSettings).not.toHaveBeenCalledWith({ appleHealthEnabled: true })
  })
})
