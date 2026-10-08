// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMuscleScoreSeries, useRecovery, useStrength, useStrengthSeries } from '../../ui/hooks'
import {
  createBodyMetric,
  createProgressPhoto,
  deleteBodyMetric,
  deleteProgressPhoto,
  MAX_PROGRESS_PHOTO_FILE_BYTES,
} from '../../db/operations'
import { reportError, surface } from '../../ui/errors'
import { localDayKey } from '../../lib/date'
import type { BodyMetric, MuscleRecoveryState, ProgressPhoto } from '../../types'
import Body from './Body'
import MuscleStrengthDetail from './MuscleStrengthDetail'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

beforeEach(() => {
  vi.mocked(useLiveQuery).mockReset().mockReturnValue([])
  vi.mocked(useRecovery).mockReset().mockReturnValue([])
  vi.mocked(useStrength).mockReset().mockReturnValue(undefined)
  vi.mocked(useStrengthSeries).mockReset().mockReturnValue(undefined)
  vi.mocked(useMuscleScoreSeries).mockReset().mockReturnValue(undefined)
  vi.mocked(createBodyMetric).mockReset().mockResolvedValue('bm-test')
  vi.mocked(createProgressPhoto).mockReset().mockResolvedValue('pp-test')
  vi.mocked(deleteBodyMetric).mockReset().mockResolvedValue(undefined)
  vi.mocked(deleteProgressPhoto).mockReset().mockResolvedValue(undefined)
  vi.mocked(reportError).mockReset()
  vi.mocked(surface).mockReset()
})

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('../../db/db', () => ({
  db: {},
}))

vi.mock('../../db/operations', () => ({
  createBodyMetric: vi.fn(),
  createProgressPhoto: vi.fn(),
  deleteBodyMetric: vi.fn(),
  deleteProgressPhoto: vi.fn(),
  filterProgressPhotosAt: vi.fn((photos: Array<{ takenAt: number }>, asOf: number) =>
    photos.filter((photo) => photo.takenAt <= asOf),
  ),
  listProgressPhotos: vi.fn(),
  MAX_PROGRESS_PHOTO_FILE_BYTES: 6_000_000,
}))

vi.mock('../../ui/errors', () => ({
  reportError: vi.fn(),
  surface: vi.fn(),
}))

vi.mock('../../ui/hooks', () => ({
  useMuscleScoreSeries: vi.fn(),
  useRecovery: vi.fn(),
  useStrength: vi.fn(),
  useStrengthSeries: vi.fn(),
}))

function recoveryState(muscleGroupId: number, recoveredPct: number): MuscleRecoveryState {
  return {
    muscleGroupId,
    fatigue: 1 - recoveredPct / 100,
    recoveredPct,
    lastTrainedAt: null,
  }
}

function metric(id: string, loggedAt: number, bodyweightKg: number | null, bodyFatPct: number | null = null): BodyMetric {
  return {
    id,
    loggedAt,
    bodyweightKg,
    bodyFatPct,
    chestCm: null,
    waistCm: null,
    hipsCm: null,
    armCm: null,
    thighCm: null,
    note: null,
  }
}

const TINY_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

function photo(
  id: string,
  takenAt: number,
  pose: ProgressPhoto['pose'] = 'front',
  createdAt = takenAt,
  imageDataUrl = TINY_PNG_DATA_URL,
): ProgressPhoto {
  return {
    id,
    takenAt,
    pose,
    imageDataUrl,
    note: null,
    createdAt,
  }
}

function fileWithSize(type: string, size: number): File {
  const file = new File(['photo'], 'photo', { type })
  Object.defineProperty(file, 'size', { configurable: true, value: size })
  return file
}

function progressPhotoInput(): HTMLInputElement {
  return document.querySelector('input[type="file"]') as HTMLInputElement
}

function mockCompositionQueries(rows: BodyMetric[], units: 'kg' | 'lb'): void {
  vi.mocked(useLiveQuery).mockImplementation((query) =>
    String(query).includes('bodyMetrics') ? rows : ({ units } as never),
  )
}

