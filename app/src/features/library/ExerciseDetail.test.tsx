// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Exercise } from '../../types'
import ExerciseDetail from './ExerciseDetail'

const routerMocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { exerciseId: undefined as string | undefined },
  searchParams: new URLSearchParams(),
}))

const mocks = vi.hoisted(() => ({
  addExerciseToWorkout: vi.fn(),
  getExerciseFeedback: vi.fn(),
  saveExerciseFeedback: vi.fn(),
  getExercise: vi.fn(),
}))

const offlineImageMocks = vi.hoisted(() => ({
  cacheImageUrls: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: vi.fn(),
}))

vi.mock('react-router', () => ({
  useNavigate: () => routerMocks.navigate,
  useParams: () => routerMocks.params,
  useSearchParams: () => [routerMocks.searchParams],
}))

vi.mock('../../db/content', () => ({
  getExercise: (...args: unknown[]) => mocks.getExercise(...args),
  imageUrl: (path: string) => `/test-images/${path}`,
  // Instruction steps are fetched on demand rather than bundled. These fixtures already provide
  // `instructions` on the exercise itself, so the loader is reported as already-satisfied and the
  // screen renders them straight away without a network round trip.
  bundledInstructionsLoaded: () => true,
  loadBundledInstructions: () => Promise.resolve(),
}))

vi.mock('../../db/operations', () => ({
  addExerciseToWorkout: (...args: unknown[]) => mocks.addExerciseToWorkout(...args),
  getExerciseFeedback: (...args: unknown[]) => mocks.getExerciseFeedback(...args),
  saveExerciseFeedback: (...args: unknown[]) => mocks.saveExerciseFeedback(...args),
}))

vi.mock('../../lib/offlineImages', () => ({
  cacheImageUrls: (...args: unknown[]) => offlineImageMocks.cacheImageUrls(...args),
}))

const exercise: Exercise = {
  id: 'incline-dumbbell-press',
  name: 'Incline Dumbbell Press',
  force: 'push',
  level: 'intermediate',
  mechanic: 'compound',
  equipment: 'dumbbell',
  category: 'strength',
  instructions: [
    'Set the bench to an incline and sit with a dumbbell in each hand.',
    'Press the dumbbells upward until your arms are extended.',
    'Lower the dumbbells with control and repeat.',
  ],
  images: ['incline-dumbbell-press/start.jpg', 'incline-dumbbell-press/end.jpg'],
  muscles: [
    { muscleGroupId: 1, role: 'primary', weight: 1 },
    { muscleGroupId: 3, role: 'secondary', weight: 0.5 },
  ],
  isCustom: false,
  source: 'test',
}

function renderDetail() {
  return render(<ExerciseDetail />)
}

