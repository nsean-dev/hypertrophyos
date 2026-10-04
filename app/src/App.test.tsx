// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { Suspense } from 'react'
import App from './App'

const mocks = vi.hoisted(() => {
  const route = (label: string) => () => label

  return {
    useLiveQuery: vi.fn(),
    migrateLegacyDatabase: vi.fn(),
    hydrateCustomExercises: vi.fn(),
    db: {
      customExercises: {
        toArray: vi.fn(),
      },
      settings: {
        get: vi.fn(),
      },
    },
    createBrowserRouter: vi.fn(() => ({ kind: 'mock-router' })),
    RouterProvider: vi.fn(() => 'Mock router provider'),
    Navigate: vi.fn(() => 'Mock redirect'),
    layout: route('Mock layout'),
    onboarding: route('Mock onboarding'),
    route,
  }
})

vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: mocks.useLiveQuery,
}))

vi.mock('react-router', () => ({
  createBrowserRouter: mocks.createBrowserRouter,
  Navigate: mocks.Navigate,
  RouterProvider: mocks.RouterProvider,
}))

vi.mock('./db/db', () => ({
  db: mocks.db,
  DEFAULT_SETTINGS: {
    id: 'singleton',
    units: 'kg',
    defaultRestSeconds: 90,
    bodyweightKg: 80,
    onboardingCompletedAt: null,
  },
  migrateLegacyDatabase: mocks.migrateLegacyDatabase,
}))

vi.mock('./db/content', () => ({
  hydrateCustomExercises: mocks.hydrateCustomExercises,
}))

vi.mock('./ui/Layout', () => ({
  default: mocks.layout,
}))

vi.mock('./features/onboarding/Onboarding', () => ({
  default: mocks.onboarding,
}))

vi.mock('./features/workout/WorkoutHome', () => ({ default: mocks.route('Mock workout home') }))
vi.mock('./features/workout/ActiveWorkout', () => ({ default: mocks.route('Mock active workout') }))
vi.mock('./features/library/Library', () => ({ default: mocks.route('Mock library') }))
vi.mock('./features/library/ExerciseDetail', () => ({ default: mocks.route('Mock exercise detail') }))
vi.mock('./features/history/ExerciseHistory', () => ({ default: mocks.route('Mock exercise history') }))
vi.mock('./features/history/Log', () => ({ default: mocks.route('Mock log') }))
vi.mock('./features/history/WorkoutDetail', () => ({ default: mocks.route('Mock workout detail') }))
vi.mock('./features/settings/Settings', () => ({ default: mocks.route('Mock settings') }))
vi.mock('./features/body/Body', () => ({ default: mocks.route('Mock body') }))
vi.mock('./features/body/MuscleStrengthDetail', () => ({ default: mocks.route('Mock muscle detail') }))
vi.mock('./features/targets/Targets', () => ({ default: mocks.route('Mock targets') }))
vi.mock('./features/plan/PlanScreen', () => ({ default: mocks.route('Mock plan') }))

const incompleteSettings = {
  id: 'singleton',
  units: 'kg',
  defaultRestSeconds: 90,
  bodyweightKg: 80,
  onboardingCompletedAt: null,
}

const completedSettings = {
  ...incompleteSettings,
  onboardingCompletedAt: 1_700_000_000_000,
}

function getBootstrapLoader(): () => Promise<unknown> {
  const loader = mocks.useLiveQuery.mock.calls[0]?.[0] as (() => Promise<unknown>) | undefined
  expect(loader).toEqual(expect.any(Function))
  return loader as () => Promise<unknown>
}

type AppRoute = {
  index?: boolean
  path?: string
  element?: ReactElement
  children?: AppRoute[]
}

function getAppRoutes(): AppRoute[] {
  const calls = mocks.createBrowserRouter.mock.calls as unknown as Array<[AppRoute[]]>
  const routes = calls[0]?.[0]
  expect(routes).toEqual(expect.any(Array))
  return routes as AppRoute[]
}

function getChildRoute(predicate: (route: AppRoute) => boolean): AppRoute {
  const route = getAppRoutes()[0]?.children?.find(predicate)
  expect(route).toBeDefined()
  return route as AppRoute
}