function renderBody({ withMuscleDetail = false, initialEntry = '/body' }: { withMuscleDetail?: boolean; initialEntry?: string } = {}) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/body" element={<Body />} />
        <Route
          path="/body/muscle/:muscleId"
          element={withMuscleDetail ? <MuscleStrengthDetail /> : <h1>Muscle detail route</h1>}
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Body recovery and muscle navigation', () => {
  it('wraps the four body views at phone widths before using the single-row layout', () => {
    renderBody()

    const viewSwitcher = screen.getByRole('button', { name: 'Recovery' }).parentElement
    expect(viewSwitcher).toHaveClass('grid-cols-2', 'w-full', 'min-[412px]:inline-flex')
    expect(screen.getByRole('button', { name: 'Photos' })).toHaveClass('w-full', 'min-[412px]:w-auto')
  })

  it('shows a loading state while recovery data is unresolved', () => {
    vi.mocked(useRecovery).mockReturnValue(undefined)
    vi.mocked(useLiveQuery).mockReturnValue(undefined)

    renderBody()

    expect(screen.getByRole('status', { name: 'Loading recovery' })).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Front muscle recovery' })).not.toBeInTheDocument()
  })

  it('shows a loading state while body composition data is unresolved', () => {
    vi.mocked(useLiveQuery).mockReturnValue(undefined)

    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getByRole('status', { name: 'Loading body composition' })).toBeVisible()
    expect(screen.queryByText('No body snapshots yet')).not.toBeInTheDocument()
  })

  it('shows a loading state while strength data is unresolved', () => {
    renderBody({ initialEntry: '/body?view=strength' })

    expect(screen.getByRole('status', { name: 'Loading strength' })).toBeVisible()
    expect(screen.queryByText('Overall strength score')).not.toBeInTheDocument()
  })

  it('opens directly on the composition view when requested by the dashboard', () => {
    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getByRole('button', { name: 'Composition' })).toHaveClass('bg-accent')
    expect(screen.getByText('Trends')).toBeVisible()
    expect(screen.getByText('Not enough weight history')).toBeVisible()
    expect(screen.getByText('Add another snapshot to see a weight trend.')).toBeVisible()
    expect(screen.getByText('Not enough body-fat history')).toBeVisible()
    expect(screen.getByText('Add another snapshot with body-fat data to see a trend.')).toBeVisible()
    expect(screen.getByText('No body snapshots yet')).toBeVisible()
    expect(screen.getByText('Your body history is empty because no snapshot has been saved.')).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Front muscle recovery' })).not.toBeInTheDocument()
  })

  it('renders recovery values by region and lets the user return to the body map after changing views', async () => {
    const user = userEvent.setup()
    vi.mocked(useRecovery).mockReturnValue([
      recoveryState(1, 35),
      recoveryState(2, 92),
      recoveryState(3, 90),
      recoveryState(4, 89),
      recoveryState(9, 68),
    ])

    renderBody()

    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'Back muscle recovery' })).toBeVisible()
    expect(screen.getByText('Push')).toBeVisible()
    expect(screen.getByText('Pull')).toBeVisible()
    expect(screen.getByText('Legs')).toBeVisible()
    expect(screen.getByText('Core')).toBeVisible()
    expect(screen.getByText('35%')).toBeVisible()
    expect(screen.getByText('92%')).toBeVisible()
    expect(screen.getByText('90%')).toBeVisible()
    expect(screen.getByText('89%')).toBeVisible()
    expect(screen.getByText('68%')).toBeVisible()
    expect(screen.getByText('fresh muscle groups').previousElementSibling).toHaveTextContent('2/14')

    await user.click(screen.getByRole('button', { name: 'Strength' }))
    expect(screen.queryByRole('img', { name: 'Front muscle recovery' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Recovery' }))
    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeVisible()
  })

  it('drills from a per-muscle strength row into that muscle detail route', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 71,
      perMuscle: [{ muscleGroupId: 1, score: 71 }],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])

    renderBody()
    await user.click(screen.getByRole('button', { name: 'Strength' }))

    const chestLink = screen.getByRole('link', { name: /Chest.*71/ })
    expect(chestLink).toHaveAttribute('href', '/body/muscle/1')

    await user.click(chestLink)

    expect(screen.getByRole('heading', { name: 'Muscle detail route' })).toBeVisible()
  })

  it('shows the selected muscle score, trend empty state, and est-1RM explanation in muscle detail', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 71,
      perMuscle: [{ muscleGroupId: 1, score: 71 }],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody({ withMuscleDetail: true })
    await user.click(screen.getByRole('button', { name: 'Strength' }))
    await user.click(screen.getByRole('link', { name: /Chest.*71/ }))

    expect(screen.getByRole('heading', { name: 'Chest' })).toBeVisible()
    expect(screen.getByText('Current Chest strength').previousElementSibling).toHaveTextContent('71')
    expect(screen.getByText('Strength score over time')).toBeVisible()
    expect(screen.getByText('Not enough history for this trend')).toBeVisible()
    expect(screen.getByText('Log more workouts in this range to see the trend.')).toBeVisible()
    expect(
      screen.getByText('Based on recent weighted lifts for Chest, normalized to bodyweight and faded over time.'),
    ).toBeVisible()
  })

  it('returns from strength detail to the recovery body map', async () => {
    const user = userEvent.setup()
    vi.mocked(useRecovery).mockReturnValue([recoveryState(1, 35)])
    vi.mocked(useStrength).mockReturnValue({
      overall: 71,
      perMuscle: [{ muscleGroupId: 1, score: 71 }],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody({ withMuscleDetail: true })
    await user.click(screen.getByRole('button', { name: 'Strength' }))
    await user.click(screen.getByRole('link', { name: /Chest.*71/ }))
    expect(screen.getByRole('heading', { name: 'Chest' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByRole('button', { name: 'Recovery' })).toHaveClass('bg-accent')
    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeVisible()
    expect(screen.getByRole('img', { name: 'Back muscle recovery' })).toBeVisible()
  })

  it('explains that weighted sets are needed when no muscle groups have a score', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 0,
      perMuscle: [],
      perExercise: new Map(),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody({ withMuscleDetail: true })
    await user.click(screen.getByRole('button', { name: 'Strength' }))

    expect(screen.getByText('Overall strength score').previousElementSibling).toHaveTextContent('—')
    expect(screen.getByText(
      'Region-weighted across all 14 groups; groups without recent scores count as zero.',
    )).toBeVisible()
    expect(screen.getByText('No strength score yet. Log weighted sets to build it.')).toBeVisible()
    expect(screen.getByText('0/14 muscle groups scored — tap a muscle for its trend.')).toBeVisible()

    const chestLink = screen.getByRole('link', { name: /^Chest —$/ })
    expect(chestLink).toBeEnabled()
    await user.click(chestLink)

    expect(screen.getByRole('heading', { name: 'Chest' })).toBeVisible()
    expect(screen.getByText('Current Chest strength').previousElementSibling).toHaveTextContent('—')
  })

  it('shows a rounded zero aggregate when valid strength data exists', async () => {
    const user = userEvent.setup()
    vi.mocked(useStrength).mockReturnValue({
      overall: 0,
      perMuscle: [{ muscleGroupId: 1, score: 1 }],
      perExercise: new Map([['bench-press', 1]]),
    })
    vi.mocked(useStrengthSeries).mockReturnValue([])
    vi.mocked(useMuscleScoreSeries).mockReturnValue([])

    renderBody()
    await user.click(screen.getByRole('button', { name: 'Strength' }))

    expect(screen.getByText('Overall strength score').previousElementSibling).toHaveTextContent('0')
    expect(screen.queryByText('No strength score yet. Log weighted sets to build it.')).not.toBeInTheDocument()
    expect(screen.getByText('1/14 muscle groups scored — tap a muscle for its trend.')).toBeVisible()
  })
})

describe('Body metric and date input boundaries', () => {
  it('does not save a blank metric form', async () => {
    const user = userEvent.setup()
    mockCompositionQueries([], 'kg')

    renderBody({ initialEntry: '/body?view=composition' })
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(createBodyMetric).not.toHaveBeenCalled()
    expect(screen.getByText('Add a value first.')).toBeVisible()
  })

  it('does not save malformed metric input and gives safe validation copy', () => {
    mockCompositionQueries([], 'kg')

    renderBody({ initialEntry: '/body?view=composition' })
    const input = screen.getAllByRole('spinbutton')[0] as HTMLInputElement
    input.setAttribute('type', 'text')
    fireEvent.change(input, { target: { value: '82 kg' } })
    fireEvent.submit(input.closest('form') as HTMLFormElement)

    expect(createBodyMetric).not.toHaveBeenCalled()
    expect(screen.getByText('Use non-negative numbers for body metrics.')).toBeVisible()
  })

  it('saves zero and decimal values while converting a pound entry to kilograms', async () => {
    const morning = new Date(2026, 7, 27, 8).getTime()
    vi.spyOn(Date, 'now').mockReturnValue(morning)
    const user = userEvent.setup()
    mockCompositionQueries([], 'lb')

    renderBody({ initialEntry: '/body?view=composition' })
    const inputs = screen.getAllByRole('spinbutton')
    await user.type(inputs[0] as HTMLElement, '220.5')
    await user.type(inputs[1] as HTMLElement, '0')
    await user.type(inputs[2] as HTMLElement, '32.5')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createBodyMetric).toHaveBeenCalledTimes(1))
    const input = vi.mocked(createBodyMetric).mock.calls[0]?.[0]
    expect(input?.bodyweightKg).toBeCloseTo(220.5 * 0.45359237, 5)
    expect(input?.bodyFatPct).toBe(0)
    // Pound users type measurements in inches; storage stays centimeters.
    expect(screen.getByLabelText(/Chest/)).toBeInTheDocument()
    expect(input?.chestCm).toBeCloseTo(32.5 * 2.54, 5)
    expect(input?.loggedAt).toBe(morning)
    expect(localDayKey(input?.loggedAt ?? 0)).toBe(localDayKey(morning))
  })

  it('does not save a negative metric and gives safe validation copy', async () => {
    mockCompositionQueries([], 'kg')

    renderBody({ initialEntry: '/body?view=composition' })
    const input = screen.getAllByRole('spinbutton')[1] as HTMLInputElement
    fireEvent.change(input, { target: { value: '-5' } })
    fireEvent.submit(input.closest('form') as HTMLFormElement)

    expect(createBodyMetric).not.toHaveBeenCalled()
    expect(screen.getByText('Use non-negative numbers for body metrics.')).toBeVisible()
  })

  it('shows stored centimeter measurements in inches for a pound user', () => {
    const now = Date.now()
    mockCompositionQueries([{ ...metric('today', now, 80), waistCm: 81.28 }], 'lb')

    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getAllByText('32 in').length).toBeGreaterThan(0)
    expect(screen.queryByText(/81\.3 cm/)).not.toBeInTheDocument()
  })

  it('keeps local-today metrics visible while excluding future rows from composition', () => {
    const now = Date.now()
    mockCompositionQueries([
      metric('future', now + 60_000, 99),
      metric('today', now, 80),
    ], 'kg')

    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getByText('Entries').nextElementSibling).toHaveTextContent('1')
    expect(screen.getAllByText('80 kg')).toHaveLength(2)
    expect(screen.queryByText('99 kg')).not.toBeInTheDocument()
  })

  it('reveals a future snapshot when its timestamp arrives without another database write', () => {
    vi.useFakeTimers()
    const now = new Date(2026, 8, 26, 12).getTime()
    vi.setSystemTime(now)
    mockCompositionQueries([metric('future', now + 60_000, 99)], 'kg')

    renderBody({ initialEntry: '/body?view=composition' })

    expect(screen.getByText('Entries').nextElementSibling).toHaveTextContent('0')
    expect(screen.queryByText('99 kg')).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(60_000)
    })

    expect(screen.getByText('Entries').nextElementSibling).toHaveTextContent('1')
    expect(screen.getAllByText('99 kg')).toHaveLength(2)
  })

  it('distinguishes delete actions for recent body snapshots', async () => {
    const user = userEvent.setup()
    mockCompositionQueries([
      metric('older-snapshot', 1_000, 75),
      metric('newer-snapshot', 2_000, 80),
    ], 'kg')
    vi.stubGlobal('confirm', vi.fn(() => true))

    renderBody({ initialEntry: '/body?view=composition' })

    const deleteButtons = screen.getAllByRole('button', { name: /^Delete body snapshot/ })
    expect(deleteButtons).toHaveLength(2)
    expect(deleteButtons[0]).toHaveAccessibleName(/^Delete body snapshot 1 from/)
    expect(deleteButtons[1]).toHaveAccessibleName(/^Delete body snapshot 2 from/)
    expect(deleteButtons[0]).toHaveTextContent('Delete')

    await user.click(deleteButtons[0]!)

    expect(deleteBodyMetric).toHaveBeenCalledWith('newer-snapshot')
  })
})

