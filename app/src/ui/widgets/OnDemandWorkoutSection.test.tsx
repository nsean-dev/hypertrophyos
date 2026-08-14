// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { listOnDemandWorkouts } from '../../lib/onDemandWorkouts'
import { OnDemandWorkoutSection } from './OnDemandWorkoutSection'

describe('OnDemandWorkoutSection', () => {
  afterEach(() => {
    cleanup()
  })

  it('starts the selected local session by stable slug', () => {
    const onStartWorkout = vi.fn()
    const workout = listOnDemandWorkouts()[0]

    render(
      <OnDemandWorkoutSection
        workouts={[workout]}
        onStartWorkout={onStartWorkout}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Start workout' }))

    expect(onStartWorkout).toHaveBeenCalledOnce()
    expect(onStartWorkout).toHaveBeenCalledWith(workout.slug)
  })

  it('disables every card while a session start is in flight', () => {
    const workouts = listOnDemandWorkouts().slice(0, 2)

    render(
      <OnDemandWorkoutSection
        workouts={workouts}
        onStartWorkout={vi.fn()}
        startingSlug={workouts[0].slug}
      />,
    )

    expect(screen.getByRole('button', { name: 'Starting...' })).toBeDisabled()
    expect(screen.getAllByRole('button')).toHaveLength(2)
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
  })

  it('labels authored timed activity sessions before they start', () => {
    const workout = listOnDemandWorkouts().find((candidate) => candidate.slug === 'mobility-reset')
    if (!workout) throw new Error('Expected the authored mobility preset.')

    render(
      <OnDemandWorkoutSection
        workouts={[workout]}
        onStartWorkout={vi.fn()}
      />,
    )

    expect(screen.getByText('Timed activity · actual duration logged in the workout')).toBeVisible()
  })

  it('labels fixed multi-round timed sessions with their planned round count', () => {
    const workout = listOnDemandWorkouts().find((candidate) => candidate.slug === 'cardio-interval-rounds')
    if (!workout) throw new Error('Expected the authored cardio interval preset.')

    render(
      <OnDemandWorkoutSection
        workouts={[workout]}
        onStartWorkout={vi.fn()}
      />,
    )

    expect(screen.getByText('Timed activity · 6 rounds · actual duration logged in the workout')).toBeVisible()
  })
})