async function renderRouteScreen(predicate: (route: AppRoute) => boolean, label: string) {
  const route = getChildRoute(predicate)
  if (!route.element) throw new Error('Expected route to define a screen element')

  render(
    <Suspense fallback={<div>Loading route</div>}>
      {route.element}
    </Suspense>,
  )

  expect(await screen.findByText(label)).toBeVisible()
}

describe('app bootstrap states', () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    mocks.useLiveQuery.mockReset()
    mocks.migrateLegacyDatabase.mockReset().mockResolvedValue(undefined)
    mocks.hydrateCustomExercises.mockReset()
    mocks.db.customExercises.toArray.mockReset().mockResolvedValue([])
    mocks.db.settings.get.mockReset().mockResolvedValue(null)
    mocks.RouterProvider.mockClear()
  })

  it('shows the shell loading fallback while settings are unresolved', () => {
    mocks.useLiveQuery.mockReturnValue(undefined)

    render(<App />)

    expect(screen.getByRole('status', { name: 'Loading app' })).toBeVisible()
    expect(screen.queryByText('Mock onboarding')).not.toBeInTheDocument()
    expect(screen.queryByText('Mock router provider')).not.toBeInTheDocument()
  })

  it('shows onboarding when settings have not completed onboarding', async () => {
    mocks.useLiveQuery.mockReturnValue(incompleteSettings)

    render(<App />)

    expect(await screen.findByText('Mock onboarding')).toBeVisible()
    expect(screen.queryByText('Mock router provider')).not.toBeInTheDocument()
  })

  it('does not read or hydrate custom exercises before onboarding is complete', async () => {
    mocks.useLiveQuery.mockReturnValue(undefined)

    render(<App />)

    await expect(getBootstrapLoader()()).resolves.toBeNull()
    expect(mocks.db.customExercises.toArray).not.toHaveBeenCalled()
    expect(mocks.hydrateCustomExercises).not.toHaveBeenCalled()
  })

  it('enters the router branch after completed settings and hydrates custom exercises in the loader', async () => {
    const customExercises = [{ id: 'custom-press' }]
    mocks.useLiveQuery.mockReturnValue(completedSettings)
    mocks.db.customExercises.toArray.mockResolvedValue(customExercises)
    mocks.db.settings.get.mockResolvedValue(completedSettings)

    render(<App />)

    expect(screen.getByText('Mock router provider')).toBeVisible()
    expect(screen.queryByText('Mock onboarding')).not.toBeInTheDocument()

    await expect(getBootstrapLoader()()).resolves.toEqual(completedSettings)
    expect(mocks.migrateLegacyDatabase).toHaveBeenCalledOnce()
    expect(mocks.db.customExercises.toArray).toHaveBeenCalledOnce()
    expect(mocks.hydrateCustomExercises).toHaveBeenCalledWith(customExercises)
    expect(mocks.db.settings.get).toHaveBeenCalledWith('singleton')
  })
})

describe('app routing contracts', () => {
  afterEach(() => {
    cleanup()
  })

  it('keeps every app route inside the Layout shell', () => {
    const rootRoute = getAppRoutes()[0]

    expect(rootRoute.element?.type).toBe(mocks.layout)
  })

  it('routes the default landing path to Workout Home', async () => {
    await renderRouteScreen(route => route.index === true, 'Mock workout home')
  })

  it('routes the Body tab to the Body screen', async () => {
    await renderRouteScreen(route => route.path === 'body', 'Mock body')
  })

  it('routes the Targets tab to the Targets screen', async () => {
    await renderRouteScreen(route => route.path === 'targets', 'Mock targets')
  })

  it('routes the Log tab to the Log screen', async () => {
    await renderRouteScreen(route => route.path === 'log', 'Mock log')
  })

  it('redirects an unknown path to the actionable Workout Home route', () => {
    const unknownRoute = getChildRoute(route => route.path === '*')

    expect(unknownRoute.element).toEqual(
      expect.objectContaining({
        type: mocks.Navigate,
        props: expect.objectContaining({ to: '/', replace: true }),
      }),
    )
  })
})
