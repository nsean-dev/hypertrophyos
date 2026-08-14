// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Button } from './index'

describe('Button', () => {
  afterEach(() => {
    cleanup()
  })

  it.each([
    ['primary', 'bg-accent', 'text-accent-ink'],
    ['secondary', 'bg-surface-2', 'text-muted'],
    ['ghost', 'bg-transparent', 'text-muted'],
    ['danger', 'bg-rose-600', 'text-white'],
  ] as const)('applies the %s variant', (variant, backgroundClass, textClass) => {
    render(
      <Button variant={variant} aria-label={`${variant} action`}>
        Action
      </Button>,
    )

    expect(screen.getByRole('button', { name: `${variant} action` })).toHaveClass(
      backgroundClass,
      textClass,
    )
  })

  it('owns the default touch target, focus, radius, and disabled treatment', () => {
    render(<Button disabled>Disabled action</Button>)

    const button = screen.getByRole('button', { name: 'Disabled action' })
    expect(button).toBeDisabled()
    expect(button).toHaveClass(
      'min-h-11',
      'rounded-lg',
      'focus-visible:outline',
      'focus-visible:outline-2',
      'focus-visible:outline-offset-3',
      'focus-visible:outline-ink',
      'disabled:cursor-not-allowed',
      'disabled:opacity-50',
    )
  })

  it('defaults to type button and still forwards an explicit native type', () => {
    render(
      <>
        <Button>Default type</Button>
        <Button type="submit">Submit type</Button>
      </>,
    )

    expect(screen.getByRole('button', { name: 'Default type' })).toHaveAttribute('type', 'button')
    expect(screen.getByRole('button', { name: 'Submit type' })).toHaveAttribute('type', 'submit')
  })

  it('forwards refs, native attributes, and event handlers', () => {
    const ref = createRef<HTMLButtonElement>()
    const onClick = vi.fn()

    render(
      <Button ref={ref} aria-label="Tracked action" data-state="ready" onClick={onClick}>
        Action
      </Button>,
    )

    const button = screen.getByRole('button', { name: 'Tracked action' })
    fireEvent.click(button)

    expect(ref.current).toBe(button)
    expect(button).toHaveAttribute('data-state', 'ready')
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('merges className with the primitive classes', () => {
    render(
      <Button className="custom-width" aria-label="Custom action">
        Action
      </Button>,
    )

    expect(screen.getByRole('button', { name: 'Custom action' })).toHaveClass(
      'custom-width',
      'min-h-11',
      'rounded-lg',
    )
  })
})
