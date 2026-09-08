// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLiveQuery } from 'dexie-react-hooks'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Library from './Library'

const testData = vi.hoisted(() => {
  const press = {
    id: 'incline-dumbbell-press',
    name: 'Incline Dumbbell Press',
    aliases: ['DB Press', 'Élévation DB'],
    force: 'push',
    level: 'intermediate',
    mechanic: 'compound',
    equipment: 'dumbbell',
    category: 'strength',
    instructions: [],
    images: ['incline-dumbbell-press/start.jpg'],
    muscles: [
      { muscleGroupId: 1, role: 'primary', weight: 1 },
      { muscleGroupId: 3, role: 'secondary', weight: 0.5 },
    ],
    isCustom: false,
    source: 'test',
  }
  const squat = {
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
  const bike = {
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

const offlineImageMocks = vi.hoisted(() => ({
  cacheImageUrls: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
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

function renderLibrary() {
  return render(
    <MemoryRouter initialEntries={['/library']}>
      <Routes>
        <Route path="/library" element={<Library />} />
        <Route path="/library/:exerciseId" element={<h1>Exercise detail</h1>} />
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
    offlineImageMocks.cacheImageUrls.mockReset().mockResolvedValue({
      requested: 1,
      saved: 1,
      failed: 0,
      unsupported: false,
    })
  })

  it('keeps bundled exercises available while custom content is unresolved', () => {
    renderLibrary()

    expect(screen.getByRole('heading', { name: 'Exercise library' })).toBeVisible()
    expect(screen.getByText('Showing 3 of 3 exercises')).toBeVisible()
    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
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

  it('applies active equipment and category filters to the result list', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.selectOptions(screen.getByDisplayValue('All equipment'), 'dumbbell')
    await user.selectOptions(screen.getByDisplayValue('All categories'), 'strength')

    expect(screen.getByText('Showing 1 of 1 exercises')).toBeVisible()
    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bodyweight Squat/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Stationary Bike/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all filters' })).toBeVisible()
    expect(screen.getByText(/Equipment: dumbbell/)).toBeVisible()
    expect(screen.getByText(/Category: strength/)).toBeVisible()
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

  it('searches custom alternate names while displaying the canonical exercise name', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), 'db press')
    await waitFor(() => expect(screen.getByText('Showing 1 of 1 exercises')).toBeVisible())

    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bodyweight Squat/ })).toBeNull()
  })

  it('searches diacritic-bearing aliases with an unaccented query', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.type(screen.getByPlaceholderText('Search exercises...'), 'elevation db')
    await waitFor(() => expect(screen.getByText('Showing 1 of 1 exercises')).toBeVisible())

    expect(getExerciseCard('Incline Dumbbell Press')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Bodyweight Squat/ })).toBeNull()
  })

  it('saves photos for the bounded first set of matching exercises', async () => {
    const user = userEvent.setup()
    renderLibrary()

    expect(screen.getByText(/Covers up to 50 exercises/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Save filtered photos offline' }))

    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledWith([
      '/test-images/incline-dumbbell-press/start.jpg',
    ])
    expect(screen.getByRole('button', { name: 'Saved filtered photos offline' })).toBeVisible()
  })

  it('reports a failed save for filtered photos', async () => {
    offlineImageMocks.cacheImageUrls.mockResolvedValue({
      requested: 1,
      saved: 0,
      failed: 1,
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
