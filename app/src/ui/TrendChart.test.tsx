// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SeriesPoint } from '../engines/strength'
import TrendChart from './TrendChart'

const sparklineMock = vi.hoisted(() => ({ values: undefined as number[] | undefined }))

vi.mock('./Sparkline', () => ({
  default: ({ values }: { values: number[] }) => {
    sparklineMock.values = values
    return <div data-testid="sparkline" />
  },
}))

const SERIES: SeriesPoint[] = [
  { date: 1, value: 101 },
  { date: 2, value: 250 },
  { date: 3, value: 175 },
]

describe('TrendChart', () => {
  beforeEach(() => {
    sparklineMock.values = undefined
  })

  afterEach(() => cleanup())

  it('shows loading while the series is unresolved', () => {
    render(<TrendChart title="Strength score over time" series={undefined} weeks={26} onWeeks={vi.fn()} />)

    expect(screen.getByText('Strength score over time')).toBeVisible()
    expect(screen.getByRole('status', { name: 'Loading strength score over time' })).toBeVisible()
    expect(screen.queryByTestId('sparkline')).not.toBeInTheDocument()
    expect(screen.queryByText('Current')).not.toBeInTheDocument()
  })

  it('shows the insufficient-history message for a one-point series', () => {
    render(
      <TrendChart
        title="Est. 1RM trend"
        series={[{ date: 1, value: 101 }]}
        weeks={5}
        onWeeks={vi.fn()}
      />,
    )

    expect(screen.getByText('Not enough history for this trend')).toBeVisible()
    expect(screen.getByText('Log more workouts in this range to see the trend.')).toBeVisible()
    expect(screen.queryByTestId('sparkline')).not.toBeInTheDocument()
    expect(screen.queryByText('Average')).not.toBeInTheDocument()
  })

  it('renders the chart and exact formatted Current, Average, and Personal record values', () => {
    const format = vi.fn((value: number) => `${value.toFixed(2)} pts`)

    render(
      <TrendChart
        title="Strength score over time"
        series={SERIES}
        weeks={13}
        onWeeks={vi.fn()}
        format={format}
      />,
    )

    expect(screen.getByTestId('sparkline')).toBeVisible()
    expect(sparklineMock.values).toEqual([101, 250, 175])
    expect(screen.getByText('Current').previousElementSibling).toHaveTextContent('175.00 pts')
    expect(screen.getByText('Average').previousElementSibling).toHaveTextContent('175.33 pts')
    expect(screen.getByText('Personal record').previousElementSibling).toHaveTextContent('250.00 pts')
    expect(format).toHaveBeenNthCalledWith(1, 175)
    expect(format).toHaveBeenNthCalledWith(2, 175.33333333333334)
    expect(format).toHaveBeenNthCalledWith(3, 250)
  })

  it('styles the selected timeframe and reports every timeframe selection', async () => {
    const user = userEvent.setup()
    const onWeeks = vi.fn()

    render(<TrendChart title="Strength score over time" series={SERIES} weeks={26} onWeeks={onWeeks} />)

    const buttons = [
      screen.getByRole('button', { name: '1M, last month' }),
      screen.getByRole('button', { name: '3M, last 3 months' }),
      screen.getByRole('button', { name: '6M, last 6 months' }),
      screen.getByRole('button', { name: '1Y, last year' }),
    ]

    expect(buttons[0]).toHaveClass('text-muted')
    expect(buttons[1]).toHaveClass('text-muted')
    expect(buttons[2]).toHaveClass('bg-accent', 'text-accent-ink')
    expect(buttons[3]).toHaveClass('text-muted')
    expect(buttons[2]).not.toHaveClass('text-muted')

    for (const button of buttons) await user.click(button)

    expect(onWeeks.mock.calls).toEqual([[5], [13], [26], [52]])
  })
})