describe('ExerciseDetail', () => {
  beforeEach(() => {
    routerMocks.navigate.mockReset()
    routerMocks.params = { exerciseId: exercise.id }
    routerMocks.searchParams = new URLSearchParams()
    mocks.addExerciseToWorkout.mockReset().mockResolvedValue(undefined)
    mocks.getExerciseFeedback.mockReset()
    mocks.saveExerciseFeedback.mockReset().mockResolvedValue(null)
    mocks.getExercise.mockReset().mockImplementation((id: string) => (id === exercise.id ? exercise : undefined))
    offlineImageMocks.cacheImageUrls.mockReset().mockResolvedValue({
      requested: 2,
      saved: 2,
      failed: 0,
      unsupported: false,
    })
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
  })

  it('shows an actionable not-found state for an unknown exercise', async () => {
    routerMocks.params = { exerciseId: 'missing-exercise' }

    renderDetail()

    expect(screen.getByText('Exercise not found')).toBeVisible()
    expect(screen.getByText('This exercise is no longer available. Return to the library to choose another one.')).toBeVisible()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open exercise library' }))
    expect(routerMocks.navigate).toHaveBeenCalledWith('/library')
  })

  it('renders exercise metadata, muscles, image alts, and instructions in order', () => {
    const notedExercise = { ...exercise, note: 'Keep the elbows under the handles.' }
    mocks.getExercise.mockReturnValue(notedExercise)
    renderDetail()

    expect(screen.getByRole('heading', { name: notedExercise.name })).toBeVisible()
    expect(screen.getByText('dumbbell · intermediate · compound · strength')).toBeVisible()
    expect(screen.getByText('Chest', { exact: true })).toBeVisible()
    expect(screen.getByText('Triceps', { exact: true })).toBeVisible()
    expect(screen.getByText(notedExercise.note)).toBeVisible()
    expect(screen.getByRole('img', { name: `${exercise.name} start` })).toBeVisible()
    expect(screen.getByRole('img', { name: `${exercise.name} end` })).toBeVisible()

    const instructions = screen.getByRole('list')
    expect(within(instructions).getAllByRole('listitem').map((item) => item.textContent)).toEqual(exercise.instructions)
  })

  it('shows the primary tracking cue for a custom strength exercise', () => {
    const customExercise = {
      ...exercise,
      id: 'custom-press',
      isCustom: true,
      trackingMetric: 'weight' as const,
      laterality: 'unilateral' as const,
    }
    routerMocks.params = { exerciseId: customExercise.id }
    mocks.getExercise.mockReturnValue(customExercise)

    renderDetail()

    expect(screen.getByText(/tracks weight first/i)).toBeVisible()
    expect(screen.getByText(/unilateral/i)).toBeVisible()
  })

  it('saves the exercise photos offline and confirms success', async () => {
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByRole('button', { name: 'Save photos offline' }))

    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledWith([
      '/test-images/incline-dumbbell-press/start.jpg',
      '/test-images/incline-dumbbell-press/end.jpg',
    ])
    expect(screen.getByRole('button', { name: 'Saved offline' })).toBeVisible()
  })

  it('reports a partial offline-photo save', async () => {
    offlineImageMocks.cacheImageUrls.mockResolvedValue({
      requested: 2,
      saved: 1,
      failed: 1,
      unsupported: false,
    })
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByRole('button', { name: 'Save photos offline' }))

    expect(screen.getByText('Some exercise photos were saved; the rest were not. Workouts and backups are safe. Retry when online.')).toBeVisible()
  })

  it('does not offer offline photo caching for a text-only exercise', () => {
    const textOnlyExercise = { ...exercise, id: 'custom-text-only', images: [], isCustom: true }
    routerMocks.params = { exerciseId: textOnlyExercise.id }
    mocks.getExercise.mockImplementation((id: string) => (id === textOnlyExercise.id ? textOnlyExercise : undefined))

    renderDetail()

    expect(screen.queryByRole('button', { name: 'Save photos offline' })).not.toBeInTheDocument()
  })

  it('navigates to exercise history', async () => {
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByRole('button', { name: 'View history' }))

    expect(routerMocks.navigate).toHaveBeenCalledWith(`/exercise/${exercise.id}/history`)
  })

  it('does not show Add to workout without a pick query parameter', () => {
    renderDetail()

    expect(screen.queryByRole('button', { name: 'Add to workout' })).not.toBeInTheDocument()
  })

  it('adds the exercise and navigates to the picked workout after the add resolves', async () => {
    let resolveAdd!: () => void
    const addPromise = new Promise<void>((resolve) => {
      resolveAdd = resolve
    })
    routerMocks.searchParams = new URLSearchParams({ pick: 'workout-42' })
    mocks.addExerciseToWorkout.mockReturnValue(addPromise)
    const user = userEvent.setup()

    renderDetail()
    await user.click(screen.getByRole('button', { name: 'Add to workout' }))

    expect(mocks.addExerciseToWorkout).toHaveBeenCalledWith('workout-42', exercise.id)
    expect(routerMocks.navigate).not.toHaveBeenCalled()

    resolveAdd()

    await vi.waitFor(() => {
      expect(routerMocks.navigate).toHaveBeenCalledWith('/workout/workout-42')
    })
  })
})
