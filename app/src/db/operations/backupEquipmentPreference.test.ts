import { describe, expect, it } from 'vitest'
import { normalizeBackupPlan } from './backupNormalize'
import { DEFAULT_PLAN } from '../db'

describe('equipment preference in backups', () => {
  it('round-trips a valid preference, keeps legacy plans unchanged, and rejects unknown values', () => {
    expect(normalizeBackupPlan({ ...DEFAULT_PLAN, equipmentPreference: 'free_weights' }).equipmentPreference).toBe('free_weights')
    expect('equipmentPreference' in normalizeBackupPlan({ ...DEFAULT_PLAN })).toBe(false)
    expect(() => normalizeBackupPlan({ ...DEFAULT_PLAN, equipmentPreference: 'kettlebells' })).toThrow(/equipmentPreference/)
  })
})
