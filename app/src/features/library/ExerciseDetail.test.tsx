// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Exercise } from '../../types'
import ExerciseDetail from './ExerciseDetail'

// These tests cover the photo plumbing, which stays in place while photos are switched off.
vi.mock('../../lib/exercisePhotos', () => ({ EXERCISE_PHOTOS_AVAILABLE: true }))

const routerMocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { exerciseId: undefined as string | undefined },
  searchParams: new URLSearchParams(),
}))

const mocks = vi.hoisted(() => ({
  addExerciseToWorkout: vi.fn(),
  createCustomExercise: vi.fn(),
  deleteCustomExercise: vi.fn(),
  getExerciseFeedback: vi.fn(),
  saveExerciseFeedback: vi.fn(),
  updateCustomExercise: vi.fn(),
  getExercise: vi.fn(),
}))

const offlineImageMocks = vi.hoisted(() => ({
  cacheImageUrls: vi.fn(),
}))

/*
 * Instruction loading is controllable so its FAILURE path can be reached. Every test below runs
 * with `loaded: true`, which makes the effect return immediately - so until now the loader itself
 * had never run, successfully or otherwise.
 */
const instructionMocks = vi.hoisted(() => ({
  loaded: true,
  load: vi.fn(async () => undefined as unknown),
  reportError: vi.fn(),
}))

vi.mock('../../ui/errors', () => ({
  reportError: (...args: unknown[]) => instructionMocks.reportError(...args),
  surface: async (promise: Promise<unknown>) => promise,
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
  EQUIPMENT: [],
  getExercise: (...args: unknown[]) => mocks.getExercise(...args),
  imageUrl: (path: string) => `/test-images/${path}`,
  // Instruction steps are fetched on demand rather than bundled. These fixtures already provide
  // `instructions` on the exercise itself, so the loader is reported as already-satisfied and the
  // screen renders them straight away without a network round trip.
  bundledInstructionsLoaded: () => instructionMocks.loaded,
  loadBundledInstructions: () => instructionMocks.load(),
}))

