// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import Library from './Library'

const testData = vi.hoisted(() => {
  const press = {
    id: 'incline-dumbbell-press',
    name: 'Incline Dumbbell Press',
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

  return {
    exercises: [press, squat],
    equipment: ['dumbbell'],
  }
})

vi.mock('../../db/content', () => ({
  EQUIPMENT: testData.equipment,
  EXERCISES: testData.exercises,
  imageUrl: (path: string) => `/test-images/${path}`,
}))

vi.mock('../../db/operations', () => ({
  listCustomExercises: vi.fn().mockResolvedValue([]),
  createCustomExercise: vi.fn(),
  updateCustomExercise: vi.fn(),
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
  it('shows an exercise equipment label and canonical muscle labels', () => {
    renderLibrary()

    const card = getExerciseCard('Incline Dumbbell Press')

    expect(within(card).getByText('dumbbell', { exact: true })).toBeVisible()
    expect(within(card).getByText('Chest', { exact: true })).toBeVisible()
    expect(within(card).getByText('Triceps', { exact: true })).toBeVisible()
  })

  it('shows the accessible image placeholder when an exercise has no image', () => {
    renderLibrary()

    expect(screen.getByRole('img', { name: 'Bodyweight Squat' })).toBeVisible()
  })

  it('drills into the exercise detail route when an exercise is selected', async () => {
    const user = userEvent.setup()
    renderLibrary()

    await user.click(getExerciseCard('Incline Dumbbell Press'))

    expect(screen.getByRole('heading', { name: 'Exercise detail' })).toBeVisible()
  })
})
