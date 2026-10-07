import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import AppStatus from './AppStatus'
import ErrorToast from './ErrorToast'
import { Button } from './Button'
import './workoutLog.css'

type IconProps = { className?: string }
const svg = 'fill-none stroke-current'

function IconDumbbell({ className = '' }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      strokeWidth="2"
      strokeLinecap="round"
      className={`${svg} ${className}`}
    >
      <path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11" />
    </svg>
  )
}
function IconBody({ className = '' }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      strokeWidth="2"
      strokeLinecap="round"
      className={`${svg} ${className}`}
    >
      <circle cx="12" cy="6" r="3" />
      <path d="M5 20c0-4 3-7 7-7s7 3 7 7" />
    </svg>
  )
}
function IconTarget({ className = '' }: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" strokeWidth="2" className={`${svg} ${className}`}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
    </svg>
  )
}
function IconLog({ className = '' }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      strokeWidth="2"
      strokeLinecap="round"
      className={`${svg} ${className}`}
    >
      <path d="M5 7h14M5 12h14M5 17h9" />
    </svg>
  )
}
function IconSettings({ className = '' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" strokeWidth="2" strokeLinecap="round" className={`${svg} ${className}`}>
      <path d="M4 6h8M16 6h4M4 12h4M12 12h8M4 18h6M14 18h6" />
      <circle cx="14" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="12" cy="18" r="2" />
    </svg>
  )
}

const tabs = [
  { to: '/', label: 'Workout', Icon: IconDumbbell, end: true },
  { to: '/body', label: 'Body', Icon: IconBody },
  { to: '/targets', label: 'Targets', Icon: IconTarget },
  { to: '/log', label: 'Log', Icon: IconLog },
]

export default function Layout() {
  const navigate = useNavigate()
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => {
    mainRef.current?.focus()
  }, [location])

  return (
    // In landscape the iPhone cutout moves to a side. Keep the entire shell's content,
    // including the scroll area and tab targets, inside those horizontal safe areas.
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col bg-base pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* pt uses the iOS safe-area inset (see viewport-fit=cover in index.html): with
          status-bar-style black-translucent the header would otherwise render under the clock
          and battery. max() keeps the normal py-3 spacing on devices with no inset. */}
      <header className="[view-transition-name:app-header] flex items-center justify-between border-b border-ink/[0.07] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Button
          variant="ghost"
          size="md"
          radius="md"
          className="min-w-0 gap-2"
          aria-label="HypertrophyOS home"
          onClick={() => navigate('/', { viewTransition: true })}
        >
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-white">
            <IconDumbbell className="h-4 w-4" />
          </span>
          {/* Below 360px (320pt iPhones, Display Zoom) the wordmark would push Settings off-screen. */}
          <span className="text-lg font-semibold tracking-tight text-ink max-[359px]:hidden">HypertrophyOS</span>
        </Button>
        <div className="flex shrink-0 items-center gap-1">
          <NavLink
            to="/library"
            viewTransition
            className={({ isActive }) =>
              `rounded-full px-3 py-1.5 text-eyebrow font-semibold uppercase tracking-label ${
                isActive ? 'bg-surface-2 text-accent' : 'text-muted hover:text-ink'
              }`
            }
          >
            Library
          </NavLink>
          <NavLink
            to="/settings"
            viewTransition
            aria-label="Settings"
            className={({ isActive }) =>
              `grid h-9 w-9 place-items-center rounded-full ${
                isActive ? 'bg-surface-2 text-accent' : 'text-muted hover:text-ink'
              }`
            }
          >
            <IconSettings className="h-5 w-5" />
          </NavLink>
        </div>
      </header>

      <AppStatus />

      <main ref={mainRef} tabIndex={-1} className="flex-1 overflow-y-auto pb-2">
        <Outlet />
      </main>

      {/* The bottom tab bar is the one control iOS's home indicator overlaps. Pad by the
          safe-area inset so the tap targets clear it; resolves to 0 on devices without one. */}
      <nav
        aria-label="Main navigation"
        className="[view-transition-name:app-tabs] grid grid-cols-4 border-t border-ink/[0.07] bg-base-deep pb-[env(safe-area-inset-bottom)]"
      >
        {tabs.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            viewTransition
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-eyebrow font-semibold uppercase tracking-label ${
                isActive ? 'text-accent' : 'text-muted-deep'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>

      <ErrorToast />
    </div>
  )
}
