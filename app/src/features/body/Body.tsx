import { useEffect, useRef, useState, type FormEvent } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import { Link, useSearchParams } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { useRecovery, useStrength, useStrengthSeries } from '../../ui/hooks'
import {
  createBodyMetric,
  createProgressPhoto,
  deleteBodyMetric,
  deleteProgressPhoto,
  filterProgressPhotosAt,
  listProgressPhotos,
  MAX_PROGRESS_PHOTO_FILE_BYTES,
  type BodyMetricInput,
  type ProgressPhotoInput,
} from '../../db/operations'
import { RECOVERY_CONFIG } from '../../engines/recovery'
import { MUSCLE_GROUPS, REGION_LABELS } from '../../lib/muscleMap'
import { localDateInputToMs, localDayKey } from '../../lib/date'
import { filterRowsAt, isWorkoutVisibleAt } from '../../lib/historyTime'
import { parseNonNegative } from '../../lib/num'
import { cmToDisplay, displayToCm, displayToKg, formatWeight, kgToDisplay, lengthUnit } from '../../lib/units'
import { surface, reportError } from '../../ui/errors'
import Sparkline from '../../ui/Sparkline'
import { sparklineAccessibleName } from '../../ui/sparklineAccessibleName'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import BodyMap from './BodyMap'
import type { BodyMetric, ProgressPhoto, ProgressPhotoPose, Region, Units } from '../../types'
import { AnchorButton, Button } from '../../ui'

const DAY_MS = 86_400_000
const MAX_TIMEOUT_MS = 2_147_483_647
const REGIONS: Region[] = ['push', 'pull', 'legs', 'core']
const PROGRESS_PHOTO_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const PHOTO_POSES: { value: ProgressPhotoPose; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'back', label: 'Back' },
  { value: 'other', label: 'Other' },
]
const MEASUREMENTS = [
  { key: 'chestCm', label: 'Chest' },
  { key: 'waistCm', label: 'Waist' },
  { key: 'hipsCm', label: 'Hips' },
  { key: 'armCm', label: 'Arm' },
  { key: 'thighCm', label: 'Thigh' },
] as const

/** Keep date-filtered local history current without requiring an unrelated DB write or rerender. */
function useEvaluationTime(boundaries: readonly number[] | undefined): number {
  const [asOf, setAsOf] = useState(() => Date.now())
  const nextBoundary =
    boundaries?.reduce(
      (nearest, timestamp) =>
        Number.isFinite(timestamp) && timestamp > asOf ? Math.min(nearest, timestamp) : nearest,
      Number.POSITIVE_INFINITY,
    ) ?? Number.POSITIVE_INFINITY

  useEffect(() => {
    if (!Number.isFinite(nextBoundary)) return
    const refresh = () => setAsOf(Date.now())
    const delay = Math.max(0, Math.min(MAX_TIMEOUT_MS, nextBoundary - Date.now()))
    const timeoutId = window.setTimeout(refresh, delay)
    return () => window.clearTimeout(timeoutId)
  }, [asOf, nextBoundary])

  useEffect(() => {
    const refresh = () => setAsOf(Date.now())
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return asOf
}

type MeasurementKey = (typeof MEASUREMENTS)[number]['key']
type BodyView = 'recovery' | 'strength' | 'composition' | 'photos'
type BodyMetricNumberKey = 'bodyweightKg' | 'bodyFatPct' | MeasurementKey

interface BodyMetricFormState {
  loggedAt: string
  weight: string
  bodyFat: string
  chest: string
  waist: string
  hips: string
  arm: string
  thigh: string
  note: string
}

interface ProgressPhotoFormState {
  takenAt: string
  pose: ProgressPhotoPose
  note: string
}

function emptyBodyMetricForm(): BodyMetricFormState {
  return {
    loggedAt: localDayKey(Date.now()),
    weight: '',
    bodyFat: '',
    chest: '',
    waist: '',
    hips: '',
    arm: '',
    thigh: '',
    note: '',
  }
}

function emptyProgressPhotoForm(): ProgressPhotoFormState {
  return {
    takenAt: localDayKey(Date.now()),
    pose: 'front',
    note: '',
  }
}

/** recovered% -> a red(fatigued) → amber → green(fresh) bar color. */
function barColor(pct: number): string {
  const hue = Math.round((pct / 100) * 130) // 0=red, 130=green
  return `hsl(${hue} 65% 45%)`
}

function Bar({ name, pct, label }: { name: string; pct: number; label: string }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-28 shrink-0 text-sm text-muted">{name}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-base-deep">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: barColor(pct) }} />
      </div>
      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted">{label}</span>
    </div>
  )
}

