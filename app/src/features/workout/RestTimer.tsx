import { useEffect, useRef, useState } from 'react'

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
  } catch {
    /* audio not available */
  }
}

function fmt(s: number): string {
  const safe = Number.isFinite(s) ? Math.max(0, Math.floor(s)) : 0
  const m = Math.floor(safe / 60)
  const sec = safe % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

/**
 * Countdown rest timer. `startToken` changes each time a set is logged, which
 * (re)starts the countdown from `seconds`. Beeps + flashes on reaching zero.
 */
export default function RestTimer({
  seconds,
  startToken,
}: {
  seconds: number
  startToken: number
}) {
  const [remaining, setRemaining] = useState(0)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Auto-start when a new set is logged.
  useEffect(() => {
    if (startToken === 0) return
    setRemaining(seconds)
    setRunning(true)
    setDone(false)
  }, [startToken, seconds])

  useEffect(() => {
    if (!running) return
    intervalRef.current = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          setRunning(false)
          setDone(true)
          beep()
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [running])

  if (!running && !done && remaining === 0) {
    return null
  }

  return (
    <div
      className={`sticky bottom-0 z-10 flex items-center justify-between rounded-card border px-4 py-2.5 ${
        done
          ? 'animate-pulse border-success bg-success/15 text-success'
          : 'ol-card text-ink'
      }`}
    >
      <span className="text-sm font-medium">{done ? 'Rest complete!' : 'Resting'}</span>
      <div className="flex items-center gap-3">
        <span className="font-mono text-lg tabular-nums">{fmt(remaining)}</span>
        {running ? (
          <button
            onClick={() => {
              setRunning(false)
              setRemaining(0)
            }}
            className="rounded-md bg-surface-2 px-2 py-1 text-xs"
          >
            Skip
          </button>
        ) : (
          <button
            onClick={() => {
              setRemaining(seconds)
              setRunning(true)
              setDone(false)
            }}
            className="rounded-md bg-accent px-2 py-1 text-xs font-semibold text-accent-ink"
          >
            Restart
          </button>
        )}
      </div>
    </div>
  )
}
