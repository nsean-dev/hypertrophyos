// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import WarmupVisibilityToggle from './WarmupVisibilityToggle'

afterEach(() => cleanup())

const CASES = [
  { showWarmups: true, label: 'Hide warm-ups', next: false },
  { showWarmups: false, label: 'Show warm-ups', next: true },
] as const

describe('WarmupVisibilityToggle', () => {
  it.each(CASES)('renders the $label state with an explicit pressed value', ({ showWarmups, label }) => {
    render(<WarmupVisibilityToggle showWarmups={showWarmups} onChange={vi.fn()} />)

    const button = screen.getByRole('button', { name: label })
    expect(button).toHaveTextContent(label)
    expect(button).toHaveAttribute('aria-pressed', String(showWarmups))
    expect(button).toHaveAttribute('type', 'button')
  })

  it.each(CASES)('calls onChange once with the opposite value from $label', async ({ showWarmups, label, next }) => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<WarmupVisibilityToggle showWarmups={showWarmups} onChange={onChange} />)

    await user.click(screen.getByRole('button', { name: label }))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(next)
  })
})
