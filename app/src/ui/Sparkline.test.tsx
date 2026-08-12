// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import Sparkline from './Sparkline'

describe('Sparkline', () => {
  afterEach(() => cleanup())

  it('renders no chart when the series has fewer than two values', () => {
    for (const values of [[], [42]] as number[][]) {
      const { container } = render(<Sparkline values={values} />)

      expect(container.querySelector('svg')).toBeNull()
      cleanup()
    }
  })

  it('renders a polyline and a circle at the last point for a normal series', () => {
    const { container } = render(<Sparkline values={[10, 20, 15]} />)
    const svg = container.querySelector('svg')
    const polyline = svg?.querySelector('polyline')
    const circle = svg?.querySelector('circle')

    expect(svg).toBeInTheDocument()
    expect(polyline).toBeInTheDocument()
    expect(circle).toBeInTheDocument()
    expect(polyline).toHaveAttribute('points', '4.0,52.0 140.0,4.0 276.0,28.0')
    expect(circle).toHaveAttribute('cx', '276.0')
    expect(circle).toHaveAttribute('cy', '28.0')
  })

  it('keeps coordinates finite for a constant-value series', () => {
    const { container } = render(<Sparkline values={[5, 5, 5]} />)
    const svg = container.querySelector('svg')
    const polyline = svg?.querySelector('polyline')
    const circle = svg?.querySelector('circle')

    expect(polyline).toBeInTheDocument()
    expect(circle).toBeInTheDocument()
    expect(polyline?.getAttribute('points')).not.toMatch(/NaN|Infinity/)
    expect(circle).toHaveAttribute('cx', '276.0')
    expect(circle).toHaveAttribute('cy', '52.0')
    expect(Number.isFinite(Number(circle?.getAttribute('cx')))).toBe(true)
    expect(Number.isFinite(Number(circle?.getAttribute('cy')))).toBe(true)
  })

  it('applies configured dimensions and colors to the SVG elements', () => {
    const color = '#22C55E'
    const { container } = render(
      <Sparkline values={[2, 8]} width={160} height={40} color={color} />,
    )
    const svg = container.querySelector('svg')
    const polyline = svg?.querySelector('polyline')
    const circle = svg?.querySelector('circle')

    expect(svg).toHaveAttribute('viewBox', '0 0 160 40')
    expect(svg).toHaveAttribute('preserveAspectRatio', 'none')
    expect(svg?.style.width).toBe('100%')
    expect(svg?.style.height).toBe('40px')
    expect(polyline).toHaveAttribute('stroke', color)
    expect(circle).toHaveAttribute('fill', color)
  })
})
