// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import Layout from './Layout'

vi.mock('./ErrorToast', () => ({
  default: () => null,
}))

type TabLabel = 'Workout' | 'Body' | 'Targets' | 'Log'

const tabLabels: TabLabel[] = ['Workout', 'Body', 'Targets', 'Log']
const headerRoutes = [
  { label: 'Library', path: '/library' },
  { label: 'Settings', path: '/settings' },
] as const

type HeaderRouteLabel = (typeof headerRoutes)[number]['label']

function renderLayout(initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<h1>Workout screen</h1>} />
          <Route path="workout/:workoutId" element={<h1>Active workout screen</h1>} />
          <Route path="body" element={<h1>Body screen</h1>} />
          <Route path="targets" element={<h1>Targets screen</h1>} />
          <Route path="log" element={<h1>Log screen</h1>} />
          <Route path="log/:workoutId" element={<h1>Log detail screen</h1>} />
          <Route path="library" element={<h1>Library screen</h1>} />
          <Route path="settings" element={<h1>Settings screen</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

function expectOnlyTabActive(activeLabel: TabLabel | null) {
  for (const label of tabLabels) {
    const link = screen.getByRole('link', { name: label })
    expect(link).toBeVisible()
    if (label === activeLabel) {
      expect(link).toHaveAttribute('aria-current', 'page')
      expect(link).toHaveClass('text-accent')
    } else {
      expect(link).not.toHaveAttribute('aria-current')
      expect(link).toHaveClass('text-muted-deep')
    }
  }
}

function expectOnlyHeaderRouteActive(activeLabel: HeaderRouteLabel) {
  for (const { label, path } of headerRoutes) {
    const link = screen.getByRole('link', { name: label })
    expect(link).toBeVisible()
    expect(link).toHaveAccessibleName(label)
    expect(link).toHaveAttribute('href', path)
    if (label === activeLabel) {
      expect(link).toHaveAttribute('aria-current', 'page')
      expect(link).toHaveClass('bg-surface-2', 'text-accent')
    } else {
      expect(link).not.toHaveAttribute('aria-current')
      expect(link).toHaveClass('text-muted', 'hover:text-ink')
    }
  }
}

describe('Layout', () => {
  it('marks the Workout tab active on the Workout screen', () => {
    renderLayout('/')

    expect(screen.getByRole('heading', { name: 'Workout screen' })).toBeVisible()
    expectOnlyTabActive('Workout')
  })

  it('marks the Body tab active on the Body screen', () => {
    renderLayout('/body')

    expect(screen.getByRole('heading', { name: 'Body screen' })).toBeVisible()
    expectOnlyTabActive('Body')
  })

  it('marks the Targets tab active on the Targets screen', () => {
    renderLayout('/targets')

    expect(screen.getByRole('heading', { name: 'Targets screen' })).toBeVisible()
    expectOnlyTabActive('Targets')
  })

  it('marks the Log tab active on the Log screen', () => {
    renderLayout('/log')

    expect(screen.getByRole('heading', { name: 'Log screen' })).toBeVisible()
    expectOnlyTabActive('Log')
  })

  it('labels the Library route and marks its header link active', () => {
    renderLayout('/library')

    expect(screen.getByRole('heading', { name: 'Library screen' })).toBeVisible()
    expectOnlyTabActive(null)
    expectOnlyHeaderRouteActive('Library')
  })

  it('labels the Settings route and marks its header link active', () => {
    renderLayout('/settings')

    expect(screen.getByRole('heading', { name: 'Settings screen' })).toBeVisible()
    expectOnlyTabActive(null)
    expectOnlyHeaderRouteActive('Settings')
  })

  it.each([
    ['/workout/session-1', 'Active workout screen'],
    ['/log/session-1', 'Log detail screen'],
    ['/library', 'Library screen'],
    ['/settings', 'Settings screen'],
  ])('keeps the Workout affordance visible on the %s screen', (initialEntry, heading) => {
    renderLayout(initialEntry)

    expect(screen.getByRole('heading', { name: heading })).toBeVisible()
    const workoutLink = screen.getByRole('link', { name: 'Workout' })
    expect(workoutLink).toBeVisible()
    expect(workoutLink).toHaveAttribute('href', '/')
  })

  it('returns from an active workout through the visible Workout affordance', async () => {
    const user = userEvent.setup()
    renderLayout('/workout/session-1')

    const workoutLink = screen.getByRole('link', { name: 'Workout' })
    expect(workoutLink).toHaveAccessibleName('Workout')
    expect(workoutLink).toHaveAttribute('href', '/')
    expect(workoutLink).not.toHaveAttribute('aria-current')
    expect(workoutLink).toHaveClass('text-muted-deep')

    workoutLink.focus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('heading', { name: 'Workout screen' })).toBeVisible()
    expectOnlyTabActive('Workout')
  })

  it('moves keyboard focus to the new route content after navigation', async () => {
    const user = userEvent.setup()
    renderLayout('/workout/session-1')

    const workoutLink = screen.getByRole('link', { name: 'Workout' })
    workoutLink.focus()
    await user.keyboard('{Enter}')

    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('tabindex', '-1')
    expect(document.activeElement).toBe(main)
  })
})

describe('iOS safe-area insets', () => {
  // These are invisible on desktop and in jsdom: env(safe-area-inset-*) resolves to 0 everywhere
  // except a real notched iOS device, so a regression here looks perfectly fine in Chrome and
  // only shows up on an iPhone. The app sets apple-mobile-web-app-status-bar-style
  // "black-translucent", which draws the web view UNDER the status bar and home indicator, so
  // without these the header sits beneath the clock and the tab bar sits beneath the home
  // indicator, where its tap targets are hard to hit.
  it('pads the bottom tab bar by the home-indicator inset', () => {
    const { container } = renderLayout('/')
    const nav = container.querySelector('nav')
    expect(nav?.className).toContain('pb-[env(safe-area-inset-bottom)]')
  })

  it('pads the header by the status-bar inset, keeping normal spacing when there is none', () => {
    const { container } = renderLayout('/')
    const header = container.querySelector('header')
    // max() so devices without an inset keep the original py-3 (0.75rem) spacing.
    expect(header?.className).toContain('pt-[max(0.75rem,env(safe-area-inset-top))]')
  })

  it('hides the wordmark below 360px so the header fits 320pt iPhones, keeping a named home button', () => {
    renderLayout('/')
    const home = screen.getByRole('button', { name: 'HypertrophyOS home' })
    expect(within(home).getByText('HypertrophyOS').className).toContain('max-[359px]:hidden')
    expect(home.className).toContain('min-w-0')
  })
})
