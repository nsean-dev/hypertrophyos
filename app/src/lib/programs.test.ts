import { describe, expect, it } from 'vitest'
import { formatProgramProgress, resolveProgramDayPosition } from './programs'
import type { Program } from '../types'

function program(p: Partial<Program> = {}): Program {
  return {
    id: 'prog_test',
    name: 'Program',
    notes: null,
    status: 'active',
    source: 'manual',
    cycleCount: 4,
    currentCycleIndex: 1,
    currentTemplateIndex: 2,
    workoutsPerWeek: 3,
    scheduleDays: [1, 3, 5],
    sessionDurationMin: 45,
    trainingSplit: 'upper_lower',
    goal: 'build_muscle',
    gymProfileId: null,
    deloadMode: 'none',
    createdAt: 1,
    updatedAt: 1,
    ...p,
  }
}

describe('formatProgramProgress', () => {
  it('formats bounded cycle and day progress', () => {
    expect(formatProgramProgress(program(), 3)).toBe('Cycle 2 of 4 - Day 3 of 3')
  })

  it('handles programs without ordered days', () => {
    expect(formatProgramProgress(program(), 0)).toBe('No workout days yet')
  })

  it('clamps out-of-range cursors for display', () => {
    expect(
      formatProgramProgress(
        program({ cycleCount: 2, currentCycleIndex: 99, currentTemplateIndex: -5 }),
        4,
      ),
    ).toBe('Cycle 2 of 2 - Day 1 of 4')
  })

  it('falls back safely when imported counts or cursors are non-finite', () => {
    expect(formatProgramProgress(
      program({
        cycleCount: Number.POSITIVE_INFINITY,
        currentCycleIndex: Number.NaN,
        currentTemplateIndex: Number.POSITIVE_INFINITY,
      }),
      4,
    )).toBe('Cycle 1 of 1 - Day 1 of 4')
    expect(formatProgramProgress(program(), Number.NaN)).toBe('No workout days yet')
    expect(resolveProgramDayPosition(Number.POSITIVE_INFINITY, 4)).toEqual({
      index: 0,
      number: 1,
      total: 4,
      progressPct: 0,
    })
    expect(resolveProgramDayPosition(99, 4.9)).toEqual({
      index: 3,
      number: 4,
      total: 4,
      progressPct: 75,
    })
    expect(resolveProgramDayPosition(-99, 4)).toEqual({
      index: 0,
      number: 1,
      total: 4,
      progressPct: 0,
    })
    expect(resolveProgramDayPosition(0, Number.NEGATIVE_INFINITY)).toBeNull()
  })
})
