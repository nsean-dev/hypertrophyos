// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import Layout from './Layout'

vi.mock('./ErrorToast', () => ({
  default: () => null,
}))

type TabLabel = 'Workout' | 'Body' | 'Targets' | 'Log'

const tabLabels: TabLabel[] = ['Workout', 'Body', 'Targets', 'Log']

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

function expectOnlyTabActive(activeLabel: TabLabel) {
  for (const label of tabLabels) {
    const link = screen.getByRole('link', { name: label })
    expect(link).toBeVisible()
    if (label === activeLabel) {
      expect(link).toHaveAttribute('aria-current', 'page')
    } else {
      expect(link).not.toHaveAttribute('aria-current')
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

    await user.click(screen.getByRole('link', { name: 'Workout' }))

    expect(screen.getByRole('heading', { name: 'Workout screen' })).toBeVisible()
    expectOnlyTabActive('Workout')
  })
})
