// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import EmptyState from './EmptyState'

describe('EmptyState', () => {
  afterEach(() => cleanup())

  it('renders the missing item, reason, and the provided next action in one shared shape', () => {
    render(
      <EmptyState
        title="No workout history yet"
        description="Log a workout to start building your history."
        action={<button type="button">Start a workout</button>}
      />,
    )

    const state = screen.getByTestId('empty-state')
    expect(state).toBeVisible()
    expect(state).toHaveTextContent('No workout history yet')
    expect(state).toHaveTextContent('Log a workout to start building your history.')
    expect(screen.getByRole('button', { name: 'Start a workout' })).toBeVisible()
    expect(state).toHaveClass('rounded-card', 'border-dashed', 'bg-surface')
  })

  it('supports an explanatory empty state when there is no safe action', () => {
    render(
      <EmptyState
        title="No comparison yet"
        description="A second logged cycle is needed before this comparison can be calculated."
      />,
    )

    expect(screen.getByTestId('empty-state')).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
