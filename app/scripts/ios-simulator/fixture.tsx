// Built only by prepare.mjs into the simulator's copied assets. Never part of the app entrypoint.
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { LocalNotifications } from '@capacitor/local-notifications'
import { db, DEFAULT_SETTINGS, DEFAULT_PLAN } from '../../src/db/db'
import { exportHypertrophyOSBackup, restoreHypertrophyOSBackup, exportWorkoutsCsv, importWorkoutCsv } from '../../src/db/operations'
import { saveExportText } from '../../src/lib/saveExport'
import { endRestForWorkout } from '../../src/lib/restSession'
import { RestTimerActivity } from '../../src/lib/nativeRestActivity'
import { REST_TIMER_STORAGE_KEY } from '../../src/lib/restTimerPersistence'
import RestTimer from '../../src/features/workout/RestTimer'
import WorkoutDetail from '../../src/features/history/WorkoutDetail'
import Layout from '../../src/ui/Layout'
import { reportError } from '../../src/ui/errors'
import '../../src/index.css'

const workoutId = 'simulator-workout'
const restId = 'simulator-rest'
const completedAt = Date.now() - 60_000
const originalStorageWrite = Storage.prototype.setItem
await db.settings.put({ ...DEFAULT_SETTINGS, onboardingCompletedAt: completedAt })
await db.planConfig.put(DEFAULT_PLAN)
await db.workouts.put({ id: workoutId, name: 'Simulator Session', status: 'completed', source: 'manual', startedAt: completedAt - 600_000, completedAt, programId: null, programTemplateId: null, programCycleIndex: null })
await db.workoutExercises.put({ id: 'simulator-we', workoutId, exerciseId: 'Barbell_Bench_Press_-_Medium_Grip', orderIndex: 0, isFocus: false, supersetGroup: null, targetSets: 1, targetReps: 8, targetWeightKg: 60, restSeconds: 60, progressionAction: null, progressionReasons: [] })
await db.exerciseSets.put({ id: 'simulator-set', workoutExerciseId: 'simulator-we', setIndex: 0, reps: 8, weightKg: 60, durationS: null, distanceM: null, incline: null, resistance: null, setType: 'drop', isWarmup: false, note: 'Unicode café 💪', multiplier: 1, rir: 1, hitFailure: false, loggedAt: completedAt - 1_000 })
await db.exerciseSetSegments.put({ id: 'simulator-segment', exerciseSetId: 'simulator-set', segmentIndex: 0, reps: 6, weightKg: 40, partialReps: null, rir: 0, hitFailure: true, restSeconds: 0, loggedAt: completedAt - 500 })

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}

async function readText(path: string): Promise<string> {
  const result = await Filesystem.readFile({ path, directory: Directory.Cache, encoding: Encoding.UTF8 })
  assert(typeof result.data === 'string', 'Expected a UTF-8 file')
  return result.data
}

// Measure rendered controls against WKWebView's real safe areas. Class-name checks and a
// desktop browser cannot establish that the cutout and home indicator are actually cleared.
function SafeAreaVerification() {
  const [status, setStatus] = useState('Ready to check safe areas')
  useEffect(() => {
    const reset = () => setStatus('Ready to check safe areas')
    window.addEventListener('resize', reset)
    return () => window.removeEventListener('resize', reset)
  }, [])

  function check() {
    const probe = document.createElement('div')
    probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
    document.body.appendChild(probe)
    const style = getComputedStyle(probe)
    const top = parseFloat(style.paddingTop)
    const right = parseFloat(style.paddingRight)
    const bottom = parseFloat(style.paddingBottom)
    const left = parseFloat(style.paddingLeft)
    probe.remove()
    try {
      const landscape = innerWidth > innerHeight
      assert(landscape ? left > 0 && right > 0 : top > 0 && bottom > 0,
        'Run on an iPhone with a cutout and viewport-fit=cover')
      const controls = document.querySelectorAll('header button, header a, main, nav a, [role="alert"]')
      assert(controls.length >= 8, 'Production shell controls are missing')
      for (const control of controls) {
        const rect = control.getBoundingClientRect()
        const name = control.getAttribute('aria-label') ?? control.textContent ?? control.tagName
        assert(rect.left >= left - 1 && rect.right <= innerWidth - right + 1,
          `${name} overlaps a horizontal safe area`)
        assert(rect.top >= top - 1 && rect.bottom <= innerHeight - bottom + 1,
          `${name} overlaps a vertical safe area`)
      }
      const alert = document.querySelector('[role="alert"]')
      const tabs = document.querySelector('nav')
      assert(alert && tabs, 'Show the safe-area alert before checking')
      assert(alert.getBoundingClientRect().bottom <= tabs.getBoundingClientRect().top + 1,
        'Error alert overlaps the bottom tabs')
      setStatus(`PASS safe areas: ${landscape ? 'landscape' : 'portrait'}; insets ${top}/${right}/${bottom}/${left}`)
    } catch (error) {
      setStatus(`FAIL safe areas: ${String(error)}`)
    }
  }

  return <section className="p-4">
    <h1 className="ol-screen-title">Layout verification</h1>
    <p role="status" className="my-4">{status}</p>
    <button onClick={() => reportError(new Error('Fixture write failure'), 'Could not save set', {
      label: 'Retry', onClick: () => {},
    })}>Show safe-area alert</button>
    <button onClick={check} className="ml-4">Check safe areas</button>
  </section>
}

