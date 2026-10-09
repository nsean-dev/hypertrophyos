import { useEffect, useState } from 'react'

/** Keep local-day surfaces current through midnight and when a suspended app returns. */
export function useLocalToday(): Date {
  // oxlint-disable-next-line react/purity -- the initial local day is the day at first render
  const [today, setToday] = useState(() => new Date())

  useEffect(() => {
    let midnightTimer = 0

    function scheduleNextMidnight() {
      window.clearTimeout(midnightTimer)
      const now = new Date()
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      midnightTimer = window.setTimeout(
        refreshToday,
        Math.max(0, nextMidnight.getTime() - now.getTime() + 50),
      )
    }

    function refreshToday() {
      setToday(new Date())
      scheduleNextMidnight()
    }

    function refreshWhenVisible() {
      if (document.visibilityState === 'hidden') return
      refreshToday()
    }

    scheduleNextMidnight()
    window.addEventListener('focus', refreshWhenVisible)
    window.addEventListener('pageshow', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearTimeout(midnightTimer)
      window.removeEventListener('focus', refreshWhenVisible)
      window.removeEventListener('pageshow', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [])

  return today
}
