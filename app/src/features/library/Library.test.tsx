// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ComponentProps } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createCustomExercise } from '../../db/operations'
import type { Exercise } from '../../types'
import { useCompletedExerciseCounts } from './useCompletedExerciseCounts'
import Library from './Library'

// These tests cover the photo plumbing, which stays in place while photos are switched off.
vi.mock('../../lib/exercisePhotos', () => ({ EXERCISE_PHOTOS_AVAILABLE: true }))

const testData = vi.hoisted(() => {
  const press: Exercise = {
    id: 'incline-dumbbell-press',
    name: 'Incline Dumbbell Press',
    aliases: ['DB Press', 'Élévation DB'],
    force: 'push',
    level: 'intermediate',
    mechanic: 'compound',
    equipment: 'dumbbell',
    category: 'strength',
    instructions: [],
    images: ['incline-dumbbell-press/start.jpg', 'incline-dumbbell-press/end.jpg'],
    muscles: [
      { muscleGroupId: 1, role: 'primary', weight: 1 },
      { muscleGroupId: 3, role: 'secondary', weight: 0.5 },
    ],
    isCustom: false,
    source: 'test',
  }
  const squat: Exercise = {
    id: 'bodyweight-squat',
    name: 'Bodyweight Squat',
    force: 'push',
    level: 'beginner',
    mechanic: 'compound',
    equipment: null,
    category: 'strength',
    instructions: [],
    images: [],
    muscles: [
      { muscleGroupId: 9, role: 'primary', weight: 1 },
      { muscleGroupId: 11, role: 'secondary', weight: 0.5 },
    ],
    isCustom: false,
    source: 'test',
  }
  const bike: Exercise = {
    id: 'stationary-bike',
    name: 'Stationary Bike',
    force: null,
    level: 'beginner',
    mechanic: null,
    equipment: 'machine',
    category: 'cardio',
    instructions: [],
    images: [],
    muscles: [{ muscleGroupId: 9, role: 'primary', weight: 1 }],
    isCustom: false,
    source: 'test',
  }

  return {
    exercises: [press, squat, bike],
    equipment: ['dumbbell'],
  }
})

const baselineExercises = [...testData.exercises]
afterEach(() => {
  testData.exercises.splice(0, testData.exercises.length, ...baselineExercises)
})

const offlineImageMocks = vi.hoisted(() => ({
  cacheImageUrls: vi.fn(),
}))

const errorMocks = vi.hoisted(() => ({
  reportError: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('./useCompletedExerciseCounts', () => ({
  useCompletedExerciseCounts: vi.fn(),
}))

vi.mock('../../db/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../db/content')>()
  return {
    EQUIPMENT: testData.equipment,
    EXERCISES: testData.exercises,
    imageUrl: (path: string) => `/test-images/${path}`,
    // Search behavior must exercise the production normalizer rather than a duplicate in this
    // test, otherwise implementation regressions can pass behind a matching test stub.
    normalizeSearchText: actual.normalizeSearchText,
  }
})

vi.mock('../../db/operations', () => ({
  listCustomExercises: vi.fn().mockResolvedValue([]),
  createCustomExercise: vi.fn(),
  updateCustomExercise: vi.fn(),
}))

vi.mock('../../lib/offlineImages', () => ({
  cacheImageUrls: (...args: unknown[]) => offlineImageMocks.cacheImageUrls(...args),
  LIBRARY_OFFLINE_EXERCISE_LIMIT: 50,
}))

vi.mock('../../ui/errors', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../ui/errors')>()
  return {
    ...actual,
    reportError: (...args: unknown[]) => errorMocks.reportError(...args),
  }
})

function DetailRoute() {
  const location = useLocation()
  return (
    <>
      <h1>Exercise detail</h1>
      <p data-testid="detail-location">{location.pathname}{location.search}</p>
    </>
  )
}

