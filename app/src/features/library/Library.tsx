import { useMemo, useState, useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router'
import { EXERCISES, EQUIPMENT, imageUrl } from '../../db/content'
import { listCustomExercises } from '../../db/operations'
import { MUSCLE_GROUPS, REGION_LABELS } from '../../lib/muscleMap'
import { cacheImageUrls, LIBRARY_OFFLINE_EXERCISE_LIMIT } from '../../lib/offlineImages'
import ExerciseImage from '../../ui/ExerciseImage'
import MuscleTags from '../../ui/MuscleTags'
import { reportError } from '../../ui/errors'
import EmptyState from '../../ui/EmptyState'
import type { Exercise, Region } from '../../types'
import CustomExerciseForm from './CustomExerciseForm'

/**
 * Browse / search the bundled and local exercise library. When opened with ?pick=<workoutId>
 * it acts as an exercise picker that adds the tapped exercise to that workout.
 */
export default function Library({
  onPick,
  pickMode = false,
}: {
  onPick?: (exercise: Exercise) => void
  pickMode?: boolean
}) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pickWorkoutId = params.get('pick')
  const picking = pickMode || !!pickWorkoutId

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [muscleId, setMuscleId] = useState<number | null>(null)
  const [equipment, setEquipment] = useState<string | null>(null)
  const [level, setLevel] = useState<Exercise['level'] | null>(null)
  const [mechanic, setMechanic] = useState<Exercise['mechanic']>(null)
  const [force, setForce] = useState<Exercise['force']>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [region, setRegion] = useState<Region | null>(null)
  const [creatingCustom, setCreatingCustom] = useState(false)
  const [offlineImageStatus, setOfflineImageStatus] = useState<
    'idle' | 'saving' | 'saved' | 'partial' | 'unsupported' | 'error'
  >('idle')
  const customExercises = useLiveQuery(() => listCustomExercises(), [])
  const libraryExercises = useMemo(() => {
    // The live query is the reactive invalidation signal; content.ts keeps the same
    // synchronous array available to pure engines and existing library consumers.
    void customExercises
    return [...EXERCISES]
  }, [customExercises])

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query)
    }, 300)
    return () => clearTimeout(timer)
  }, [query])

  const CAP = 400
  const { results, matchCount } = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase()
    const matched = libraryExercises.filter((e) => {
      if (q && ![e.name, ...(e.aliases ?? [])].some((name) => name.toLowerCase().includes(q))) return false
      if (equipment && e.equipment !== equipment) return false
      if (muscleId != null && !e.muscles.some((m) => m.muscleGroupId === muscleId)) return false
      if (level && e.level !== level) return false
      if (mechanic && e.mechanic !== mechanic) return false
      if (force && e.force !== force) return false
      if (category && e.category !== category) return false
      if (region) {
        const muscleGroup = MUSCLE_GROUPS.find(m => m.id === e.muscles[0]?.muscleGroupId)
        if (!muscleGroup || muscleGroup.region !== region) return false
      }
      return true
    })
    return { results: matched.slice(0, CAP), matchCount: matched.length }
  }, [debouncedQuery, muscleId, equipment, level, mechanic, force, category, region, libraryExercises])

  const offlineExercises = useMemo(
    () => results
      .slice(0, LIBRARY_OFFLINE_EXERCISE_LIMIT)
      .filter((exercise) => !exercise.isCustom && exercise.images.length > 0),
    [results],
  )
  const offlineImageUrls = useMemo(
    () => [...new Set(offlineExercises.flatMap((exercise) => exercise.images.map(imageUrl)))],
    [offlineExercises],
  )

  useEffect(() => {
    setOfflineImageStatus('idle')
  }, [results])

  function handleClick(e: Exercise) {
    if (onPick) onPick(e)
    else if (picking && pickWorkoutId) navigate(`/library/${e.id}?pick=${pickWorkoutId}`)
    else navigate(`/library/${e.id}`)
  }

  async function saveFilteredImagesOffline() {
    if (offlineImageUrls.length === 0 || offlineImageStatus === 'saving') return

    setOfflineImageStatus('saving')
    try {
      const result = await cacheImageUrls(offlineImageUrls)
      if (result.unsupported) {
        setOfflineImageStatus('unsupported')
      } else if (result.requested > 0 && result.saved === result.requested) {
        setOfflineImageStatus('saved')
      } else if (result.saved > 0) {
        setOfflineImageStatus('partial')
      } else {
        setOfflineImageStatus('error')
      }
    } catch (err) {
      reportError(err, 'Could not save filtered exercise photos offline', {
        label: 'Retry',
        onClick: () => void saveFilteredImagesOffline(),
      })
      setOfflineImageStatus('error')
    }
  }

  // Get unique categories, forces, mechanics, and levels from exercises
  const uniqueCategories = useMemo(() => 
    [...new Set(libraryExercises.map(e => e.category).filter(Boolean))].sort(),
    [libraryExercises]
  )
  
  const uniqueForces = useMemo(() => 
    [...new Set(libraryExercises.map(e => e.force).filter((f): f is NonNullable<Exercise['force']> => f !== null))].sort(),
    [libraryExercises]
  )
  
  const uniqueMechanics = useMemo(() => 
    [...new Set(libraryExercises.map(e => e.mechanic).filter((m): m is 'compound' | 'isolation' => m !== null))].sort(),
    [libraryExercises]
  )
  
  const uniqueLevels = useMemo(() => 
    [...new Set(libraryExercises.map(e => e.level))].sort(),
    [libraryExercises]
  )

  // Check if any filters are active
  const hasActiveFilters = muscleId !== null || equipment !== null || level !== null || 
                          mechanic !== null || force !== null || category !== null || region !== null

  // Clear all filters
  function clearAllFilters() {
    setMuscleId(null)
    setEquipment(null)
    setLevel(null)
    setMechanic(null)
    setForce(null)
    setCategory(null)
    setRegion(null)
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="ol-screen-title text-ink">
            {picking ? 'Add exercise' : 'Exercise library'}
          </h1>
          <span className="text-xs text-muted-deep">
            Showing {Math.min(CAP, matchCount)} of {matchCount} exercises
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCreatingCustom((open) => !open)}
          className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold uppercase tracking-label text-accent-ink"
        >
          {creatingCustom ? 'Close' : '+ Custom exercise'}
        </button>
      </div>

      {creatingCustom && (
        <CustomExerciseForm
          onSaved={(id) => navigate(`/library/${id}${pickWorkoutId ? `?pick=${pickWorkoutId}` : ''}`)}
          onCancel={() => setCreatingCustom(false)}
        />
      )}

      {!picking && offlineExercises.length > 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-ink/10 bg-surface-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">Offline photo preparation</p>
            {/* Each number means something different — the cap, how many filtered exercises have
                photos, and how many image files that covers. Label them so "50 ... 50 ... 100"
                cannot be misread as one repeated figure. */}
            <p className="text-xs text-muted">
              Save photos so this filter works offline. Covers up to{' '}
              {LIBRARY_OFFLINE_EXERCISE_LIMIT} exercises — {offlineExercises.length}{' '}
              {offlineExercises.length === 1 ? 'exercise matches' : 'exercises match'} right now,{' '}
              {offlineImageUrls.length} {offlineImageUrls.length === 1 ? 'photo' : 'photos'} in total.
            </p>
            {offlineImageStatus === 'partial' && (
              <p className="mt-1 text-xs text-amber-500">Some filtered photos were saved; the rest were not. Workouts and backups are safe. Retry when online.</p>
            )}
            {offlineImageStatus === 'unsupported' && (
              <p className="mt-1 text-xs text-muted-deep">Offline photo storage is not available in this browser.</p>
            )}
            {offlineImageStatus === 'error' && (
              <p className="mt-1 text-xs text-rose-400">No filtered photos were saved. Workouts and backups are safe. Check browser storage or your connection and try again.</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void saveFilteredImagesOffline()}
            disabled={offlineImageStatus === 'saving'}
            className="rounded-md border border-ink/10 px-3 py-1.5 text-xs font-semibold text-ink disabled:opacity-50"
          >
            {offlineImageStatus === 'saving'
              ? 'Saving filtered photos...'
              : offlineImageStatus === 'saved'
                ? 'Saved filtered photos offline'
                : 'Save filtered photos offline'}
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search exercises..."
          className="w-full rounded-lg border border-ink/10 bg-base-deep px-4 py-3 text-sm text-ink outline-none placeholder:text-muted-deep focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-deep hover:text-ink"
            aria-label="Clear search"
          >
            ✕
          </button>
        )}
      </div>

      {/* Filter Chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={clearAllFilters}
            className="rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent hover:bg-accent/20"
          >
            Clear all filters
          </button>
          
          {muscleId && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Muscle: {MUSCLE_GROUPS.find(m => m.id === muscleId)?.name}
              <button onClick={() => setMuscleId(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
          
          {equipment && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Equipment: {equipment}
              <button onClick={() => setEquipment(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
          
          {level && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Level: {level}
              <button onClick={() => setLevel(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
          
          {mechanic && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Mechanic: {mechanic}
              <button onClick={() => setMechanic(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
          
          {force && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Force: {force}
              <button onClick={() => setForce(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
          
          {category && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Category: {category}
              <button onClick={() => setCategory(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
          
          {region && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Region: {REGION_LABELS[region]}
              <button onClick={() => setRegion(null)} className="ml-2 text-muted-deep hover:text-ink">✕</button>
            </div>
          )}
        </div>
      )}

      {/* Filter Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        <div>
          <label className="ol-row-label mb-1 block text-muted-deep">Muscle group</label>
          <select
            value={muscleId ?? ''}
            onChange={(e) => setMuscleId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="">All muscles</option>
            {MUSCLE_GROUPS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="ol-row-label mb-1 block text-muted-deep">Equipment</label>
          <select
            value={equipment ?? ''}
            onChange={(e) => setEquipment(e.target.value || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="">All equipment</option>
            {EQUIPMENT.map((eq) => (
              <option key={eq} value={eq}>
                {eq}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="ol-row-label mb-1 block text-muted-deep">Level</label>
          <select
            value={level ?? ''}
            onChange={(e) => setLevel(e.target.value as Exercise['level'] || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="">All levels</option>
            {uniqueLevels.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="ol-row-label mb-1 block text-muted-deep">Mechanic</label>
          <select
            value={mechanic ?? ''}
            onChange={(e) => setMechanic(e.target.value as Exercise['mechanic'] || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="">All mechanics</option>
            {uniqueMechanics.map((mech) => (
              <option key={mech} value={mech}>
                {mech.charAt(0).toUpperCase() + mech.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="ol-row-label mb-1 block text-muted-deep">Force</label>
          <select
            value={force ?? ''}
            onChange={(e) => setForce(e.target.value as Exercise['force'] || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="">All forces</option>
            {uniqueForces.map((frc) => (
              <option key={frc} value={frc}>
                {frc.charAt(0).toUpperCase() + frc.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="ol-row-label mb-1 block text-muted-deep">Category</label>
          <select
            value={category ?? ''}
            onChange={(e) => setCategory(e.target.value || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          >
            <option value="">All categories</option>
            {uniqueCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Region Filter */}
      <div>
        <label className="ol-row-label mb-2 block text-muted-deep">Movement pattern</label>
        <div className="flex flex-wrap gap-2">
          {(['push', 'pull', 'legs', 'core'] as Region[]).map((reg) => (
            <button
              key={reg}
              onClick={() => setRegion(region === reg ? null : reg)}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                region === reg
                  ? 'bg-accent text-white'
                  : 'bg-ink/5 text-ink hover:bg-ink/10'
              }`}
            >
              {REGION_LABELS[reg]}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <ul className="flex flex-col gap-3">
        {results.map((e) => (
          <li key={e.id}>
            <button
              onClick={() => handleClick(e)}
              className="ol-card flex w-full items-center gap-4 p-3 text-left transition hover:border-ink/10 hover:shadow-md"
            >
              <ExerciseImage
                path={e.images[0]}
                alt=""
                className="aspect-square h-16 w-16 shrink-0 rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-semibold text-ink">{e.name}</p>
                  <span className="ml-2 shrink-0 rounded-full bg-ink/5 px-2 py-1 text-xs font-medium capitalize text-ink">
                    {e.level}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {e.isCustom && (
                    <span className="rounded-full bg-accent/10 px-2 py-1 text-xs font-medium text-accent">
                      Custom
                    </span>
                  )}
                  {e.equipment && (
                    <span className="rounded-full bg-ink/5 px-2 py-1 text-xs text-muted-deep">
                      {e.equipment}
                    </span>
                  )}
                  {e.mechanic && (
                    <span className="rounded-full bg-ink/5 px-2 py-1 text-xs text-muted-deep">
                      {e.mechanic}
                    </span>
                  )}
                  {e.force && (
                    <span className="rounded-full bg-ink/5 px-2 py-1 text-xs text-muted-deep">
                      {e.force}
                    </span>
                  )}
                </div>
                <div className="mt-2">
                  <MuscleTags muscles={e.muscles.slice(0, 3)} />
                </div>
              </div>
              {picking && <span className="px-2 text-2xl font-bold text-accent">+</span>}
            </button>
          </li>
        ))}
        {results.length === 0 && (
          <li className="py-12 text-center">
            <EmptyState
              title={debouncedQuery || hasActiveFilters ? 'No exercises match these filters' : 'No exercises available'}
              description={
                debouncedQuery || hasActiveFilters
                  ? 'Try a different search or clear the filters to browse the library.'
                  : 'The exercise library has no available records to browse.'
              }
              action={(debouncedQuery || hasActiveFilters) ? (
                <button
                  onClick={() => {
                    setQuery('')
                    clearAllFilters()
                  }}
                  className="rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-ink"
                >
                  Clear search and filters
                </button>
              ) : undefined}
            />
          </li>
        )}
      </ul>
    </div>
  )
}
