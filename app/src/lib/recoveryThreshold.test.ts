import { describe, expect, it } from 'vitest'
import { recoveryStatus } from './recoveryThreshold'

describe('recoveryStatus', () => {
  it('treats a value just under the threshold as recovering and never shows the threshold', () => {
    expect(recoveryStatus(34.6, 35)).toEqual({ recovering: true, shownPct: 34 })
  })
  it('treats the threshold itself as recovered', () => {
    expect(recoveryStatus(35, 35)).toEqual({ recovering: false, shownPct: 35 })
  })
  it('rounds recovered values normally', () => {
    expect(recoveryStatus(80.5, 35)).toEqual({ recovering: false, shownPct: 81 })
  })
})