export function Fixture() {
  const [screen, setScreen] = useState('exports')
  const [status, setStatus] = useState('Ready')
  const [token, setToken] = useState(0)
  const [seconds, setSeconds] = useState(60)
  const [probe, setProbe] = useState('Reading alerts')
  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const [pending, delivered, live] = await Promise.all([
          LocalNotifications.getPending(), LocalNotifications.getDeliveredNotifications(), RestTimerActivity.active(),
        ])
        const record = JSON.parse(localStorage.getItem(REST_TIMER_STORAGE_KEY) ?? 'null')
        if (active) setProbe(`Pending alerts: ${pending.notifications.length}; Delivered alerts: ${delivered.notifications.length}; Persisted: ${record ? 'yes' : 'no'}; Rest bound: ${record?.maxRemainingSeconds ?? record?.totalSeconds ?? 0}; Live activities: ${live.activities.length}`)
      } catch (error) {
        if (active) setProbe(`FAIL ${String(error)}`)
      }
    }
    void refresh()
    const interval = setInterval(() => void refresh(), 500)
    return () => { active = false; clearInterval(interval) }
  }, [])

  async function run(action: () => Promise<void>, label: string) {
    setStatus(`Running ${label}`)
    try { await action(); setStatus(`PASS ${label}`) }
    catch (error) { setStatus(`FAIL ${label}: ${String(error)}`) }
  }

  async function backup() {
    const text = await exportHypertrophyOSBackup()
    await saveExportText('simulator-backup.json', text, 'application/json')
    const saved = await readText('simulator-backup.json')
    assert(saved === text, 'Backup bytes changed')
    const result = await restoreHypertrophyOSBackup(saved)
    assert(result.setsRestored === 1 && result.setSegmentsRestored === 1, 'Grouped backup restore lost data')
    assert((await db.exerciseSets.get('simulator-set'))?.note === 'Unicode café 💪', 'Unicode note changed')
  }

  async function csv() {
    const text = await exportWorkoutsCsv()
    await saveExportText('simulator-workouts.csv', text, 'text/csv')
    const saved = await readText('simulator-workouts.csv')
    assert(saved === text, 'CSV bytes changed')
    const result = await importWorkoutCsv(saved)
    assert(result.setsImported === 0 && result.duplicateSetsSkipped === 1, 'CSV reimport duplicated history')
  }

  async function checkPng() {
    const { data } = await Filesystem.readFile({ path: 'simulator-session-card.png', directory: Directory.Cache })
    assert(typeof data === 'string', 'Expected base64 PNG')
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
    assert(bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71, 'Invalid PNG signature')
    const view = new DataView(bytes.buffer)
    assert(view.getUint32(16) === 1080 && view.getUint32(20) === 1350, 'Incorrect card dimensions')
  }

  if (screen === 'layout') return <MemoryRouter><Routes>
    <Route path="/" element={<Layout />}><Route index element={<SafeAreaVerification />} /></Route>
  </Routes></MemoryRouter>

  return <div className="h-full overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
    <h1>Simulator verification</h1>
    <nav style={{ display: 'flex', gap: 8 }}>
      {['exports', 'report', 'rest', 'layout'].map(name => <button key={name} onClick={() => setScreen(name)}>{name}</button>)}
    </nav>
    <p role="status">{status}</p>
    {screen === 'exports' && <>
      <button onClick={() => void run(backup, 'JSON backup')}>JSON backup</button>
      <button onClick={() => void run(csv, 'CSV export')}>CSV export</button>
    </>}
    {screen === 'report' && <>
      <button onClick={() => void run(checkPng, 'PNG bytes')}>Check PNG bytes</button>
      <button onClick={() => void run(async () => {
        const svg = await readText('simulator-session-card.svg')
        assert(svg.startsWith('<svg') && svg.includes('Simulator Session'), 'Invalid SVG card')
      }, 'SVG bytes')}>Check SVG bytes</button>
      <MemoryRouter initialEntries={[`/log/${workoutId}`]}><Routes>
        <Route path="/log/:workoutId" element={<WorkoutDetail />} />
      </Routes></MemoryRouter>
    </>}
    {screen === 'rest' && <>
      <p>{probe}</p>
      <button onClick={() => { setSeconds(60); setToken(value => value + 1) }}>Start long rest</button>
      <button onClick={() => {
        localStorage.removeItem(REST_TIMER_STORAGE_KEY)
        Storage.prototype.setItem = function (key, value) {
          if (key === REST_TIMER_STORAGE_KEY) throw new DOMException('Fixture quota failure', 'QuotaExceededError')
          originalStorageWrite.call(this, key, value)
        }
        setSeconds(60); setToken(value => value + 1)
      }}>Start rest without storage</button>
      <button onClick={() => { setSeconds(4); setToken(value => value + 1) }}>Start short rest</button>
      <button onClick={() => {
        endRestForWorkout(restId)
        Storage.prototype.setItem = originalStorageWrite
      }}>End workout rest</button>
      <RestTimer seconds={seconds} startToken={token} workoutId={restId} />
    </>}
  </div>
}

createRoot(document.getElementById('root')!).render(<Fixture />)
