// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MUSCLE_GROUPS } from '../../lib/muscleMap'
import type { MuscleRecoveryState } from '../../types'
import BodyMap from './BodyMap'

function recoveryState(muscleGroupId: number, recoveredPct: number): MuscleRecoveryState {
  return {
    muscleGroupId,
    fatigue: 1 - recoveredPct / 100,
    recoveredPct,
    lastTrainedAt: null,
  }
}

describe('BodyMap', () => {
  it('renders accessible front and back figures', () => {
    render(<BodyMap recovery={[]} />)

    expect(screen.getByRole('img', { name: 'Front muscle recovery' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Back muscle recovery' })).toBeInTheDocument()
  })

  it('maps fatigue to red and full recovery to warm neutral', () => {
    render(<BodyMap recovery={[recoveryState(1, 0), recoveryState(10, 100)]} />)

    const front = screen.getByRole('img', { name: 'Front muscle recovery' })
    const back = screen.getByRole('img', { name: 'Back muscle recovery' })
    const chestRegions = front.querySelectorAll('[data-muscle="1"]')
    const hamstringRegions = back.querySelectorAll('[data-muscle="10"]')

    expect(chestRegions).toHaveLength(2)
    expect(hamstringRegions).toHaveLength(2)
    chestRegions.forEach((region) => expect(region).toHaveAttribute('fill', 'hsl(6 70% 58%)'))
    hamstringRegions.forEach((region) => expect(region).toHaveAttribute('fill', 'hsl(28 12% 61%)'))
  })

  it('uses the neutral ready color for a muscle group absent from recovery input', () => {
    render(<BodyMap recovery={[recoveryState(1, 0)]} />)

    const front = screen.getByRole('img', { name: 'Front muscle recovery' })
    const absentRegions = front.querySelectorAll('[data-muscle="2"]')

    expect(absentRegions).toHaveLength(2)
    absentRegions.forEach((region) => expect(region).toHaveAttribute('fill', 'hsl(28 12% 61%)'))
  })

  it('uses curved anatomical regions and a visible color key', () => {
    render(<BodyMap recovery={[recoveryState(1, 50)]} />)

    const map = screen.getByRole('region', { name: 'Recovery map' })
    expect(map).toHaveTextContent('Fatigued')
    expect(map).toHaveTextContent('Recovering')
    expect(map).toHaveTextContent('Ready')
    expect(screen.getByRole('img', { name: 'Front muscle recovery' }).querySelectorAll('rect[data-muscle]')).toHaveLength(0)
    expect(screen.getByRole('img', { name: 'Front muscle recovery' }).querySelector('[data-muscle="1"]')).toHaveAttribute('fill', 'hsl(38 66% 60%)')
    // Compare channels, not serialized strings: DOM implementations round HSL-to-RGB conversion
    // differently (jsdom 31 gives 167 where jsdom 30 gave 168 for the same color).
    const keyColors = [...screen.getByLabelText('Recovery color key').querySelectorAll('i')]
      .map((swatch) => (swatch.style.backgroundColor.match(/\d+/g) ?? []).map(Number))
    const expected = [[223, 88, 73], [220, 171, 86], [168, 155, 144]]
    expect(keyColors).toHaveLength(expected.length)
    keyColors.forEach((channels, swatch) => {
      expect(channels).toHaveLength(3)
      channels.forEach((value, channel) => expect(Math.abs(value - expected[swatch][channel])).toBeLessThanOrEqual(1))
    })
  })
})

/*
 * The map promises a full body. Nothing asserted that it delivers one: the FRONT and BACK region
 * tables are hand-placed literals, so a muscle group added to the canonical map is silently absent
 * from the figures, and a typo'd id silently paints a muscle that does not exist. Both are the kind
 * of omission that looks fine in a screenshot - the silhouette still renders.
 */
describe('BodyMap: coverage of the canonical muscle set', () => {
  function renderedMuscleIds(): Set<number> {
    const ids = new Set<number>()
    for (const name of ['Front muscle recovery', 'Back muscle recovery']) {
      const figure = screen.getByRole('img', { name })
      figure.querySelectorAll('[data-muscle]').forEach((node) => {
        ids.add(Number(node.getAttribute('data-muscle')))
      })
    }
    return ids
  }

  it('paints every canonical muscle group somewhere on the body', () => {
    render(<BodyMap recovery={[]} />)
    const painted = renderedMuscleIds()

    const missing = MUSCLE_GROUPS.filter((g) => !painted.has(g.id)).map((g) => `${g.id} ${g.name}`)
    expect(missing, 'canonical muscles with no region on the map').toEqual([])
  })

  it('paints no region for a muscle group that is not canonical', () => {
    render(<BodyMap recovery={[]} />)
    const canonical = new Set(MUSCLE_GROUPS.map((g) => g.id))

    const unknown = [...renderedMuscleIds()].filter((id) => !canonical.has(id))
    expect(unknown, 'map regions pointing at non-canonical muscle ids').toEqual([])
  })

  it('tints every region of one muscle identically, so the map cannot contradict itself', () => {
    // Bilateral muscles are drawn as mirrored paths; a per-path lookup bug would let the left and
    // right side of the same muscle report different recovery.
    render(<BodyMap recovery={[recoveryState(9, 30)]} />)

    for (const name of ['Front muscle recovery', 'Back muscle recovery']) {
      const figure = screen.getByRole('img', { name })
      for (const group of MUSCLE_GROUPS) {
        const regions = [...figure.querySelectorAll(`[data-muscle="${group.id}"]`)]
        if (regions.length < 2) continue
        const fills = new Set(regions.map((r) => r.getAttribute('fill')))
        expect(fills.size, `${group.name} on the ${name} figure`).toBe(1)
      }
    }
  })

  it('distinguishes a fully fatigued muscle from one with no data at all', () => {
    // Zero and missing must not look alike: 0% is the red endpoint, absent is treated as fresh,
    // because a muscle that was never trained is rested rather than wrecked.
    render(<BodyMap recovery={[recoveryState(1, 0)]} />)
    const front = screen.getByRole('img', { name: 'Front muscle recovery' })

    const zero = front.querySelector('[data-muscle="1"]')?.getAttribute('fill')
    const absent = front.querySelector('[data-muscle="14"]')?.getAttribute('fill')

    expect(zero).toBe('hsl(6 70% 58%)')
    expect(absent).toBe('hsl(28 12% 61%)')
    expect(zero).not.toBe(absent)
  })
})
