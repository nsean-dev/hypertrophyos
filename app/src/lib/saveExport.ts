// Saving an export file. The browser downloads it through an <a download> link. Capacitor's iOS
// WebView ignores those links, which would leave the native app with no way to back up: the file
// is written to the app's cache and handed to the iOS share sheet (Save to Files, AirDrop, Mail).
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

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

async function nativeShare(filename: string, write: () => Promise<{ uri: string }>): Promise<void> {
  const { uri } = await write()
  try {
    await Share.share({ title: filename, files: [uri] })
  } catch (err) {
    // Dismissing the share sheet is not a failure the lifter needs to hear about.
    if (err instanceof Error && /cancel/i.test(err.message)) return
    throw err
  }
}

export async function saveExportText(filename: string, text: string, type: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    browserDownload(filename, new Blob([text], { type }))
    return
  }
  await nativeShare(filename, () =>
    Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 }))
}

export async function saveExportBlob(filename: string, blob: Blob): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    browserDownload(filename, blob)
    return
  }
  const data = await blobToBase64(blob)
  await nativeShare(filename, () => Filesystem.writeFile({ path: filename, data, directory: Directory.Cache }))
}
