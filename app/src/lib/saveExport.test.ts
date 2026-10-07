// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ native: false, writeFile: vi.fn(), share: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.native } }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: { writeFile: mocks.writeFile },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: mocks.share } }))

const { saveExportBlob, saveExportText } = await import('./saveExport')

describe('saveExport', () => {
  beforeEach(() => {
    mocks.native = false
    mocks.writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/backup.json' })
    mocks.share.mockReset().mockResolvedValue(undefined)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
  })

  it('downloads through a link in the browser', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await expect(saveExportText('backup.json', '{}', 'application/json')).resolves.toBe('completed')
    expect(click).toHaveBeenCalledOnce()
    expect(mocks.writeFile).not.toHaveBeenCalled()
    click.mockRestore()
  })

  it('writes the file and opens the share sheet in the native app', async () => {
    mocks.native = true
    await expect(saveExportText('backup.json', '{"a":1}', 'application/json')).resolves.toBe('completed')
    expect(mocks.writeFile).toHaveBeenCalledWith({ path: 'backup.json', data: '{"a":1}', directory: 'CACHE', encoding: 'utf8' })
    expect(mocks.share).toHaveBeenCalledWith({ title: 'backup.json', files: ['file:///cache/backup.json'] })
  })

  it('writes binary exports as base64 in the native app', async () => {
    mocks.native = true
    await expect(saveExportBlob('card.png', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })))
      .resolves.toBe('completed')
    expect(mocks.writeFile).toHaveBeenCalledWith({ path: 'card.png', data: 'AQID', directory: 'CACHE' })
  })

  it('reports a dismissed native share sheet without treating it as an error', async () => {
    mocks.native = true
    mocks.share.mockRejectedValueOnce(new Error('Share canceled'))
    await expect(saveExportText('a.csv', 'x', 'text/csv')).resolves.toBe('cancelled')
  })
})
