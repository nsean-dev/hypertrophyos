// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextWorkoutWidget } from './NextWorkoutWidget'

const mocks = vi.hoisted(() => ({
  liveValues: [] as unknown[],
  useLiveQuery: vi.fn(),
  listProgramDaySummaries: vi.fn(),
}))

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('../../db/db', () => ({
  db: {
    programs: {
      where: vi.fn(),
    },
  },
}))

vi.mock('../../db/operations', () => ({
  listProgramDaySummaries: mocks.listProgramDaySummaries,
}))

describe('NextWorkoutWidget', () => {
  beforeEach(() => {
    mocks.liveValues = []
    mocks.useLiveQuery.mockReset().mockImplementation(() => mocks.liveValues.shift())
    mocks.listProgramDaySummaries.mockReset()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows loading while the program or its day list is unresolved', () => {
    mocks.liveValues = [undefined, undefined]

    render(<MemoryRouter><NextWorkoutWidget /></MemoryRouter>)

    expect(screen.getByRole('status', { name: 'Loading next workout' })).toBeVisible()
    expect(screen.queryByText('No active program')).toBeNull()
  })

  it('keeps loading while the resolved program day list is still unresolved', () => {
    mocks.liveValues = [{ id: 'program-1', name: 'Strength Base', currentTemplateIndex: 0 }, undefined]

    render(<MemoryRouter><NextWorkoutWidget /></MemoryRouter>)

    expect(screen.getByRole('status', { name: 'Loading next workout' })).toBeVisible()
    expect(screen.queryByText('No active program')).toBeNull()
  })

  it('shows the empty state when no program is active', () => {
    mocks.liveValues = [null, []]

    render(<MemoryRouter><NextWorkoutWidget /></MemoryRouter>)

    expect(screen.getByText('No active program')).toBeVisible()
    expect(screen.getByText('Create or activate a program in My plan to see the next workout.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Start next workout' })).toBeNull()
  })

  it('distinguishes an active program with no authored days from no active program', () => {
    mocks.liveValues = [
      { id: 'program-1', name: 'Build later', currentTemplateIndex: 0 },
      [],
    ]

    render(<MemoryRouter><NextWorkoutWidget /></MemoryRouter>)

    expect(screen.getByText('No upcoming program day')).toBeVisible()
    expect(screen.getByText('Add a day to the active program in My plan before starting a workout.')).toBeVisible()
    expect(screen.queryByText('No active program')).toBeNull()
  })

  it('passes the active program id so starting the card advances the program flow', () => {
    const onStartWorkout = vi.fn()
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Strength Base',
        currentTemplateIndex: 0,
      },
      [{ template: { id: 'template-1', name: 'Day A' }, exerciseCount: 1 }],
    ]

    render(<MemoryRouter><NextWorkoutWidget onStartWorkout={onStartWorkout} /></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: 'Start next workout' }))

    expect(onStartWorkout).toHaveBeenCalledOnce()
    expect(onStartWorkout).toHaveBeenCalledWith('program-1')
  })

  it('keeps an empty training day unavailable until it has an exercise', () => {
    const onStartWorkout = vi.fn()
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Build later',
        currentTemplateIndex: 0,
      },
      [{ template: { id: 'template-1', name: 'Day A' }, exerciseCount: 0 }],
    ]

    render(<MemoryRouter><NextWorkoutWidget onStartWorkout={onStartWorkout} /></MemoryRouter>)

    expect(screen.getByText('Needs exercises')).toBeVisible()
    expect(
      screen.getByText('Add at least one exercise in My plan before starting this day.'),
    ).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Start next workout' })).toBeNull()
    expect(onStartWorkout).not.toHaveBeenCalled()
  })

  it('offers an explicit rest-day skip instead of starting a workout', () => {
    const onStartWorkout = vi.fn()
    const onSkipRestDay = vi.fn()
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Strength Base',
        currentTemplateIndex: 1,
      },
      [{ template: { id: 'template-1', name: 'Rest day', isRestDay: true } }],
    ]

    render(
      <MemoryRouter>
        <NextWorkoutWidget
          onStartWorkout={onStartWorkout}
          onSkipRestDay={onSkipRestDay}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('Strength Base • Rest day')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Skip rest day' }))

    expect(onSkipRestDay).toHaveBeenCalledOnce()
    expect(onSkipRestDay).toHaveBeenCalledWith('program-1')
    expect(onStartWorkout).not.toHaveBeenCalled()
  })

  it('disables the card while another workout is active', () => {
    const onStartWorkout = vi.fn()
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Strength Base',
        currentTemplateIndex: 0,
      },
      [{ template: { id: 'template-1', name: 'Day A' }, exerciseCount: 1 }],
    ]

    render(<MemoryRouter><NextWorkoutWidget onStartWorkout={onStartWorkout} disabled /></MemoryRouter>)

    const button = screen.getByRole('button', { name: 'Resume current workout first' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onStartWorkout).not.toHaveBeenCalled()
  })

  it('normalizes a non-finite imported day cursor before selecting and displaying the day', () => {
    mocks.liveValues = [
      {
        id: 'program-1',
        name: 'Strength Base',
        currentTemplateIndex: Number.POSITIVE_INFINITY,
      },
      [
        { template: { id: 'template-1', name: 'Day A' }, exerciseCount: 1 },
        { template: { id: 'template-2', name: 'Day B' }, exerciseCount: 1 },
      ],
    ]

    render(<MemoryRouter><NextWorkoutWidget /></MemoryRouter>)

    expect(screen.getByText('Day A')).toBeVisible()
    expect(screen.getByText('Strength Base • Day 1 of 2')).toBeVisible()
    expect(screen.getByText('0%')).toBeVisible()
    expect(screen.queryByText(/Infinity|NaN/)).toBeNull()
  })

  /*
   * The existing nine tests already cover most of what this widget promises: both loading shapes,
   * no active program, an active program with no authored days, an empty training day, the rest-day
   * skip, the disabled-while-another-workout-is-active path, and a non-finite day cursor. Those are
   * not restated here.
   *
   * What none of them covers is the OTHER half of `actionAvailable`: the card is also unusable when
   * the handler for the action simply was not supplied. The disabled test drives the `disabled`
   * prop instead, so this branch has never been exercised - and it is what stops the card offering
   * a button that would do nothing when pressed.
   */

  const TRAINING_DAY = [{ template: { id: 'template-1', name: 'Day A' }, exerciseCount: 1 }]
  const REST_DAY = [{ template: { id: 'template-1', name: 'Rest', isRestDay: true }, exerciseCount: 0 }]

  function renderWithDays(days: unknown, props: Record<string, unknown> = {}) {
    mocks.liveValues = [{ id: 'program-1', name: 'Strength Base', currentTemplateIndex: 0 }, days]
    render(<MemoryRouter><NextWorkoutWidget {...props} /></MemoryRouter>)
  }

  it('offers no start button when nothing can start a workout', () => {
    renderWithDays(TRAINING_DAY)

    expect(screen.getByRole('button', { name: /start/i })).toBeDisabled()
  })

  it('offers no skip button on a rest day when nothing can skip it', () => {
    renderWithDays(REST_DAY)

    expect(screen.getByRole('button', { name: 'Skip rest day' })).toBeDisabled()
  })
})
