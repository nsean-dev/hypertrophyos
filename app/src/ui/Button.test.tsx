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
    ['danger', 'bg-danger', 'text-danger-ink'],
    ['outline', 'border-ink/10', 'text-muted'],
    ['subtle', 'bg-base-deep', 'text-muted'],
    ['selected', 'bg-accent/15', 'text-accent'],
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

  it('supports left alignment for compound action rows', () => {
    render(<Button align="left">Compound action</Button>)

    expect(screen.getByRole('button', { name: 'Compound action' })).toHaveClass('text-left')
  })

  // Radius is a separate axis from variant because the same accent action appears as rounded-lg in
  // forms and rounded-card inside cards. Defaulting to lg keeps every already-migrated call site
  // byte-identical; only sites that ask for another radius change.
  it.each([
    ['md', 'rounded-md'],
    ['lg', 'rounded-lg'],
    ['card', 'rounded-card'],
    ['full', 'rounded-full'],
  ] as const)('applies the %s radius', (radius, radiusClass) => {
    render(<Button radius={radius}>Radius action</Button>)
    expect(screen.getByRole('button', { name: 'Radius action' })).toHaveClass(radiusClass)
  })

  it('defaults to the lg radius so existing call sites are unaffected', () => {
    render(<Button>Default radius</Button>)
    expect(screen.getByRole('button', { name: 'Default radius' })).toHaveClass('rounded-lg')
  })

  // `selected` is a state chip, not the primary action: it must not render as a filled accent
  // button, or the "on" state of a filter would be indistinguishable from the screen's main CTA.
  it('keeps the selected state visually distinct from the primary action', () => {
    render(
      <>
        <Button variant="selected">Chip</Button>
        <Button variant="primary">Action</Button>
      </>,
    )
    const chip = screen.getByRole('button', { name: 'Chip' })
    expect(chip).toHaveClass('bg-accent/15', 'ring-1')
    expect(chip).not.toHaveClass('bg-accent')
    expect(screen.getByRole('button', { name: 'Action' })).toHaveClass('bg-accent')
  })

  // xs is for dense rows (chips, the 7-across weekday grid). It must still own a 44px target on a
  // coarse pointer - a dense layout is not a licence to ship an untappable control.
  it('keeps the coarse-pointer touch target at the xs size', () => {
    render(<Button size="xs">Dense</Button>)
    const button = screen.getByRole('button', { name: 'Dense' })
    expect(button).toHaveClass('px-2', '[@media(pointer:coarse)]:min-h-11')
    expect(button).not.toHaveClass('px-3')
  })
  // tertiary and ghost are different roles in the palette: `muted` is secondary text, `muted-deep`
  // is tertiary. If tertiary ever collapsed onto ghost's tone the distinction would vanish
  // silently, since both are transparent text buttons that look nearly identical in review.
  it('keeps the tertiary tone distinct from ghost', () => {
    render(
      <>
        <Button variant="tertiary">Tertiary</Button>
        <Button variant="ghost">Ghost</Button>
      </>,
    )
    const tertiary = screen.getByRole('button', { name: 'Tertiary' })
    expect(tertiary).toHaveClass('text-muted-deep')
    expect(tertiary).not.toHaveClass('text-muted')
    expect(screen.getByRole('button', { name: 'Ghost' })).toHaveClass('text-muted')
  })

  // size="none" exists for text-only controls that own their own rhythm. If it ever gained padding
  // or a type step it would silently reflow every inline control that opted into it.
  it('adds no padding or type scale at size none', () => {
    render(<Button size="none">Inline</Button>)
    const button = screen.getByRole('button', { name: 'Inline' })
    for (const cls of ['px-2', 'px-3', 'px-4', 'py-1', 'py-2', 'ol-secondary', 'ol-button-label']) {
      expect(button).not.toHaveClass(cls)
    }
  })
})