function renderLibrary({
  initialEntries = ['/library'],
  onPick,
  pickMode = false,
}: {
  initialEntries?: string[]
  onPick?: ComponentProps<typeof Library>['onPick']
  pickMode?: boolean
} = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/library" element={<Library onPick={onPick} pickMode={pickMode} />} />
        <Route path="/library/:exerciseId" element={<DetailRoute />} />
      </Routes>
    </MemoryRouter>,
  )
}

function getExerciseCard(name: string) {
  return screen.getByRole('button', { name: new RegExp(name) })
}

describe('Library exercise entries', () => {
  beforeEach(() => {
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
    vi.mocked(useCompletedExerciseCounts).mockReset().mockReturnValue(new Map())
    offlineImageMocks.cacheImageUrls.mockReset().mockResolvedValue({
      requested: 2,
      saved: 2,
      failed: 0,
      unsupported: false,
    })
    errorMocks.reportError.mockReset()
    vi.mocked(createCustomExercise).mockReset().mockResolvedValue('custom-new')
  })

  it('keeps bundled exercises available while custom content is unresolved', () => {
    renderLibrary()

    expect(screen.getByRole('heading', { name: 'Exercise library' })).toBeVisible()
    expect(screen.getByText('Showing 3 of 3 exercises')).toBeVisible()
    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
  })

  it('gives every exercise filter its visible accessible name', () => {
    renderLibrary()

    for (const name of ['Muscle group', 'Equipment', 'Level', 'Mechanic', 'Force', 'Category', 'Sort by']) {
      expect(screen.getByRole('combobox', { name })).toBeVisible()
    }
  })

  it('shows exercises before advanced controls on a narrow screen and reopens them accessibly', async () => {
    const user = userEvent.setup()
    const originalWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 })
    try {
      renderLibrary()

      const filters = screen.getByRole('button', { name: 'Filters' })
      const offline = screen.getByRole('button', { name: /Offline photos/ })
      expect(filters).toHaveAttribute('aria-expanded', 'false')
      expect(offline).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByRole('combobox', { name: 'Muscle group', hidden: true })).not.toBeVisible()
      expect(screen.getByRole('button', { name: 'Save filtered photos offline', hidden: true })).not.toBeVisible()
      expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
      expect(screen.getByRole('combobox', { name: 'Sort by' })).toBeVisible()

      await user.click(filters)
      await user.click(offline)
      expect(filters).toHaveAttribute('aria-expanded', 'true')
      expect(offline).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('combobox', { name: 'Muscle group' })).toBeVisible()
      expect(screen.getByRole('button', { name: 'Save filtered photos offline' })).toBeVisible()

      await user.selectOptions(screen.getByRole('combobox', { name: 'Muscle group' }), '1')
      await user.click(filters)
      expect(filters).toHaveAttribute('aria-expanded', 'false')
      expect(filters).toHaveTextContent('1 active')
      expect(screen.getByText('Muscle: Chest')).toBeVisible()
      await user.click(filters)
      expect(screen.getByRole('combobox', { name: 'Muscle group' })).toHaveValue('1')
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
    }
  })

  it('renders ranked exercises in batches and resets the batch when search changes', async () => {
    const user = userEvent.setup()
    const extras = Array.from({ length: 60 }, (_, index) => ({
      ...testData.exercises[0],
      id: `extra-${index}`,
      name: `Extra exercise ${String(index).padStart(2, '0')}`,
      images: [`extra-${index}/start.jpg`],
    }))
    testData.exercises.push(...extras)
    try {
      vi.mocked(useCompletedExerciseCounts).mockReturnValue(new Map([['extra-59', 300]]))
      renderLibrary()

      // Plain text/DOM queries: role queries compute accessible names for all 50-63 card buttons on
      // every call (~330 ms each in jsdom), which timed this test out on 2-CPU CI runners.
      const cards = () => Array.from(screen.getByRole('list').querySelectorAll('button'))
      const button = (text: string) => {
        const element = screen.getByText(text).closest('button')
        if (!element) throw new Error(`No button with text: ${text}`)
        return element
      }
      expect(screen.getByText('Showing 50 of 63 exercises')).toBeVisible()
      expect(cards()).toHaveLength(50)
      expect(cards()[0]).toHaveTextContent('Extra exercise 59')

      await user.click(button('Save filtered photos offline'))
      expect(button('Saved filtered photos offline')).toBeVisible()
      await user.click(button('Show 13 more exercises'))
      expect(screen.getByText('Showing 63 of 63 exercises')).toBeVisible()
      expect(cards()).toHaveLength(63)
      expect(button('Saved filtered photos offline')).toBeVisible()

      // Paste rather than type: each keystroke re-renders 50 cards, which is slow on CI runners
      // and not what this test is about (batch reset when the search changes).
      await user.click(screen.getByPlaceholderText('Search exercises...'))
      await user.paste('Extra exercise')
      await waitFor(() => expect(screen.getByText('Showing 50 of 60 exercises')).toBeVisible())
      expect(cards()).toHaveLength(50)
      expect(button('Show 10 more exercises')).toBeVisible()

      await user.click(screen.getByLabelText('Clear search'))
      await waitFor(() => expect(screen.getByText('Showing 50 of 63 exercises')).toBeVisible())
      expect(cards()).toHaveLength(50)

      await user.click(button('Show 13 more exercises'))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'alphabetical')
      expect(screen.getByText('Showing 50 of 63 exercises')).toBeVisible()
      expect(cards()).toHaveLength(50)
    } finally {
      testData.exercises.splice(testData.exercises.length - extras.length, extras.length)
    }
  })

  it('starts with completed-workout frequency, shows the count, and allows A–Z sorting', async () => {
    const user = userEvent.setup()
    vi.mocked(useCompletedExerciseCounts).mockReturnValue(new Map([
      ['stationary-bike', 300], ['incline-dumbbell-press', 2],
    ]))
    renderLibrary()

    const names = () => within(screen.getByRole('list')).getAllByRole('button')
      .map((button) => button.textContent ?? '')
    expect(names()[0]).toContain('Stationary Bike')
    expect(getExerciseCard('Stationary Bike')).toHaveTextContent('300 completed workouts')
    expect(getExerciseCard('Incline Dumbbell Press')).toHaveTextContent('2 completed workouts')
    expect(getExerciseCard('Bodyweight Squat')).not.toHaveTextContent('completed workout')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Sort by' }), 'alphabetical')
    expect(names()[0]).toContain('Bodyweight Squat')
    expect(names()[1]).toContain('Incline Dumbbell Press')
    expect(names()[2]).toContain('Stationary Bike')
  })

  it('waits for local history before showing the frequency-ranked list', () => {
    vi.mocked(useCompletedExerciseCounts).mockReturnValue(undefined)
    renderLibrary()

    expect(screen.getByText('Sorting exercise history...')).toBeVisible()
    expect(screen.getByRole('status', { name: 'Ranking exercises from your workout history' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /Incline Dumbbell Press/ })).toBeNull()
  })

  it('shows an accessible empty state when search has no matches', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), 'not an exercise')

    expect(await screen.findByText('No exercises match these filters')).toBeVisible()
    expect(screen.getByText('Try a different search or clear the filters to browse the library.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear search and filters' })).toBeVisible()
  })

  it('treats a punctuation-only search as a real query with no matches', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), '---')

    expect(await screen.findByText('No exercises match these filters')).toBeVisible()
    expect(screen.queryByText('Showing 3 of 3 exercises')).toBeNull()
  })

  it('clears the search and filters from the filtered empty state', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.selectOptions(screen.getByDisplayValue('All equipment'), 'dumbbell')
    await user.type(screen.getByPlaceholderText('Search exercises...'), 'not an exercise')

    await user.click(await screen.findByRole('button', { name: 'Clear search and filters' }))

    await waitFor(() => expect(screen.getByText('Showing 3 of 3 exercises')).toBeVisible())
    expect(screen.getByPlaceholderText('Search exercises...')).toHaveValue('')
    expect(screen.getByDisplayValue('All equipment')).toHaveValue('')
  })

  it('applies active equipment and category filters to the result list', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.selectOptions(screen.getByDisplayValue('All equipment'), 'dumbbell')
    await user.selectOptions(screen.getByDisplayValue('All categories'), 'strength')

    expect(screen.getByText('Showing 1 of 1 exercise')).toBeVisible()
    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bodyweight Squat/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Stationary Bike/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all filters' })).toBeVisible()
    expect(screen.getByText(/Equipment: dumbbell/)).toBeVisible()
    expect(screen.getByText(/Category: strength/)).toBeVisible()
  })

  it('applies every filter control and clears each active filter chip', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.selectOptions(screen.getByDisplayValue('All muscles'), '1')
    await user.selectOptions(screen.getByDisplayValue('All equipment'), 'dumbbell')
    await user.selectOptions(screen.getByDisplayValue('All levels'), 'intermediate')
    await user.selectOptions(screen.getByDisplayValue('All mechanics'), 'compound')
    await user.selectOptions(screen.getByDisplayValue('All forces'), 'push')
    await user.selectOptions(screen.getByDisplayValue('All categories'), 'strength')
    await user.click(screen.getByRole('button', { name: 'Push' }))

    expect(screen.getByText('Showing 1 of 1 exercise')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear muscle filter' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear equipment filter' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear level filter' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear mechanic filter' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear force filter' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear category filter' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Clear movement pattern filter' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Clear muscle filter' }))
    await user.click(screen.getByRole('button', { name: 'Clear equipment filter' }))
    await user.click(screen.getByRole('button', { name: 'Clear level filter' }))
    await user.click(screen.getByRole('button', { name: 'Clear mechanic filter' }))
    await user.click(screen.getByRole('button', { name: 'Clear force filter' }))
    await user.click(screen.getByRole('button', { name: 'Clear category filter' }))
    await user.click(screen.getByRole('button', { name: 'Clear movement pattern filter' }))

    expect(screen.getByText('Showing 3 of 3 exercises')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Clear all filters' })).toBeNull()
  })

  it('toggles a movement pattern filter and exposes its pressed state', async () => {
    const user = userEvent.setup()
    renderLibrary()

    const push = screen.getByRole('button', { name: 'Push' })
    expect(push).toHaveAttribute('aria-pressed', 'false')

    await user.click(push)
    expect(push).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Showing 1 of 1 exercise')).toBeVisible()

    await user.click(push)
    expect(push).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Showing 3 of 3 exercises')).toBeVisible()
  })

  it('shows an exercise equipment label and canonical muscle labels', () => {
    renderLibrary()

    const card = getExerciseCard('Incline Dumbbell Press')

    expect(within(card).getByText('dumbbell', { exact: true })).toBeVisible()
    expect(within(card).getByText('Chest', { exact: true })).toBeVisible()
    expect(within(card).getByText('Triceps', { exact: true })).toBeVisible()
  })

  it('uses decorative, fixed-size thumbnails because the card names the exercise', () => {
    renderLibrary()

    const card = getExerciseCard('Incline Dumbbell Press')
    const image = card.querySelector('img')

    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveClass('block', 'aspect-square', 'h-16', 'w-16', 'shrink-0')
  })

  it('uses a styled decorative placeholder when an exercise has no image', () => {
    renderLibrary()

    const card = getExerciseCard('Bodyweight Squat')
    const placeholder = card.querySelector('[aria-hidden="true"]')

    expect(placeholder).toBeVisible()
    expect(placeholder).toHaveClass('flex', 'bg-surface-2', 'aspect-square', 'h-16', 'w-16')
    expect(screen.queryByRole('img', { name: 'Bodyweight Squat' })).not.toBeInTheDocument()
  })

  it('drills into the exercise detail route when an exercise is selected', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.click(getExerciseCard('Incline Dumbbell Press'))

    expect(screen.getByRole('heading', { name: 'Exercise detail' })).toBeVisible()
  })

  it('keeps the workout picker route in the detail URL', async () => {
    const user = userEvent.setup()
    renderLibrary({ initialEntries: ['/library?pick=workout-42'] })

    expect(screen.getByRole('heading', { name: 'Add exercise' })).toBeVisible()
    expect(getExerciseCard('Incline Dumbbell Press')).toHaveTextContent('+')

    await user.click(getExerciseCard('Incline Dumbbell Press'))

    expect(screen.getByTestId('detail-location')).toHaveTextContent(
      '/library/incline-dumbbell-press?pick=workout-42',
    )
  })

  it('uses the direct picker callback without navigating', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn()
    renderLibrary({ onPick })

    await user.click(getExerciseCard('Incline Dumbbell Press'))

    expect(onPick).toHaveBeenCalledWith(testData.exercises[0])
    expect(screen.getByRole('heading', { name: 'Exercise library' })).toBeVisible()
  })

  it('opens and cancels the custom exercise form', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.click(screen.getByRole('button', { name: '+ Custom exercise' }))
    expect(screen.getByRole('heading', { name: 'Create custom exercise' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('heading', { name: 'Create custom exercise' })).toBeNull()
  })

  it('navigates to a newly created custom exercise while preserving picker context', async () => {
    const user = userEvent.setup()
    renderLibrary({ initialEntries: ['/library?pick=workout-42'] })

    await user.click(screen.getByRole('button', { name: '+ Custom exercise' }))
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Cable Fly Custom')
    await user.click(screen.getByRole('button', { name: 'Create exercise' }))

    await waitFor(() => expect(screen.getByTestId('detail-location')).toHaveTextContent(
      '/library/custom-new?pick=workout-42',
    ))
    expect(createCustomExercise).toHaveBeenCalled()
  })

  it('searches custom alternate names while displaying the canonical exercise name', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), 'db press')
    await waitFor(() => expect(screen.getByText('Showing 1 of 1 exercise')).toBeVisible())

    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bodyweight Squat/ })).toBeNull()
  })

  it('searches diacritic-bearing aliases with an unaccented query', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), 'elevation db')
    await waitFor(() => expect(screen.getByText('Showing 1 of 1 exercise')).toBeVisible())

    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bodyweight Squat/ })).toBeNull()
  })

  it('clears a non-empty search with the inline search button', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), 'bike')
    await waitFor(() => expect(screen.getByText('Showing 1 of 1 exercise')).toBeVisible())
    await user.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(screen.getByPlaceholderText('Search exercises...')).toHaveValue('')
    await waitFor(() => expect(screen.getByText('Showing 3 of 3 exercises')).toBeVisible())
  })

  it('saves photos for the bounded first set of matching exercises', async () => {
    const user = userEvent.setup()
    renderLibrary()

    expect(screen.getByText(/Covers up to 50 exercises/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Save filtered photos offline' }))

    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledWith([
      '/test-images/incline-dumbbell-press/start.jpg',
      '/test-images/incline-dumbbell-press/end.jpg',
    ])
    expect(screen.getByRole('button', { name: 'Saved filtered photos offline' })).toBeVisible()

    await user.selectOptions(screen.getByDisplayValue('All categories'), 'strength')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save filtered photos offline' })).toBeVisible())
  })

  it('reports partial and unsupported offline photo saves', async () => {
    const user = userEvent.setup()
    offlineImageMocks.cacheImageUrls.mockResolvedValueOnce({
      requested: 2,
      saved: 1,
      failed: 1,
      unsupported: false,
    })
    renderLibrary()

    await user.click(screen.getByRole('button', { name: 'Save filtered photos offline' }))
    expect(screen.getByText('Some filtered photos were saved; the rest were not. Workouts and backups are safe. Retry when online.')).toBeVisible()

    offlineImageMocks.cacheImageUrls.mockResolvedValueOnce({
      requested: 2,
      saved: 0,
      failed: 2,
      unsupported: true,
    })
    await user.click(screen.getByRole('button', { name: 'Save filtered photos offline' }))
    expect(screen.getByText('Offline photo storage is not available in this browser.')).toBeVisible()
  })

  it('reports thrown offline-cache errors and exposes a retry action', async () => {
    const user = userEvent.setup()
    const error = new Error('cache write failed')
    offlineImageMocks.cacheImageUrls.mockRejectedValueOnce(error).mockResolvedValueOnce({
      requested: 2,
      saved: 2,
      failed: 0,
      unsupported: false,
    })
    renderLibrary()

    await user.click(screen.getByRole('button', { name: 'Save filtered photos offline' }))
    await waitFor(() => expect(errorMocks.reportError).toHaveBeenCalledWith(
      error,
      'Could not save filtered exercise photos offline',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    ))
    expect(screen.getByText('No filtered photos were saved. Workouts and backups are safe. Check browser storage or your connection and try again.')).toBeVisible()

    const retry = errorMocks.reportError.mock.calls[0][2].onClick as () => void
    await act(async () => {
      retry()
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved filtered photos offline' })).toBeVisible())
    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledTimes(2)
  })

  it('does not submit a second offline save while the first is pending', async () => {
    const user = userEvent.setup()
    let resolveCache: ((value: { requested: number; saved: number; failed: number; unsupported: boolean }) => void) | undefined
    offlineImageMocks.cacheImageUrls.mockReturnValueOnce(new Promise((resolve) => {
      resolveCache = resolve
    }))
    renderLibrary()

    const save = screen.getByRole('button', { name: 'Save filtered photos offline' })
    await user.click(save)
    expect(screen.getByRole('button', { name: 'Saving filtered photos...' })).toBeDisabled()
    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledTimes(1)

    resolveCache?.({ requested: 2, saved: 2, failed: 0, unsupported: false })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saved filtered photos offline' })).toBeVisible())
  })

  it('reports a failed save for filtered photos', async () => {
    offlineImageMocks.cacheImageUrls.mockResolvedValue({
      requested: 2,
      saved: 0,
      failed: 2,
      unsupported: false,
    })
    const user = userEvent.setup()
    renderLibrary()

    await user.click(screen.getByRole('button', { name: 'Save filtered photos offline' }))

    expect(
      screen.getByText(
        'No filtered photos were saved. Workouts and backups are safe. Check browser storage or your connection and try again.',
      ),
    ).toBeVisible()
  })
})

/*
 * The library has TWO empty states and they mean opposite things: "nothing matched what you asked
 * for" is the lifter's next move, "there is nothing here at all" is the app's problem. Telling
 * someone to change a filter they never set sends them looking for a mistake they did not make.
 *
 * Only the filtered branch was covered. This is the other one - and unlike `Log.tsx`, which has no
 * filter at all and so genuinely has only one empty state, both are reachable here.
 */
describe('Library empty states', () => {
  it('says the library is empty rather than blaming a filter', () => {
    // The component reads EXERCISES per render, so emptying the shared fixture in place is enough.
    const saved = testData.exercises.splice(0, testData.exercises.length)
    try {
      renderLibrary()

      expect(screen.getByText('No exercises available')).toBeVisible()
      expect(screen.getByText('The exercise library has no available records to browse.')).toBeVisible()
      expect(screen.queryByText('No exercises match these filters')).toBeNull()
      // No filter is set, so there is nothing to clear - offering the button would be a dead end.
      expect(screen.queryByRole('button', { name: 'Clear search and filters' })).toBeNull()
    } finally {
      testData.exercises.push(...saved)
    }
  })
})