vi.mock('../../db/operations', () => ({
  addExerciseToWorkout: (...args: unknown[]) => mocks.addExerciseToWorkout(...args),
  createCustomExercise: (...args: unknown[]) => mocks.createCustomExercise(...args),
  deleteCustomExercise: (...args: unknown[]) => mocks.deleteCustomExercise(...args),
  getExerciseFeedback: (...args: unknown[]) => mocks.getExerciseFeedback(...args),
  saveExerciseFeedback: (...args: unknown[]) => mocks.saveExerciseFeedback(...args),
  updateCustomExercise: (...args: unknown[]) => mocks.updateCustomExercise(...args),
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

function fireRapidDoubleClick(button: HTMLElement) {
  act(() => {
    fireEvent.click(button)
    fireEvent.click(button)
  })
}

describe('ExerciseDetail', () => {
  beforeEach(() => {
    routerMocks.navigate.mockReset()
    routerMocks.params = { exerciseId: exercise.id }
    routerMocks.searchParams = new URLSearchParams()
    mocks.addExerciseToWorkout.mockReset().mockResolvedValue(undefined)
    mocks.createCustomExercise.mockReset()
    mocks.deleteCustomExercise.mockReset().mockResolvedValue(undefined)
    mocks.getExerciseFeedback.mockReset()
    mocks.saveExerciseFeedback.mockReset().mockResolvedValue(null)
    mocks.updateCustomExercise.mockReset()
    mocks.getExercise.mockReset().mockImplementation((id: string) => (id === exercise.id ? exercise : undefined))
    offlineImageMocks.cacheImageUrls.mockReset().mockResolvedValue({
      requested: 2,
      saved: 2,
      failed: 0,
      unsupported: false,
    })
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows an actionable not-found state for an unknown exercise', async () => {
    routerMocks.params = { exerciseId: 'missing-exercise' }

    renderDetail()

    expect(screen.getByText('Exercise not found')).toBeVisible()
    expect(screen.getByText('This exercise is no longer available. Return to the library to choose another one.')).toBeVisible()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open exercise library' }))
    expect(routerMocks.navigate).toHaveBeenCalledWith('/library')
  })

  it('treats a route without an exercise id as not found', () => {
    routerMocks.params = { exerciseId: undefined }

    renderDetail()

    expect(mocks.getExercise).not.toHaveBeenCalled()
    expect(screen.getByText('Exercise not found')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open exercise library' })).toBeVisible()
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

  it('shows the primary tracking cue and editor for a custom strength exercise', async () => {
    const customExercise = {
      ...exercise,
      id: 'custom-press',
      isCustom: true,
      equipment: null,
      mechanic: null,
      trackingMetric: 'weight' as const,
      laterality: 'unilateral' as const,
    }
    routerMocks.params = { exerciseId: customExercise.id }
    mocks.getExercise.mockReturnValue(customExercise)

    renderDetail()

    expect(screen.getByText(/No equipment/)).toHaveTextContent(
      'No equipment · intermediate · Not specified · strength',
    )
    expect(screen.getByText(/tracks weight first/i)).toBeVisible()
    expect(screen.getByText(/unilateral/i)).toBeVisible()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('heading', { name: 'Edit custom exercise' })).toBeVisible()
  })

  it('cancels deletion of a custom exercise without changing the library record', async () => {
    const customExercise = { ...exercise, id: 'custom-delete-cancelled', isCustom: true }
    routerMocks.params = { exerciseId: customExercise.id }
    mocks.getExercise.mockReturnValue(customExercise)
    const confirmMock = vi.fn().mockReturnValue(false)
    vi.stubGlobal('confirm', confirmMock)

    renderDetail()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Delete' }))

    expect(confirmMock).toHaveBeenCalledWith(`Delete custom exercise "${customExercise.name}"?`)
    expect(mocks.deleteCustomExercise).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeVisible()
  })

  it('deletes a confirmed custom exercise and shows the pending state', async () => {
    const customExercise = { ...exercise, id: 'custom-delete', isCustom: true }
    routerMocks.params = { exerciseId: customExercise.id }
    mocks.getExercise.mockReturnValue(customExercise)
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    let resolveDelete: () => void = () => undefined
    mocks.deleteCustomExercise.mockReturnValue(new Promise<void>((resolve) => {
      resolveDelete = resolve
    }))

    const user = userEvent.setup()
    renderDetail()
    const deleteButton = screen.getByRole('button', { name: 'Delete' })
    await user.click(deleteButton)

    expect(mocks.deleteCustomExercise).toHaveBeenCalledWith(customExercise.id)
    expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled()

    resolveDelete()
    await waitFor(() => expect(routerMocks.navigate).toHaveBeenCalledWith('/library'))
  })

  it('reports a custom-exercise delete failure and leaves retry available', async () => {
    const customExercise = { ...exercise, id: 'custom-delete-failure', isCustom: true }
    routerMocks.params = { exerciseId: customExercise.id }
    mocks.getExercise.mockReturnValue(customExercise)
    vi.stubGlobal('confirm', vi.fn().mockReturnValue(true))
    mocks.deleteCustomExercise.mockRejectedValue(new Error('delete failed'))
    instructionMocks.reportError.mockReset()

    renderDetail()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(instructionMocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not delete custom exercise',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    ))
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
    expect(routerMocks.navigate).not.toHaveBeenCalled()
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

  it('reports a cache failure and allows the photo save to be retried', async () => {
    const error = new Error('cache unavailable')
    instructionMocks.reportError.mockReset()
    offlineImageMocks.cacheImageUrls
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce({ requested: 2, saved: 2, failed: 0, unsupported: false })
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByRole('button', { name: 'Save photos offline' }))

    await waitFor(() => expect(instructionMocks.reportError).toHaveBeenCalledWith(
      error,
      'Could not save exercise photos offline',
      expect.objectContaining({ label: 'Retry', onClick: expect.any(Function) }),
    ))
    const saveButton = screen.getByRole('button', { name: 'Save photos offline' })
    expect(saveButton).toBeEnabled()

    await user.click(saveButton)
    expect(await screen.findByRole('button', { name: 'Saved offline' })).toBeVisible()
    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledTimes(2)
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

  it('reports unsupported offline photo storage', async () => {
    offlineImageMocks.cacheImageUrls.mockResolvedValue({
      requested: 2,
      saved: 0,
      failed: 0,
      unsupported: true,
    })
    renderDetail()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save photos offline' }))

    expect(screen.getByText('Offline photo storage is not available in this browser.')).toBeVisible()
  })

  it('reports an offline photo save that saved no photos', async () => {
    offlineImageMocks.cacheImageUrls.mockResolvedValue({
      requested: 2,
      saved: 0,
      failed: 2,
      unsupported: false,
    })
    renderDetail()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save photos offline' }))

    expect(screen.getByText('No exercise photos were saved. Workouts and backups are safe. Check your connection and retry.')).toBeVisible()
  })

  it('ignores a second offline photo save while the first is pending', async () => {
    const result = { requested: 2, saved: 2, failed: 0, unsupported: false }
    let resolveCache!: (value: typeof result) => void
    const cachePromise = new Promise<typeof result>((resolve) => {
      resolveCache = resolve
    })
    offlineImageMocks.cacheImageUrls.mockReturnValue(cachePromise)
    renderDetail()
    const saveButton = screen.getByRole('button', { name: 'Save photos offline' })
    fireRapidDoubleClick(saveButton)

    const savingButton = screen.getByRole('button', { name: 'Saving...' })
    expect(savingButton).toBeDisabled()
    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledOnce()

    await act(async () => {
      resolveCache(result)
      await cachePromise
    })
    expect(screen.getByRole('button', { name: 'Saved offline' })).toBeVisible()
  })

  it('keeps a newer exercise photo save state when an older request settles', async () => {
    const nextExercise = { ...exercise, id: 'incline-barbell-press', name: 'Incline Barbell Press' }
    mocks.getExercise.mockImplementation((id: string) => {
      if (id === exercise.id) return exercise
      return id === nextExercise.id ? nextExercise : undefined
    })
    const result = { requested: 2, saved: 2, failed: 0, unsupported: false }
    let resolveFirst!: (value: typeof result) => void
    let resolveSecond!: (value: typeof result) => void
    const firstPromise = new Promise<typeof result>((resolve) => {
      resolveFirst = resolve
    })
    const secondPromise = new Promise<typeof result>((resolve) => {
      resolveSecond = resolve
    })
    offlineImageMocks.cacheImageUrls
      .mockReturnValueOnce(firstPromise)
      .mockReturnValueOnce(secondPromise)
    const user = userEvent.setup()
    const view = renderDetail()

    await user.click(screen.getByRole('button', { name: 'Save photos offline' }))
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()

    routerMocks.params = { exerciseId: nextExercise.id }
    view.rerender(<ExerciseDetail />)
    await user.click(screen.getByRole('button', { name: 'Save photos offline' }))
    expect(offlineImageMocks.cacheImageUrls).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()

    await act(async () => {
      resolveFirst(result)
      await firstPromise
    })
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()

    await act(async () => {
      resolveSecond(result)
      await secondPromise
    })
    expect(screen.getByRole('button', { name: 'Saved offline' })).toBeVisible()
  })

  it('does not report a photo-cache failure after the detail screen unmounts', async () => {
    instructionMocks.reportError.mockReset()
    const error = new Error('cache unavailable')
    let rejectCache!: (reason: Error) => void
    const cachePromise = new Promise<never>((_resolve, reject) => {
      rejectCache = reject
    })
    offlineImageMocks.cacheImageUrls.mockReturnValue(cachePromise)
    const user = userEvent.setup()
    const view = renderDetail()

    await user.click(screen.getByRole('button', { name: 'Save photos offline' }))
    view.unmount()
    rejectCache(error)
    await cachePromise.catch(() => undefined)

    expect(instructionMocks.reportError).not.toHaveBeenCalled()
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

  it('puts Add to workout above the instructions and feedback, so it is reachable without scrolling', async () => {
    routerMocks.searchParams = new URLSearchParams({ pick: 'workout-42' })
    renderDetail()

    const add = screen.getByRole('button', { name: 'Add to workout' })
    const follows = (el: Element) => add.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
    expect(follows(await screen.findByRole('heading', { name: 'Instructions' }))).toBeTruthy()
    expect(follows(screen.getByRole('button', { name: 'Recommend more for Incline Dumbbell Press' }))).toBeTruthy()
  })
})

/*
 * Instruction text is fetched on demand rather than bundled, and the component deliberately treats
 * a failed fetch as "reference material missing, screen still usable". Nothing pinned either half:
 * every test above runs with the loader reported as already-satisfied, so the fetch never ran.
 */
describe('ExerciseDetail when instruction text cannot be loaded', () => {
  beforeEach(() => {
    routerMocks.params = { exerciseId: exercise.id }
    routerMocks.searchParams = new URLSearchParams()
    mocks.getExercise.mockReset().mockImplementation((id: string) => (id === exercise.id ? exercise : undefined))
    vi.mocked(useLiveQuery).mockReset().mockReturnValue(undefined)
  })

  afterEach(() => {
    instructionMocks.loaded = true
    instructionMocks.load.mockReset().mockResolvedValue(undefined)
    instructionMocks.reportError.mockReset()
  })

  it('marks instructions ready when the active load succeeds', async () => {
    instructionMocks.loaded = false
    mocks.getExercise.mockImplementation((id: string) => {
      if (id !== exercise.id) return undefined
      return instructionMocks.loaded ? exercise : { ...exercise, instructions: [] }
    })
    instructionMocks.load.mockImplementation(async () => {
      instructionMocks.loaded = true
    })

    renderDetail()

    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    await waitFor(() => expect(instructionMocks.load).toHaveBeenCalledOnce())
    expect(await screen.findByRole('list')).toBeVisible()
  })

  it('ignores a successful instruction load after the detail screen unmounts', async () => {
    instructionMocks.loaded = false
    let resolveLoad: () => void = () => undefined
    const loadPromise = new Promise<void>((resolve) => {
      resolveLoad = resolve
    })
    instructionMocks.load.mockReturnValue(loadPromise)

    const { unmount } = renderDetail()
    await waitFor(() => expect(instructionMocks.load).toHaveBeenCalledOnce())
    unmount()
    resolveLoad()
    await loadPromise
    await Promise.resolve()

    expect(instructionMocks.reportError).not.toHaveBeenCalled()
  })

  it('does not surface an instruction-load failure after the detail screen unmounts', async () => {
    instructionMocks.loaded = false
    const error = new Error('instructions unavailable')
    let rejectLoad!: (reason: Error) => void
    const loadPromise = new Promise<void>((_resolve, reject) => {
      rejectLoad = reject
    })
    instructionMocks.load.mockReturnValue(loadPromise)

    const { unmount } = renderDetail()
    await waitFor(() => expect(instructionMocks.load).toHaveBeenCalledOnce())
    unmount()
    rejectLoad(error)
    await loadPromise.catch(() => undefined)

    expect(instructionMocks.reportError).not.toHaveBeenCalled()
  })

  it('reports the failure and leaves the rest of the exercise readable', async () => {
    instructionMocks.loaded = false
    instructionMocks.load.mockRejectedValue(new Error('instructions unavailable'))
    mocks.getExercise.mockReturnValue({ ...exercise, instructions: [] })

    renderDetail()

    await waitFor(() => expect(instructionMocks.reportError).toHaveBeenCalledWith(
      expect.any(Error),
      'Could not load exercise instructions',
    ))
    /*
     * The point of the catch: how to perform the movement is reference material, so losing it must
     * not cost the lifter the muscles worked, the images, or the way back to history.
     */
    expect(screen.getByRole('heading', { name: exercise.name })).toBeVisible()
    expect(screen.getByText('Chest', { exact: true })).toBeVisible()
    expect(screen.getByRole('img', { name: `${exercise.name} start` })).toBeVisible()
  })

  it('omits the instruction list entirely rather than rendering an empty one', () => {
    mocks.getExercise.mockReturnValue({ ...exercise, instructions: [] })

    renderDetail()

    // Absent, not empty scaffolding - a bare heading over nothing reads as a loading bug.
    expect(screen.queryByRole('list')).toBeNull()
  })
})