function dateInputToMs(value: string, now = Date.now()): number | null {
  const parsed = localDateInputToMs(value)
  if (parsed == null) return null
  // A date-only entry for today must not be future-dated during the morning. Keep historical and
  // future dates at local midday (the shared date helper's DST-safe representation), but stamp
  // today's entry at the current instant so it is immediately visible at the inclusive boundary.
  return localDayKey(parsed) === localDayKey(now) ? now : parsed
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatDelta(delta: number, suffix = ''): string {
  if (Math.abs(delta) < 0.05) return `0${suffix}`
  return `${delta > 0 ? '+' : ''}${Number(delta.toFixed(1))}${suffix}`
}

function numberValue(metric: BodyMetric, key: BodyMetricNumberKey): number | null {
  const value = metric[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function latestPair(metrics: BodyMetric[], key: BodyMetricNumberKey): [number | null, number | null] {
  const values = metrics.map((m) => numberValue(m, key)).filter((v): v is number => v != null)
  return [values[0] ?? null, values[1] ?? null]
}

function metricSeries(metrics: BodyMetric[], key: BodyMetricNumberKey): number[] {
  return [...metrics]
    .reverse()
    .map((m) => numberValue(m, key))
    .filter((v): v is number => v != null)
}

function parseMetric(value: string): number | null {
  return value.trim() === '' ? null : parseNonNegative(value)
}

function displayLengthInputToCm(value: string, units: Units): number | null {
  const n = parseMetric(value)
  return n == null ? null : displayToCm(n, units)
}

function formatLength(cm: number, units: Units): string {
  return `${Number(cmToDisplay(cm, units).toFixed(1))} ${lengthUnit(units)}`
}

function displayWeightInputToKg(value: string, units: Units): number | null {
  const n = parseMetric(value)
  return n == null ? null : displayToKg(n, units)
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read photo file.'))
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read photo file.'))
    }
    reader.readAsDataURL(file)
  })
}

function formatPose(pose: ProgressPhotoPose): string {
  return PHOTO_POSES.find((p) => p.value === pose)?.label ?? 'Other'
}

function MetricStat({
  label,
  value,
  previous,
  suffix,
}: {
  label: string
  value: string
  previous: number | null
  suffix?: string
}) {
  return (
    <div className="ol-card p-4">
      <p className="eyebrow mb-1">{label}</p>
      <p className="ol-numeric-readout text-ink">{value}</p>
      {previous != null && (
        <p className="mt-1 text-xs tabular-nums text-muted-deep">
          {formatDelta(Number(value.replace(/[^\d.-]/g, '')) - previous, suffix)}
        </p>
      )}
    </div>
  )
}

