// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import LoadingState from './LoadingState'

describe('LoadingState', () => {
  afterEach(() => cleanup())

  it('defaults to a delayed shimmer skeleton that is still announced by its label', () => {
    render(<LoadingState label="Loading recovery status" title="Recovery status" />)

    const state = screen.getByRole('status', { name: 'Loading recovery status' })
    expect(state).toHaveAttribute('data-loading-variant', 'skeleton')
    expect(state).toHaveClass('ol-delayed-reveal')
    expect(screen.getByText('Recovery status')).toBeVisible()
    expect(state.querySelectorAll('.ol-skeleton')).toHaveLength(3)
    expect(state.querySelector('.ol-skeleton')?.parentElement).toHaveAttribute('aria-hidden', 'true')
    expect(screen.queryByText('Loading recovery status')).not.toBeInTheDocument()
  })

  it('renders a whole-screen skeleton for route and app-start loads', () => {
    render(<LoadingState label="Loading app" variant="page" />)

    const state = screen.getByRole('status', { name: 'Loading app' })
    expect(state).toHaveAttribute('data-loading-variant', 'page')
    expect(state).toHaveClass('ol-delayed-reveal')
    expect(state.querySelectorAll('.ol-skeleton').length).toBeGreaterThanOrEqual(5)
    expect(screen.queryByText('Loading app')).not.toBeInTheDocument()
  })

  it('keeps a plain, immediately visible message when asked for one', () => {
    render(<LoadingState label="Loading workout history" variant="message" />)

    const state = screen.getByRole('status', { name: 'Loading workout history' })
    expect(state).toHaveAttribute('data-loading-variant', 'message')
    expect(state).not.toHaveClass('ol-delayed-reveal')
    expect(screen.getByText('Loading workout history')).toBeVisible()
    expect(state.querySelector('.ol-skeleton')).toBeNull()
  })
})
