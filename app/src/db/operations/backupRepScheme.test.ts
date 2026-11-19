import { describe, expect, it } from 'vitest'
import { normalizeBackupProgram } from './backupNormalize'
import { atomicProgramRecord } from './testing/fixtures'

describe('program rep scheme in backups', () => {
  it('keeps legacy programs without a rep scheme unchanged and preserves a saved scheme', () => {
    const legacy = atomicProgramRecord({ id: 'prog-legacy' })
    expect('repScheme' in normalizeBackupProgram(legacy, 'p')).toBe(false)
    expect(normalizeBackupProgram({ ...legacy, repScheme: 'undulating' }, 'p').repScheme).toBe('undulating')
  })

  it('keeps the effort ramp flag optional and validated', () => {
    const legacy = atomicProgramRecord({ id: 'prog-rir' })
    expect('rirRamp' in normalizeBackupProgram(legacy, 'p')).toBe(false)
    expect(normalizeBackupProgram({ ...legacy, rirRamp: true }, 'p').rirRamp).toBe(true)
    expect(() => normalizeBackupProgram({ ...legacy, rirRamp: 'yes' }, 'p')).toThrow(/rirRamp/)
  })

  it('rejects an unknown rep scheme', () => {
    expect(() => normalizeBackupProgram({ ...atomicProgramRecord({ id: 'p2' }), repScheme: 'wavy' }, 'p')).toThrow(/repScheme/)
  })
})
