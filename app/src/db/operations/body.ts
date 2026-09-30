import {
db,
newId,
getSettings
} from '../db'
import { filterRowsAt,filterTimestampedAt } from '../../lib/historyTime'
import type {
BodyMetric,
ProgressPhoto,
ProgressPhotoPose
} from '../../types'
import { sanitizeNote,sanitizeRange,validLoggedAt } from './shared'

// ---- Body composition ------------------------------------------------------

export type BodyMetricInput = Partial<Omit<BodyMetric, 'id'>>

export function normalizeBodyMetricPatch(patch: BodyMetricInput): BodyMetricInput {
  const out: BodyMetricInput = {}
  if ('loggedAt' in patch) out.loggedAt = validLoggedAt(patch.loggedAt)
  if ('bodyweightKg' in patch) out.bodyweightKg = sanitizeRange(patch.bodyweightKg, 1000)
  if ('bodyFatPct' in patch) out.bodyFatPct = sanitizeRange(patch.bodyFatPct, 100)
  if ('chestCm' in patch) out.chestCm = sanitizeRange(patch.chestCm, 1000)
  if ('waistCm' in patch) out.waistCm = sanitizeRange(patch.waistCm, 1000)
  if ('hipsCm' in patch) out.hipsCm = sanitizeRange(patch.hipsCm, 1000)
  if ('armCm' in patch) out.armCm = sanitizeRange(patch.armCm, 1000)
  if ('thighCm' in patch) out.thighCm = sanitizeRange(patch.thighCm, 1000)
  if ('note' in patch) out.note = sanitizeNote(patch.note)
  return out
}

export function buildBodyMetricRecord(
  data: BodyMetricInput,
  id = newId('bm'),
  now = Date.now(),
): BodyMetric {
  const clean = normalizeBodyMetricPatch({ ...data, loggedAt: data.loggedAt ?? now })
  return {
    id,
    loggedAt: clean.loggedAt ?? now,
    bodyweightKg: clean.bodyweightKg ?? null,
    bodyFatPct: clean.bodyFatPct ?? null,
    chestCm: clean.chestCm ?? null,
    waistCm: clean.waistCm ?? null,
    hipsCm: clean.hipsCm ?? null,
    armCm: clean.armCm ?? null,
    thighCm: clean.thighCm ?? null,
    note: clean.note ?? null,
  }
}

export function latestBodyweightMetricAt(
  metrics: readonly BodyMetric[],
  asOf: number,
): BodyMetric | undefined {
  return filterRowsAt(metrics, asOf).find((metric) => metric.bodyweightKg != null && metric.bodyweightKg > 0)
}

export async function syncBodyweightSettingFromLatestMetric(): Promise<void> {
  const metrics = await db.bodyMetrics
    .orderBy('loggedAt')
    .reverse()
    .toArray()
  const latest = latestBodyweightMetricAt(metrics, Date.now())
  if (latest?.bodyweightKg != null) {
    const current = await getSettings({ createIfMissing: false })
    await db.settings.put({ ...current, bodyweightKg: latest.bodyweightKg, id: 'singleton' })
  }
}

export async function createBodyMetric(data: BodyMetricInput): Promise<string> {
  const metric = buildBodyMetricRecord(data)
  await db.transaction('rw', db.bodyMetrics, db.settings, async () => {
    await db.bodyMetrics.add(metric)
    await syncBodyweightSettingFromLatestMetric()
  })
  return metric.id
}

export async function updateBodyMetric(id: string, patch: BodyMetricInput): Promise<void> {
  await db.transaction('rw', db.bodyMetrics, db.settings, async () => {
    await db.bodyMetrics.update(id, normalizeBodyMetricPatch(patch))
    await syncBodyweightSettingFromLatestMetric()
  })
}

export async function deleteBodyMetric(id: string): Promise<void> {
  await db.transaction('rw', db.bodyMetrics, db.settings, async () => {
    await db.bodyMetrics.delete(id)
    await syncBodyweightSettingFromLatestMetric()
  })
}

