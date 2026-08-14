// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import LoadingState from './LoadingState'

describe('LoadingState', () => {
  afterEach(() => cleanup())

  it('renders a plain message for unpredictable loading', () => {
    render(<LoadingState label="Loading workout history" />)

    const state = screen.getByRole('status', { name: 'Loading workout history' })
    expect(state).toHaveAttribute('data-loading-variant', 'message')
    expect(screen.getByText('Loading workout history')).toBeVisible()
    expect(state.querySelector('.animate-pulse')).toBeNull()
  })

  it('renders one shared skeleton for predictable content shapes', () => {
    render(<LoadingState label="Loading recovery status" variant="skeleton" title="Recovery status" />)

    const state = screen.getByRole('status', { name: 'Loading recovery status' })
    expect(state).toHaveAttribute('data-loading-variant', 'skeleton')
    expect(screen.getByText('Recovery status')).toBeVisible()
    expect(state.querySelectorAll('.animate-pulse > div')).toHaveLength(3)
    expect(screen.queryByText('Loading recovery status')).not.toBeInTheDocument()
  })
})
