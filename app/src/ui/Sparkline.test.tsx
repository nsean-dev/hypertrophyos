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

/*
 * Charts are drawn from user data, so they meet whatever the data does. The failure this guards was
 * measured, not imagined: before the filter, a series of [1, NaN, 3] emitted
 * "4.0,NaN 140.0,NaN 276.0,NaN" - one bad value poisoned min, then range, then every coordinate, so
 * an SVG polyline drew nothing and the chart was silently blank with no error to explain it.
 */
describe('Sparkline: degenerate series', () => {
  function pointsFor(values: number[]): { points: string | null; cx: string | null; rendered: boolean } {
    const { container } = render(<Sparkline values={values} />)
    const polyline = container.querySelector('polyline')
    const circle = container.querySelector('circle')
    return {
      points: polyline?.getAttribute('points') ?? null,
      cx: circle?.getAttribute('cx') ?? null,
      rendered: polyline != null,
    }
  }

  it.each([
    ['a NaN in the middle', [1, Number.NaN, 3]],
    ['a positive infinity', [1, Number.POSITIVE_INFINITY, 3]],
    ['a negative infinity', [1, Number.NEGATIVE_INFINITY, 3]],
    ['negative values', [-5, -10, -1]],
    ['a large outlier', [1, 1, 1_000_000_000]],
    ['all identical values', [7, 7, 7]],
    ['a tiny spread', [1, 1.0000001]],
  ] as const)('emits no NaN or Infinity coordinate for %s', (_label, values) => {
    const { points, cx } = pointsFor([...values])
    expect(points).not.toMatch(/NaN|Infinity/)
    expect(cx).not.toMatch(/NaN|Infinity/)
  })

  it('plots the good points either side of a bad one instead of blanking the chart', () => {
    // The whole point of the filter: one unusable value costs one point, not the entire series.
    const { points } = pointsFor([1, Number.NaN, 3])
    expect(points?.split(' ')).toHaveLength(2)
    expect(points).not.toMatch(/NaN/)
  })

  it('keeps every plotted coordinate inside the viewBox', () => {
    const width = 280
    const height = 56
    const { container } = render(<Sparkline values={[-40, 0, 993, 12]} width={width} height={height} />)
    const points = container.querySelector('polyline')?.getAttribute('points') ?? ''

    const coords = points.split(' ').map((pair) => pair.split(',').map(Number))
    expect(coords.length).toBeGreaterThan(0)
    for (const [x, y] of coords) {
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(width)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(height)
    }
  })

  it('draws nothing when too few values survive filtering', () => {
    // Consistent with the existing "fewer than two points" rule rather than a second empty state.
    expect(pointsFor([Number.NaN, Number.NaN]).rendered).toBe(false)
    expect(pointsFor([1, Number.NaN]).rendered).toBe(false)
    expect(pointsFor([Number.POSITIVE_INFINITY, 5]).rendered).toBe(false)
  })
})