export async function listBodyMetrics(asOf = Date.now()): Promise<BodyMetric[]> {
  const metrics = await db.bodyMetrics.orderBy('loggedAt').reverse().toArray()
  return filterRowsAt(metrics, asOf)
}

export async function latestBodyMetric(asOf = Date.now()): Promise<BodyMetric | undefined> {
  return (await listBodyMetrics(asOf))[0]
}

// ---- Progress photos -------------------------------------------------------

export const PROGRESS_PHOTO_POSES: readonly ProgressPhotoPose[] = ['front', 'side', 'back', 'other']
/** Decimal bytes; this is also the browser-file boundary enforced by the Body view. */
export const MAX_PROGRESS_PHOTO_FILE_BYTES = 6_000_000
export const MAX_PROGRESS_PHOTO_DATA_URL_LENGTH =
  'data:image/jpeg;base64,'.length + Math.ceil(MAX_PROGRESS_PHOTO_FILE_BYTES / 3) * 4
export const PROGRESS_PHOTO_DATA_URL_PREFIX_RE = /^data:image\/(?:jpeg|png|webp|gif);base64,/i

export type ProgressPhotoInput = Pick<ProgressPhoto, 'imageDataUrl'> &
  Partial<Omit<ProgressPhoto, 'id' | 'imageDataUrl' | 'createdAt'>>

export function sanitizeProgressPhotoPose(value: unknown): ProgressPhotoPose {
  return typeof value === 'string' && (PROGRESS_PHOTO_POSES as readonly string[]).includes(value)
    ? (value as ProgressPhotoPose)
    : 'other'
}

export function sanitizeProgressPhotoDataUrl(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Progress photo image data is required.')
  const dataUrl = value.trim()
  if (dataUrl.length > MAX_PROGRESS_PHOTO_DATA_URL_LENGTH) {
    throw new Error('Progress photo image data is too large.')
  }
  if (!PROGRESS_PHOTO_DATA_URL_PREFIX_RE.test(dataUrl)) {
    throw new Error('Progress photo must be a PNG, JPEG, WebP, or GIF image.')
  }
  const payload = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const paddingBytes = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0
  const content = payload.slice(0, payload.length - paddingBytes)
  const validPadding = paddingBytes === 0 || content.length % 4 === 4 - paddingBytes
  if (
    content.length === 0 ||
    !/^[A-Za-z0-9+/]+$/.test(content) ||
    payload.length % 4 !== 0 ||
    !validPadding
  ) {
    throw new Error('Progress photo must be a PNG, JPEG, WebP, or GIF image.')
  }
  const decodedBytes = (payload.length / 4) * 3 - paddingBytes
  if (decodedBytes > MAX_PROGRESS_PHOTO_FILE_BYTES) {
    throw new Error('Progress photo image data is too large.')
  }
  return dataUrl
}

export function buildProgressPhotoRecord(
  data: ProgressPhotoInput,
  id = newId('pp'),
  now = Date.now(),
): ProgressPhoto {
  return {
    id,
    takenAt: validLoggedAt(data.takenAt ?? now),
    pose: sanitizeProgressPhotoPose(data.pose),
    imageDataUrl: sanitizeProgressPhotoDataUrl(data.imageDataUrl),
    note: sanitizeNote(data.note),
    createdAt: validLoggedAt(now),
  }
}

export async function createProgressPhoto(data: ProgressPhotoInput): Promise<string> {
  const photo = buildProgressPhotoRecord(data)
  await db.progressPhotos.add(photo)
  return photo.id
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  await db.progressPhotos.delete(id)
}

export function filterProgressPhotosAt(photos: readonly ProgressPhoto[], asOf: number): ProgressPhoto[] {
  return filterTimestampedAt(photos, (photo) => photo.takenAt, asOf)
}

export async function listProgressPhotos(asOf = Date.now()): Promise<ProgressPhoto[]> {
  const photos = await db.progressPhotos.orderBy('takenAt').reverse().toArray()
  return filterProgressPhotosAt(photos, asOf)
}
