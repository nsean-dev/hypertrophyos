import { describe, expect, it } from 'vitest'
import { plural } from './plural'

describe('plural', () => {
  it('uses the singular only for exactly one', () => {
    expect(plural(1, 'exercise')).toBe('1 exercise')
    expect(plural(0, 'exercise')).toBe('0 exercises')
    expect(plural(2, 'set')).toBe('2 sets')
  })
})