describe('Body progress photos', () => {
  it('shows the empty gallery and no comparison when there are no photos', () => {
    renderBody({ initialEntry: '/body?view=photos' })

    expect(screen.getByText('No progress photos yet')).toBeVisible()
    expect(screen.getByText('No front comparison yet')).toBeVisible()
    expect(screen.queryByRole('img', { name: /progress photo/ })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Pose for new progress photo' })).toBeVisible()
    expect(screen.getByRole('combobox', { name: 'Pose to compare progress photos' })).toBeVisible()
  })

  it('shows one photo without offering a before/after comparison and deletes it locally', async () => {
    const user = userEvent.setup()
    vi.mocked(useLiveQuery).mockReturnValue([photo('only', 100)])
    vi.stubGlobal('confirm', vi.fn(() => true))

    renderBody({ initialEntry: '/body?view=photos' })

    expect(screen.getByText('Photos', { selector: ':not(button)' }).nextElementSibling).toHaveTextContent('1')
    expect(screen.getByRole('img', { name: /^Front progress photo from/ })).toBeVisible()
    expect(screen.getByText('No front comparison yet')).toBeVisible()

    await user.click(screen.getByRole('button', { name: /^Delete progress photo 1: Front,/ }))

    expect(deleteProgressPhoto).toHaveBeenCalledWith('only')
    expect(surface).toHaveBeenCalledWith(expect.anything(), 'Could not delete progress photo', expect.any(Function))
  })

  it('distinguishes delete actions for photos that share a pose and calendar date', () => {
    vi.mocked(useLiveQuery).mockReturnValue([
      photo('older-front', 100, 'front'),
      photo('newer-front', 200, 'front'),
    ])

    renderBody({ initialEntry: '/body?view=photos' })

    const deleteButtons = screen.getAllByRole('button', { name: /^Delete progress photo/ })
    expect(deleteButtons).toHaveLength(2)
    expect(deleteButtons[0]).toHaveAccessibleName(/^Delete progress photo 1: Front,/)
    expect(deleteButtons[1]).toHaveAccessibleName(/^Delete progress photo 2: Front,/)
    expect(deleteButtons[0]).toHaveTextContent('Delete')
  })

  it('compares the oldest and newest visible photos in the selected pose', async () => {
    const user = userEvent.setup()
    const newestFront = photo('new-front', 300, 'front', 300, 'data:image/png;base64,new')
    const side = photo('side', 250, 'side')
    const oldestFront = photo('old-front', 100, 'front', 100, 'data:image/png;base64,old')
    const future = photo('future-front', Date.now() + 60_000)
    vi.mocked(useLiveQuery).mockReturnValue([newestFront, side, oldestFront, future])

    renderBody({ initialEntry: '/body?view=photos' })

    expect(screen.getByText('Photos', { selector: ':not(button)' }).nextElementSibling).toHaveTextContent('3')
    expect(screen.getByRole('img', { name: 'Before front progress photo' })).toHaveAttribute('src', 'data:image/png;base64,old')
    expect(screen.getByRole('img', { name: 'After front progress photo' })).toHaveAttribute('src', 'data:image/png;base64,new')

    await user.selectOptions(screen.getAllByRole('combobox')[1] as HTMLElement, 'side')

    expect(screen.getByText('No side comparison yet')).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Before side progress photo' })).not.toBeInTheDocument()
  })

  it('reveals a future photo when its date arrives without another database update', () => {
    vi.useFakeTimers()
    const now = new Date(2026, 8, 26, 12).getTime()
    vi.setSystemTime(now)
    vi.mocked(useLiveQuery).mockReturnValue([photo('future-front', now + 60_000)])

    renderBody({ initialEntry: '/body?view=photos' })

    expect(screen.getByText('Photos', { selector: ':not(button)' }).nextElementSibling).toHaveTextContent('0')
    expect(screen.queryByRole('img', { name: /progress photo/ })).not.toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(60_000)
    })

    expect(screen.getByText('Photos', { selector: ':not(button)' }).nextElementSibling).toHaveTextContent('1')
    expect(screen.getByRole('img', { name: /^Front progress photo from/ })).toBeVisible()
  })

  it('rejects unsupported and over-limit files before any local save', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderBody({ initialEntry: '/body?view=photos' })
    const input = progressPhotoInput()

    await user.upload(input, fileWithSize('image/png', 1))
    await user.upload(input, fileWithSize('image/svg+xml', 1))
    expect(screen.getByText('Choose a PNG, JPEG, WebP, or GIF image. No photo was saved.')).toBeVisible()
    expect(createProgressPhoto).not.toHaveBeenCalled()
    expect(input).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Choose a photo first. No photo was saved.')).toBeVisible()
    expect(createProgressPhoto).not.toHaveBeenCalled()

    await user.upload(input, fileWithSize('image/png', MAX_PROGRESS_PHOTO_FILE_BYTES + 1))
    expect(screen.getByText('Choose an image 6 MB or smaller. No photo was saved.')).toBeVisible()
    expect(createProgressPhoto).not.toHaveBeenCalled()
    expect(input).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Choose a photo first. No photo was saved.')).toBeVisible()
    expect(createProgressPhoto).not.toHaveBeenCalled()
  })

  it('accepts a file exactly at the 6 MB boundary and cleans up after saving', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderBody({ initialEntry: '/body?view=photos' })
    const input = progressPhotoInput()

    await user.upload(input, fileWithSize('image/png', MAX_PROGRESS_PHOTO_FILE_BYTES))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createProgressPhoto).toHaveBeenCalledTimes(1))
    expect(input).toHaveValue('')
    expect(screen.getByText('Saved photo.')).toBeVisible()
  })

  it('reports a read failure safely without creating a photo or exposing the raw error', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderBody({ initialEntry: '/body?view=photos' })
    const input = progressPhotoInput()
    await user.upload(input, fileWithSize('image/png', 1))

    const reader = {
      result: null as string | null,
      onerror: null as (() => void) | null,
      onload: null as (() => void) | null,
      readAsDataURL: vi.fn(),
    }
    reader.readAsDataURL.mockImplementation(() => reader.onerror?.())
    vi.stubGlobal('FileReader', vi.fn(function MockFileReader() {
      return reader
    }))

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(reportError).toHaveBeenCalledWith(
        expect.any(Error),
        'Could not save progress photo',
        expect.objectContaining({ label: 'Retry' }),
      ),
    )
    expect(createProgressPhoto).not.toHaveBeenCalled()
    expect(screen.queryByText('Could not read photo file.')).not.toBeInTheDocument()
  })
})

