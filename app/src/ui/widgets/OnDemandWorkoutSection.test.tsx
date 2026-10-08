// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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

    fireEvent.click(screen.getByRole('button', { name: `Start ${workout.name}` }))

    expect(onStartWorkout).toHaveBeenCalledOnce()
    expect(onStartWorkout).toHaveBeenCalledWith(workout.slug)
  })

  it('searches workout names, descriptions, and exercise names locally', () => {
    render(
      <OnDemandWorkoutSection
        workouts={listOnDemandWorkouts()}
        onStartWorkout={vi.fn()}
      />,
    )

    const search = screen.getByRole('searchbox', { name: 'Search on-demand workouts' })
    fireEvent.change(search, { target: { value: '  dumbbell foundation ' } })

    expect(screen.getByRole('button', { name: 'Start Dumbbell Foundation' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start Bodyweight Foundation' })).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'gym-friendly' } })

    expect(screen.getByRole('button', { name: 'Start Pull + Arms' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start Bodyweight Foundation' })).not.toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'Band Good Morning' } })

    expect(screen.getByRole('button', { name: 'Start Resistance Band Basics' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start Pull + Arms' })).not.toBeInTheDocument()
  })

  it('matches the displayed approximate duration', () => {
    const workouts = listOnDemandWorkouts()
    const expected = workouts.filter((workout) => workout.durationMin === 30)

    render(
      <OnDemandWorkoutSection
        workouts={workouts}
        onStartWorkout={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search on-demand workouts' }), {
      target: { value: '30 minutes' },
    })

    const results = within(screen.getByRole('list'))
    expect(results.getAllByRole('button')).toHaveLength(expected.length)
    for (const workout of expected) {
      expect(results.getByRole('button', { name: `Start ${workout.name}` })).toBeInTheDocument()
    }
  })

  it('offers a clear action when a search has no matches', () => {
    render(
      <OnDemandWorkoutSection
        workouts={listOnDemandWorkouts()}
        onStartWorkout={vi.fn()}
      />,
    )

    const search = screen.getByRole('searchbox', { name: 'Search on-demand workouts' })
    fireEvent.change(search, { target: { value: 'no matching workout' } })

    expect(screen.getByRole('status')).toHaveTextContent('No on-demand workouts match “no matching workout”.')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(search).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Start Bodyweight Foundation' })).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(listOnDemandWorkouts().length)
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

    expect(screen.getByRole('region', { name: 'On-demand workouts' })).toBeVisible()
    expect(screen.getByRole('list')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent(`Starting ${workouts[0].name}.`)
    expect(screen.getByRole('button', { name: `Starting ${workouts[0].name}` })).toBeDisabled()
    expect(screen.getAllByRole('button')).toHaveLength(2)
    for (const button of screen.getAllByRole('button')) expect(button).toBeDisabled()
  })

  it('honors the parent start lock when another workout is active or starting', () => {
    const workout = listOnDemandWorkouts()[0]

    render(
      <OnDemandWorkoutSection
        workouts={[workout]}
        onStartWorkout={vi.fn()}
        disabled
      />,
    )

    expect(screen.getByRole('button', { name: `Start ${workout.name}` })).toBeDisabled()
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

  it('shows an accessible empty state when no bundled session resolves', () => {
    render(
      <OnDemandWorkoutSection
        workouts={[]}
        onStartWorkout={vi.fn()}
      />,
    )

    expect(screen.getByRole('region', { name: 'On-demand workouts' })).toBeVisible()
    expect(screen.getByText('No on-demand workouts are available in this app build.')).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('reports a start error without disabling a retry', () => {
    const workout = listOnDemandWorkouts()[0]

    render(
      <OnDemandWorkoutSection
        workouts={[workout]}
        onStartWorkout={vi.fn()}
        errorMessage="Could not start this on-demand workout. No workout was created."
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('No workout was created.')
    expect(screen.getByRole('button', { name: `Start ${workout.name}` })).toBeEnabled()
  })
})