function BodyMetricInputField({
  label,
  value,
  onChange,
  suffix,
  max,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  suffix: string
  max?: number
}) {
  return (
    <label className="ol-row-label flex flex-col gap-1 text-muted">
      <span>{label}</span>
      <div className="flex items-center rounded-lg border border-ink/10 bg-base-deep px-2">
        <input
          type="number"
          inputMode="decimal"
          enterKeyHint="done"
          onKeyDown={dismissNumericKeyboardOnEnter}
          min={0}
          max={max}
          step={0.1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 bg-transparent py-2 text-sm tabular-nums text-ink"
        />
        <span className="ol-secondary shrink-0 text-muted-deep">{suffix}</span>
      </div>
    </label>
  )
}

function BodyCompositionView() {
  const metricRows = useLiveQuery(() => db.bodyMetrics.orderBy('loggedAt').reverse().toArray(), [])
  const settings = useLiveQuery(() => db.settings.get('singleton'), [])
  const asOf = useEvaluationTime(metricRows?.map((metric) => metric.loggedAt))
  const units = settings?.units ?? 'kg'
  const [form, setForm] = useState<BodyMetricFormState>(() => emptyBodyMetricForm())
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (metricRows === undefined) {
    return <LoadingState label="Loading body composition" />
  }

  const metrics = filterRowsAt(metricRows, asOf).sort(
    (a, b) => b.loggedAt - a.loggedAt || b.id.localeCompare(a.id),
  )

  const [latestWeightKg, previousWeightKg] = latestPair(metrics, 'bodyweightKg')
  const [latestBodyFat, previousBodyFat] = latestPair(metrics, 'bodyFatPct')
  const [latestWaist, previousWaist] = latestPair(metrics, 'waistCm')
  const weightKgValues = metricSeries(metrics, 'bodyweightKg')
  const weightValues = weightKgValues.map((kg) => kgToDisplay(kg, units))
  const bodyFatValues = metricSeries(metrics, 'bodyFatPct')
  const latest = metrics[0]

  function updateForm(patch: Partial<BodyMetricFormState>) {
    setForm((current) => ({ ...current, ...patch }))
    setMessage(null)
  }

  async function saveSnapshot(input: BodyMetricInput) {
    setSaving(true)
    try {
      await createBodyMetric(input)
      setForm(emptyBodyMetricForm())
      setMessage('Saved snapshot.')
    } catch (err) {
      reportError(err, 'Could not save body metric', {
        label: 'Retry',
        onClick: () => void saveSnapshot(input),
      })
    } finally {
      setSaving(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const loggedAt = dateInputToMs(form.loggedAt)
    if (loggedAt == null) {
      setMessage('Choose a valid snapshot date.')
      return
    }
    const metricValues = [form.weight, form.bodyFat, form.chest, form.waist, form.hips, form.arm, form.thigh]
    if (metricValues.some((value) => value.trim() !== '' && parseMetric(value) == null)) {
      setMessage('Use non-negative numbers for body metrics.')
      return
    }
    const bodyweightKg = displayWeightInputToKg(form.weight, units)
    const input: BodyMetricInput = {
      loggedAt,
      bodyweightKg,
      bodyFatPct: parseMetric(form.bodyFat),
      chestCm: displayLengthInputToCm(form.chest, units),
      waistCm: displayLengthInputToCm(form.waist, units),
      hipsCm: displayLengthInputToCm(form.hips, units),
      armCm: displayLengthInputToCm(form.arm, units),
      thighCm: displayLengthInputToCm(form.thigh, units),
      note: form.note,
    }
    const hasValue =
      bodyweightKg != null ||
      input.bodyFatPct != null ||
      input.chestCm != null ||
      input.waistCm != null ||
      input.hipsCm != null ||
      input.armCm != null ||
      input.thighCm != null ||
      form.note.trim() !== ''
    if (!hasValue) {
      setMessage('Add a value first.')
      return
    }
    await saveSnapshot(input)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <MetricStat
          label="Weight"
          value={latestWeightKg == null ? '—' : formatWeight(latestWeightKg, units, 1)}
          previous={previousWeightKg == null ? null : kgToDisplay(previousWeightKg, units)}
          suffix={` ${units}`}
        />
        <MetricStat
          label="Body fat"
          value={latestBodyFat == null ? '—' : `${Number(latestBodyFat.toFixed(1))}%`}
          previous={previousBodyFat}
          suffix="%"
        />
        <MetricStat
          label="Waist"
          value={latestWaist == null ? '—' : formatLength(latestWaist, units)}
          previous={previousWaist == null ? null : cmToDisplay(previousWaist, units)}
          suffix={` ${lengthUnit(units)}`}
        />
        <div className="ol-card p-4">
          <p className="eyebrow mb-1">Entries</p>
          <p className="ol-numeric-readout text-ink">{metrics.length}</p>
          <p className="mt-1 text-xs text-muted-deep">{latest ? formatDate(latest.loggedAt) : 'Add a snapshot to begin'}</p>
        </div>
      </div>

      <div className="ol-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">Trends</p>
          <span className="ol-secondary text-muted-deep">{metrics.length} snapshots</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Weight</p>
            {weightValues.length >= 2 ? (
              <Sparkline
                values={weightValues}
                color="#86B0FF"
                ariaLabel={sparklineAccessibleName(
                  'Weight',
                  weightKgValues,
                  'snapshots',
                  (kg) => formatWeight(kg, units, 1),
                )}
              />
            ) : (
              <EmptyState
                className="mt-2"
                title="Not enough weight history"
                description="Add another snapshot to see a weight trend."
                action={<AnchorButton href="#body-composition-form" size="sm">Add snapshot</AnchorButton>}
              />
            )}
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Body fat</p>
            {bodyFatValues.length >= 2 ? (
              <Sparkline
                values={bodyFatValues}
                color="#5BD58A"
                ariaLabel={sparklineAccessibleName(
                  'Body fat',
                  bodyFatValues,
                  'snapshots',
                  (value) => `${Number(value.toFixed(1))}%`,
                )}
              />
            ) : (
              <EmptyState
                className="mt-2"
                title="Not enough body-fat history"
                description="Add another snapshot with body-fat data to see a trend."
                action={<AnchorButton href="#body-composition-form" size="sm">Add snapshot</AnchorButton>}
              />
            )}
          </div>
        </div>
      </div>

      <form id="body-composition-form" onSubmit={onSubmit} className="ol-card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <h2 className="ol-card-title text-ink">Add snapshot</h2>
          <input
            type="date"
            aria-label="Snapshot date"
            value={form.loggedAt}
            onChange={(e) => updateForm({ loggedAt: e.target.value })}
            className="rounded-lg border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <BodyMetricInputField
            label="Weight"
            value={form.weight}
            onChange={(weight) => updateForm({ weight })}
            suffix={units === 'kg' ? 'kilograms' : 'pounds'}
            max={units === 'kg' ? 1000 : 2205}
          />
          <BodyMetricInputField
            label="Body fat"
            value={form.bodyFat}
            onChange={(bodyFat) => updateForm({ bodyFat })}
            suffix="%"
            max={100}
          />
          <BodyMetricInputField label="Chest" value={form.chest} onChange={(chest) => updateForm({ chest })} suffix={units === 'kg' ? 'centimeters' : 'inches'} />
          <BodyMetricInputField label="Waist" value={form.waist} onChange={(waist) => updateForm({ waist })} suffix={units === 'kg' ? 'centimeters' : 'inches'} />
          <BodyMetricInputField label="Hips" value={form.hips} onChange={(hips) => updateForm({ hips })} suffix={units === 'kg' ? 'centimeters' : 'inches'} />
          <BodyMetricInputField label="Arm" value={form.arm} onChange={(arm) => updateForm({ arm })} suffix={units === 'kg' ? 'centimeters' : 'inches'} />
          <BodyMetricInputField label="Thigh" value={form.thigh} onChange={(thigh) => updateForm({ thigh })} suffix={units === 'kg' ? 'centimeters' : 'inches'} />
        </div>
        <textarea
          value={form.note}
          onChange={(e) => updateForm({ note: e.target.value })}
          placeholder="Add a note"
          rows={2}
          className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink placeholder:text-muted-deep"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="min-h-4 text-xs text-muted-deep" aria-live="polite">
            {message}
          </p>
          <Button
            type="submit"
            disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </form>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="ol-card-title text-muted">Recent snapshots</h2>
          <span className="text-xs text-muted-deep">{metrics.length}</span>
        </div>
        {metrics.length === 0 ? (
          <EmptyState
            title="No body snapshots yet"
            description="Your body history is empty because no snapshot has been saved."
            action={<AnchorButton href="#body-composition-form" size="sm">Add snapshot</AnchorButton>}
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {metrics.slice(0, 8).map((m, index) => (
              <li key={m.id} className="ol-card p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{formatDate(m.loggedAt)}</p>
                    <p className="mt-1 text-xs text-muted">
                      {formatMetricLine(m, units)}
                    </p>
                    {m.note && <p className="mt-1 text-xs text-muted-deep">{m.note}</p>}
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    radius="md"
                    aria-label={`Delete body snapshot ${index + 1} from ${formatDate(m.loggedAt)}`}
                    onClick={() => {
                      if (confirm('Delete this snapshot?')) {
                        surface(deleteBodyMetric(m.id), 'Could not delete body metric', () => deleteBodyMetric(m.id))
                      }
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function ProgressPhotosView() {
  const photos = useLiveQuery(() => listProgressPhotos(), [])
  const asOf = useEvaluationTime(photos?.map((photo) => photo.takenAt))
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<ProgressPhotoFormState>(() => emptyProgressPhotoForm())
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [comparePose, setComparePose] = useState<ProgressPhotoPose>('front')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  if (photos === undefined) {
    return <LoadingState label="Loading progress photos" />
  }

  const visiblePhotos = [...filterProgressPhotosAt(photos, asOf)].sort(
    (a, b) => b.takenAt - a.takenAt || b.createdAt - a.createdAt || b.id.localeCompare(a.id),
  )
  const latest = visiblePhotos[0]
  const comparePhotos = visiblePhotos.filter((photo) => photo.pose === comparePose)
  const beforePhoto = comparePhotos[comparePhotos.length - 1] ?? null
  const afterPhoto = comparePhotos[0] ?? null

  function updateForm(patch: Partial<ProgressPhotoFormState>) {
    setForm((current) => ({ ...current, ...patch }))
    setMessage(null)
  }

  function onFileChange(file: File | null) {
    setMessage(null)
    if (!file) {
      setSelectedFile(null)
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    const mimeType = file.type.trim().toLowerCase()
    if (!PROGRESS_PHOTO_MIME_TYPES.has(mimeType)) {
      setSelectedFile(null)
      setMessage('Choose a PNG, JPEG, WebP, or GIF image. No photo was saved.')
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    if (file.size > MAX_PROGRESS_PHOTO_FILE_BYTES) {
      setMessage('Choose an image 6 MB or smaller. No photo was saved.')
      setSelectedFile(null)
      if (fileRef.current) fileRef.current.value = ''
      return
    }
    setSelectedFile(file)
  }

  async function savePhoto(file: File, photoForm: ProgressPhotoFormState, takenAt: number) {
    setSaving(true)
    try {
      const input: ProgressPhotoInput = {
        takenAt,
        pose: photoForm.pose,
        imageDataUrl: await readFileAsDataUrl(file),
        note: photoForm.note,
      }
      await createProgressPhoto(input)
      setForm(emptyProgressPhotoForm())
      setSelectedFile(null)
      if (fileRef.current) fileRef.current.value = ''
      setMessage('Saved photo.')
    } catch (err) {
      reportError(err, 'Could not save progress photo', {
        label: 'Retry',
        onClick: () => void savePhoto(file, photoForm, takenAt),
      })
    } finally {
      setSaving(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!selectedFile) {
      setMessage('Choose a photo first. No photo was saved.')
      return
    }
    const takenAt = dateInputToMs(form.takenAt)
    if (takenAt == null) {
      setMessage('Choose a valid photo date.')
      return
    }
    await savePhoto(selectedFile, form, takenAt)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="ol-card p-4">
          <p className="eyebrow mb-1">Photos</p>
          <p className="ol-numeric-readout text-ink">{visiblePhotos.length}</p>
          <p className="mt-1 text-xs text-muted-deep">{latest ? formatDate(latest.takenAt) : 'Add a photo to begin'}</p>
        </div>
        <div className="ol-card p-4">
          <p className="eyebrow mb-1">Latest pose</p>
          <p className="ol-card-title text-ink">{latest ? formatPose(latest.pose) : '—'}</p>
          <p className="mt-1 text-xs text-muted-deep">Local device record</p>
        </div>
      </div>

      <form id="progress-photo-form" onSubmit={onSubmit} className="ol-card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="ol-card-title text-ink">Add photo</h2>
          <input
            type="date"
            aria-label="Photo date"
            value={form.takenAt}
            onChange={(e) => updateForm({ takenAt: e.target.value })}
            className="rounded-lg border border-ink/10 bg-base-deep px-2 py-1.5 text-sm text-ink"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <input
            ref={fileRef}
            type="file"
            aria-label="Photo file"
            aria-describedby="progress-photo-file-help"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
            className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-accent-ink"
          />
          <select
            aria-label="Pose for new progress photo"
            value={form.pose}
            onChange={(e) => updateForm({ pose: e.target.value as ProgressPhotoPose })}
            className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            {PHOTO_POSES.map((pose) => (
              <option key={pose.value} value={pose.value}>
                {pose.label}
              </option>
            ))}
          </select>
          <p id="progress-photo-file-help" className="text-xs leading-5 text-muted-deep sm:col-span-2">
            Choose a PNG, JPEG, WebP, or GIF image up to 6 MB. Photos stay in this app&apos;s local data.
          </p>
          {selectedFile && (
            <p className="min-w-0 break-all text-xs text-ink sm:col-span-2" aria-live="polite">
              Selected photo: {selectedFile.name}
            </p>
          )}
        </div>
        <textarea
          value={form.note}
          onChange={(e) => updateForm({ note: e.target.value })}
          placeholder="Add a note"
          rows={2}
          className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink placeholder:text-muted-deep"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="min-h-4 text-xs text-muted-deep" aria-live="polite">
            {message}
          </p>
          <Button
            type="submit"
            disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </form>

      <section className="ol-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="ol-card-title text-ink">Compare</h2>
          <select
            aria-label="Pose to compare progress photos"
            value={comparePose}
            onChange={(e) => setComparePose(e.target.value as ProgressPhotoPose)}
            className="rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            {PHOTO_POSES.map((pose) => (
              <option key={pose.value} value={pose.value}>
                {pose.label}
              </option>
            ))}
          </select>
        </div>
        {beforePhoto && afterPhoto && beforePhoto.id !== afterPhoto.id ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <ProgressPhotoCompareImage label="Before" photo={beforePhoto} />
            <ProgressPhotoCompareImage label="After" photo={afterPhoto} />
          </div>
        ) : (
          <EmptyState
            title={`No ${formatPose(comparePose).toLowerCase()} comparison yet`}
            description="Add two photos in the same pose to compare progress."
            action={<AnchorButton href="#progress-photo-form" size="sm">Add photo</AnchorButton>}
          />
        )}
      </section>

      {visiblePhotos.length === 0 ? (
        <EmptyState
          title="No progress photos yet"
          description="Your photo timeline is empty because no photo has been saved."
          action={<AnchorButton href="#progress-photo-form" size="sm">Add photo</AnchorButton>}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visiblePhotos.map((photo, index) => (
            <ProgressPhotoCard key={photo.id} photo={photo} index={index} />
          ))}
        </ul>
      )}
    </div>
  )
}

function ProgressPhotoCompareImage({ label, photo }: { label: string; photo: ProgressPhoto }) {
  return (
    <figure>
      <img
        src={photo.imageDataUrl}
        alt={`${label} ${formatPose(photo.pose).toLowerCase()} progress photo`}
        className="aspect-3/4 w-full rounded-lg bg-base-deep object-cover"
      />
      <figcaption className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span>{label}</span>
        <span>{formatDate(photo.takenAt)}</span>
      </figcaption>
    </figure>
  )
}

function ProgressPhotoCard({ photo, index }: { photo: ProgressPhoto; index: number }) {
  return (
    <li className="ol-card overflow-hidden">
      <img
        src={photo.imageDataUrl}
        alt={`${formatPose(photo.pose)} progress photo from ${formatDate(photo.takenAt)}`}
        loading="lazy"
        decoding="async"
        className="aspect-3/4 w-full bg-base-deep object-cover"
      />
      <div className="flex items-start justify-between gap-3 p-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{formatDate(photo.takenAt)}</p>
          <p className="mt-1 text-xs text-muted">{formatPose(photo.pose)}</p>
          {photo.note && <p className="mt-1 text-xs text-muted-deep">{photo.note}</p>}
        </div>
        <Button
          variant="danger"
          size="sm"
          radius="md"
          aria-label={`Delete progress photo ${index + 1}: ${formatPose(photo.pose)}, ${formatDate(photo.takenAt)}`}
          onClick={() => {
            if (confirm('Delete this photo?')) {
              surface(deleteProgressPhoto(photo.id), 'Could not delete progress photo', () => deleteProgressPhoto(photo.id))
            }
          }}
        >
          Delete
        </Button>
      </div>
    </li>
  )
}

function formatMetricLine(metric: BodyMetric, units: Units): string {
  const parts: string[] = []
  if (metric.bodyweightKg != null) parts.push(formatWeight(metric.bodyweightKg, units, 1))
  if (metric.bodyFatPct != null) parts.push(`${Number(metric.bodyFatPct.toFixed(1))}% fat`)
  for (const { key, label } of MEASUREMENTS) {
    const value = metric[key]
    if (value != null) parts.push(`${label} ${formatLength(value, units)}`)
  }
  return parts.length ? parts.join(' · ') : 'Note only'
}

function RegionGroups({ render }: { render: (id: number, name: string) => React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      {REGIONS.map((region) => (
        <div key={region}>
          <h2 className="eyebrow mb-1">{REGION_LABELS[region]}</h2>
          {MUSCLE_GROUPS.filter((g) => g.region === region).map((g) => render(g.id, g.name))}
        </div>
      ))}
    </div>
  )
}

function RecoveryView() {
  const recovery = useRecovery()
  const completed = useLiveQuery(async () => {
    const now = Date.now()
    const workouts = await db.workouts.where('status').equals('completed').toArray()
    return workouts.filter((workout) => isWorkoutVisibleAt(workout, now))
  }, [])
  if (recovery === undefined) {
    return <LoadingState label="Loading recovery" />
  }
  const byId = new Map(recovery.map((s) => [s.muscleGroupId, s]))
  const freshCount = recovery.filter((s) => s.recoveredPct >= RECOVERY_CONFIG.freshThresholdPct).length
  const lastAt = (completed ?? []).reduce((m, w) => Math.max(m, w.completedAt ?? 0), 0)
  // oxlint-disable-next-line react/purity -- intentional as-of-render age; the view re-renders on every live-query update
  const daysSince = lastAt > 0 ? Math.floor((Date.now() - lastAt) / DAY_MS) : null

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        <div className="ol-card p-4">
          <p className="ol-numeric-readout text-ink">{daysSince ?? '—'}</p>
          <p className="mt-1 text-xs text-muted">
            {daysSince === null
              ? 'No workout has been logged yet. Log one to start recovery tracking.'
              : daysSince === 1
                ? 'day since last workout'
                : 'days since last workout'}
          </p>
        </div>
        <div className="ol-card p-4">
          <p className="ol-numeric-readout text-success">
            {freshCount}
          <span className="ol-secondary text-muted-deep">/14</span>
          </p>
          <p className="mt-1 text-xs text-muted">fresh muscle groups</p>
        </div>
      </div>
      <BodyMap recovery={recovery} />
      <RegionGroups
        render={(id, name) => {
          const pct = byId.get(id)?.recoveredPct ?? 100
          return <Bar key={id} name={name} pct={pct} label={`${pct}%`} />
        }}
      />
    </div>
  )
}

function StrengthView() {
  const strength = useStrength()
  const series = useStrengthSeries()
  if (strength === undefined) {
    return <LoadingState label="Loading strength" />
  }
  const byId = new Map(strength.perMuscle.map((s) => [s.muscleGroupId, s.score]))
  const trained = strength.perMuscle.filter((s) => s.score > 0).length
  const hasStrengthHistory = strength.perExercise.size > 0
  const values = (series ?? []).map((p) => p.overall)
  const pr = values.reduce((m, v) => Math.max(m, v), 0)
  const avg = values.length ? Math.round(values.reduce((s, v) => s + v, 0) / values.length) : 0

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-card border border-accent/40 bg-focus p-5 text-center">
        <p className="ol-numeric-readout text-accent">{hasStrengthHistory ? strength.overall : '—'}</p>
        <p className="mt-1 text-sm text-muted">Overall strength score</p>
        <p className="mt-2 text-xs text-muted-deep">
          Region-weighted across all 14 groups; groups without recent scores count as zero.
        </p>
        {!hasStrengthHistory && (
          <p className="mt-2 text-xs text-muted-deep">No strength score yet. Log weighted sets to build it.</p>
        )}
      </div>
      {series === undefined ? (
        <LoadingState
          label="Loading strength trend"
          variant="skeleton"
          title="Strength trend"
          className="border-0 bg-transparent p-0"
        />
      ) : values.length >= 2 ? (
        <div className="ol-card p-4">
          <p className="eyebrow mb-2">Trend · recent workouts</p>
          <Sparkline
            values={values}
            ariaLabel={sparklineAccessibleName(
              'Overall strength score over recent workouts',
              values,
              'workouts',
              (value) => String(Math.round(value)),
            )}
          />
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="ol-numeric-readout text-ink">{strength.overall}</p>
              <p className="ol-secondary text-muted-deep">Current</p>
            </div>
            <div>
              <p className="ol-numeric-readout text-ink">{avg}</p>
              <p className="ol-secondary text-muted-deep">Average</p>
            </div>
            <div>
              <p className="ol-numeric-readout text-brand">{pr}</p>
              <p className="ol-secondary text-muted-deep">Personal record</p>
            </div>
          </div>
        </div>
      ) : null}
      <RegionGroups
        render={(id, name) => {
          const score = byId.get(id) ?? 0
          return (
            <Link
              key={id}
              to={`/body/muscle/${id}`}
              className="flex min-h-11 items-center rounded-card px-1 hover:bg-surface-2"
            >
              <Bar name={name} pct={score} label={score > 0 ? String(score) : '—'} />
            </Link>
          )
        }}
      />
      <p className="text-center text-xs text-muted-deep">
        {trained}/14 muscle groups scored — tap a muscle for its trend.
      </p>
    </div>
  )
}

export default function Body() {
  const [params] = useSearchParams()
  const [view, setView] = useState<BodyView>(() => {
    const requested = params.get('view')
    return requested === 'strength' || requested === 'composition' || requested === 'photos'
      ? requested
      : 'recovery'
  })
  return (
    <div className="flex flex-col gap-5 px-4 py-6">
      <div>
        <h1 className="ol-screen-title text-ink">Body</h1>
        <div className="mt-3 grid w-full grid-cols-2 gap-1 rounded-xl bg-surface p-1 min-[412px]:inline-flex min-[412px]:w-auto">
          {(['recovery', 'strength', 'composition', 'photos'] as const).map((v) => (
            <Button
              key={v}
              variant={view === v ? 'primary' : 'ghost'}
              size="sm"
              radius="lg"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className="w-full min-[412px]:w-auto"
            >
              {/* Title Case in the text itself, not via CSS, so screen readers announce "Strength". */}
              {v.charAt(0).toUpperCase() + v.slice(1)}
            </Button>
          ))}
        </div>
      </div>

      {view === 'recovery' && <RecoveryView />}
      {view === 'strength' && <StrengthView />}
      {view === 'composition' && <BodyCompositionView />}
      {view === 'photos' && <ProgressPhotosView />}

      <p className="rounded-xl border border-dashed border-ink/[0.07] p-3 text-center text-xs text-muted-deep">
        Recovery drives the workout generator; strength scores, body snapshots, and photos track progress over time.
      </p>
    </div>
  )
}
