import { Suspense, lazy } from 'react'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, DEFAULT_SETTINGS, migrateLegacyDatabase } from './db/db'
import { hydrateCustomExercises } from './db/content'
import Layout from './ui/Layout'
import LoadingState from './ui/LoadingState'

const WorkoutHome = lazy(() => import('./features/workout/WorkoutHome'))
const ActiveWorkout = lazy(() => import('./features/workout/ActiveWorkout'))
const Library = lazy(() => import('./features/library/Library'))
const ExerciseDetail = lazy(() => import('./features/library/ExerciseDetail'))
const ExerciseHistory = lazy(() => import('./features/history/ExerciseHistory'))
const Log = lazy(() => import('./features/history/Log'))
const WorkoutDetail = lazy(() => import('./features/history/WorkoutDetail'))
const Settings = lazy(() => import('./features/settings/Settings'))
const Body = lazy(() => import('./features/body/Body'))
const MuscleStrengthDetail = lazy(() => import('./features/body/MuscleStrengthDetail'))
const Targets = lazy(() => import('./features/targets/Targets'))
const PlanScreen = lazy(() => import('./features/plan/PlanScreen'))
const Onboarding = lazy(() => import('./features/onboarding/Onboarding'))

function PageFallback() {
  return <LoadingState label="Loading app" />
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <WorkoutHome /> },
      { path: 'workout/:workoutId', element: <ActiveWorkout /> },
      { path: 'body', element: <Body /> },
      { path: 'body/muscle/:muscleId', element: <MuscleStrengthDetail /> },
      { path: 'targets', element: <Targets /> },
      { path: 'log', element: <Log /> },
      { path: 'log/:workoutId', element: <WorkoutDetail /> },
      { path: 'plan', element: <PlanScreen /> },
      { path: 'library', element: <Library /> },
      { path: 'library/:exerciseId', element: <ExerciseDetail /> },
      { path: 'exercise/:exerciseId/history', element: <ExerciseHistory /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

function AppContent() {
  const settings = useLiveQuery(async () => {
    await migrateLegacyDatabase()
    hydrateCustomExercises(await db.customExercises.toArray())
    return (await db.settings.get('singleton')) ?? null
  }, [])
  if (settings === undefined) return <PageFallback />
  const effectiveSettings = settings
    ? { ...DEFAULT_SETTINGS, ...settings, id: 'singleton' as const }
    : DEFAULT_SETTINGS
  if (effectiveSettings.onboardingCompletedAt == null) return <Onboarding />
  return <RouterProvider router={router} />
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <AppContent />
    </Suspense>
  )
}
