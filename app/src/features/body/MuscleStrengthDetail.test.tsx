// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StrengthScores } from '../../engines/strength'
import { muscleGroupById } from '../../lib/muscleMap'
import { useMuscleScoreSeries, useStrength } from '../../ui/hooks'
import MuscleStrengthDetail from './MuscleStrengthDetail'

const routerMocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  params: { muscleId: '1' },
}))

const trendChartMocks = vi.hoisted(() => ({
  props: undefined as { title: string; weeks: number } | undefined,
}))

vi.mock('react-router', () => ({
  useNavigate: () => routerMocks.navigate,
  useParams: () => routerMocks.params,
}))

vi.mock('../../ui/hooks', () => ({
  useMuscleScoreSeries: vi.fn(),
  useStrength: vi.fn(),
}))

vi.mock('../../ui/TrendChart', () => ({
  default: ({
    title,
    weeks,
    onWeeks,
  }: {
    title: string
    weeks: number
    onWeeks: (weeks: number) => void
  }) => {
    trendChartMocks.props = { title, weeks }

    return (
      <div data-testid="trend-chart">
        <p>{title}</p>
        <p data-testid="trend-weeks">{weeks}</p>
        <button onClick={() => onWeeks(5)}>1M</button>
        <button onClick={() => onWeeks(13)}>3M</button>
        <button onClick={() => onWeeks(26)}>6M</button>
        <button onClick={() => onWeeks(52)}>1Y</button>
      </div>
    )
  },
}))

const selectedMuscle = muscleGroupById(1)!

function strengthState(score: number | null): StrengthScores {
  return {
    overall: score ?? 0,
    perMuscle: score == null ? [] : [{ muscleGroupId: selectedMuscle.id, score }],
    perExercise: new Map<string, number>(),
  }
}

function renderDetail() {
  return render(<MuscleStrengthDetail />)
}

describe('MuscleStrengthDetail', () => {
  beforeEach(() => {
    routerMocks.navigate.mockReset()
    routerMocks.params = { muscleId: String(selectedMuscle.id) }
    trendChartMocks.props = undefined
    vi.mocked(useStrength).mockReset().mockReturnValue(strengthState(84))
    vi.mocked(useMuscleScoreSeries).mockReset().mockReturnValue([])
  })

  it('renders the selected muscle name, score, and current copy', () => {
    renderDetail()

    expect(screen.getByRole('heading', { name: selectedMuscle.name })).toBeVisible()
    expect(screen.getByText('Push · strength')).toBeVisible()
    expect(screen.getByText(`Current ${selectedMuscle.name} strength`)).toBeVisible()
    expect(screen.getByText('84')).toBeVisible()
    expect(screen.getByText('Strength score over time')).toBeVisible()
    expect(
      screen.getByText(
        `Based on recent weighted lifts for ${selectedMuscle.name}, normalized to bodyweight and faded over time.`,
      ),
    ).toBeVisible()
  })

  it('shows the fallback when the selected muscle has no current score', () => {
    vi.mocked(useStrength).mockReturnValue(strengthState(null))

    renderDetail()

    expect(screen.getByText(`Current ${selectedMuscle.name} strength`).previousElementSibling).toHaveTextContent('—')
  })

  it('shows an actionable state when the route names an unknown muscle', async () => {
    routerMocks.params = { muscleId: '999' }

    renderDetail()

    expect(screen.getByText('Muscle not found')).toBeVisible()
    expect(screen.getByText('This muscle is not available. Return to the Body tab to choose another one.')).toBeVisible()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Open Body' }))
    expect(routerMocks.navigate).toHaveBeenCalledWith('/body')
  })

  it('navigates back when the Back button is clicked', async () => {
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByRole('button', { name: 'Back' }))

    expect(routerMocks.navigate).toHaveBeenCalledWith(-1)
  })

  it('requests the selected muscle trend with the default week window', () => {
    renderDetail()

    expect(useMuscleScoreSeries).toHaveBeenCalledWith(selectedMuscle.id, 26)
    expect(trendChartMocks.props).toEqual({ title: 'Strength score over time', weeks: 26 })
  })

  it('passes a changed trend window to TrendChart', async () => {
    const user = userEvent.setup()
    renderDetail()

    await user.click(screen.getByRole('button', { name: '1Y, last year' }))

    expect(trendChartMocks.props).toEqual({ title: 'Strength score over time', weeks: 52 })
  })
})