/*
 * The existing tests already cover a blank form being refused, malformed and negative input, and a
 * pound entry converting to kilograms - including that a typed `0` is SAVED as 0, because zero is a
 * real measurement. None of that is restated.
 *
 * What none of them covers is the other half of that distinction: a field left BLANK must arrive as
 * `null`, not 0. A 0% body fat or a 0 cm waist recorded as a measurement would be carried into the
 * trends and deltas on this very screen as though the lifter had measured it.
 *
 * Two things were checked here on 2026-09-07 and are NOT defects: `MetricStat` compares two
 * already-converted display values, and a latest-null with a non-null previous is unreachable
 * because `latestPair` reads both from one filtered array.
 */
describe('Body snapshot - a blank field is not a measurement', () => {
  it('saves only the fields that were filled in and leaves the rest null', async () => {
    const morning = new Date(2026, 7, 27, 8).getTime()
    vi.spyOn(Date, 'now').mockReturnValue(morning)
    const user = userEvent.setup()
    mockCompositionQueries([], 'kg')

    renderBody({ initialEntry: '/body?view=composition' })
    // Weight only. Everything else is left untouched.
    await user.type(screen.getAllByRole('spinbutton')[0] as HTMLElement, '80')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(createBodyMetric).toHaveBeenCalledTimes(1))
    const input = vi.mocked(createBodyMetric).mock.calls[0]?.[0]
    expect(input?.bodyweightKg).toBeCloseTo(80, 5)
    expect(input?.bodyFatPct).toBeNull()
    expect(input?.chestCm).toBeNull()
    expect(input?.waistCm).toBeNull()
    expect(input?.hipsCm).toBeNull()
    expect(input?.armCm).toBeNull()
    expect(input?.thighCm).toBeNull()
  })
})
