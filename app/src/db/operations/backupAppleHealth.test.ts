import { describe, expect, it } from 'vitest'
import { normalizeBackupSettings } from './backupFields'
import { DEFAULT_SETTINGS } from '../db'

describe('Apple Health opt-in in backups', () => {
  it('is never restored, because Health permission belongs to the device that granted it', () => {
    const restored = normalizeBackupSettings({ ...DEFAULT_SETTINGS, appleHealthEnabled: true })
    expect('appleHealthEnabled' in restored).toBe(false)
  })
})
