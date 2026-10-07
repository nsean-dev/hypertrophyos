// Saving an export file. The browser downloads it through an <a download> link. Capacitor's iOS
// WebView ignores those links, which would leave the native app with no way to back up: the file
// is written to the app's cache and handed to the iOS share sheet (Save to Files, AirDrop, Mail).
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

export type ExportResult = 'completed' | 'cancelled'

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the export file.'))
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.readAsDataURL(blob)
  })
}

function browserDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

async function nativeShare(filename: string, write: () => Promise<{ uri: string }>): Promise<ExportResult> {
  const { uri } = await write()
  try {
    await Share.share({ title: filename, files: [uri] })
    return 'completed'
  } catch (err) {
    // Dismissing the share sheet is a normal outcome, but callers must not report that a file
    // was shared or saved when the lifter cancelled it.
    if (err instanceof Error && /cancel/i.test(err.message)) return 'cancelled'
    throw err
  }
}

/** Share user-requested plain text through the native share sheet (for example, a workout report). */
export async function shareText(title: string, text: string): Promise<ExportResult> {
  try {
    await Share.share({ title, text })
    return 'completed'
  } catch (err) {
    if (err instanceof Error && /cancel/i.test(err.message)) return 'cancelled'
    throw err
  }
}

export async function saveExportText(filename: string, text: string, type: string): Promise<ExportResult> {
  if (!Capacitor.isNativePlatform()) {
    browserDownload(filename, new Blob([text], { type }))
    return 'completed'
  }
  return nativeShare(filename, () =>
    Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 }))
}

export async function saveExportBlob(filename: string, blob: Blob): Promise<ExportResult> {
  if (!Capacitor.isNativePlatform()) {
    browserDownload(filename, blob)
    return 'completed'
  }
  const data = await blobToBase64(blob)
  return nativeShare(filename, () => Filesystem.writeFile({ path: filename, data, directory: Directory.Cache }))
}
