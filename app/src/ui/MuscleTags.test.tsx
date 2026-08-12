// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MUSCLE_GROUPS } from '../lib/muscleMap'
import MuscleTags from './MuscleTags'

describe('MuscleTags', () => {
  it('renders canonical muscle labels in order with role-specific styles', () => {
    const primaryMuscle = MUSCLE_GROUPS[0]
    const secondaryMuscle = MUSCLE_GROUPS[3]

    const { container } = render(
      <MuscleTags
        muscles={[
          { muscleGroupId: primaryMuscle.id, role: 'primary', weight: 1 },
          { muscleGroupId: secondaryMuscle.id, role: 'secondary', weight: 0.5 },
        ]}
      />,
    )

    const tags = Array.from(container.querySelectorAll('span'))
    expect(tags.map((tag) => tag.textContent)).toEqual([primaryMuscle.name, secondaryMuscle.name])

    const primaryTag = screen.getByText(primaryMuscle.name, { exact: true })
    const secondaryTag = screen.getByText(secondaryMuscle.name, { exact: true })
    expect(primaryTag).toBeVisible()
    expect(secondaryTag).toBeVisible()
    expect(screen.queryByText(String(primaryMuscle.id), { exact: true })).not.toBeInTheDocument()
    expect(screen.queryByText(String(secondaryMuscle.id), { exact: true })).not.toBeInTheDocument()

    expect(primaryTag).toHaveClass('bg-accent/15', 'text-accent')
    expect(primaryTag).not.toHaveClass('bg-surface-2', 'text-muted')
    expect(secondaryTag).toHaveClass('bg-surface-2', 'text-muted')
    expect(secondaryTag).not.toHaveClass('bg-accent/15', 'text-accent')
  })
})
