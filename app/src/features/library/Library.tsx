import { useMemo, useState, useEffect } from 'react'
import { plural } from '../../lib/plural'
import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate, useSearchParams } from 'react-router'
import { EQUIPMENT, EXERCISES, imageUrl, normalizeSearchText } from '../../db/content'
import { listCustomExercises } from '../../db/operations'
import { MUSCLE_GROUPS, REGION_LABELS } from '../../lib/muscleMap'
import { sortLibraryExercises, type LibrarySort } from '../../lib/exerciseFrequency'
import { cacheImageUrls, LIBRARY_OFFLINE_EXERCISE_LIMIT } from '../../lib/offlineImages'
import { EXERCISE_PHOTOS_AVAILABLE } from '../../lib/exercisePhotos'
import { Button } from '../../ui'
import ExerciseImage from '../../ui/ExerciseImage'
import MuscleTags from '../../ui/MuscleTags'
import { reportError } from '../../ui/errors'
import EmptyState from '../../ui/EmptyState'
import LoadingState from '../../ui/LoadingState'
import type { Exercise, Region } from '../../types'
import CustomExerciseForm from './CustomExerciseForm'
import { useCompletedExerciseCounts } from './useCompletedExerciseCounts'

const LIBRARY_BATCH_SIZE = 50
const WIDE_LIBRARY_BREAKPOINT = 640

function wideLibraryViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth >= WIDE_LIBRARY_BREAKPOINT
}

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
  const [sort, setSort] = useState<LibrarySort>('most_completed')
  const [filtersOpen, setFiltersOpen] = useState(wideLibraryViewport)
  const [offlineOpen, setOfflineOpen] = useState(wideLibraryViewport)
  const [visiblePage, setVisiblePage] = useState({ key: '', count: LIBRARY_BATCH_SIZE })
  const [creatingCustom, setCreatingCustom] = useState(false)
  const [offlineImageStatus, setOfflineImageStatus] = useState<
    'idle' | 'saving' | 'saved' | 'partial' | 'unsupported' | 'error'
  >('idle')
  const customExercises = useLiveQuery(() => listCustomExercises(), [])
  const completionCounts = useCompletedExerciseCounts()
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

  // Keep controls immediately usable after rotating an iPhone or resizing a desktop window.
  // A resize within the same breakpoint does not discard the user's disclosure choice.
  useEffect(() => {
    let wasWide = wideLibraryViewport()
    const onResize = () => {
      const isWide = wideLibraryViewport()
      if (isWide === wasWide) return
      wasWide = isWide
      setFiltersOpen(isWide)
      setOfflineOpen(isWide)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const resultKey = JSON.stringify([debouncedQuery, muscleId, equipment, level, mechanic, force, category, region, sort])
  const visibleCount = visiblePage.key === resultKey ? visiblePage.count : LIBRARY_BATCH_SIZE
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- forgets the expanded batch so returning to an earlier search starts at one batch again
    setVisiblePage({ key: resultKey, count: LIBRARY_BATCH_SIZE })
  }, [resultKey])
  const { sortedMatches, matchCount } = useMemo(() => {
    const hasTextQuery = debouncedQuery.trim().length > 0
    const q = normalizeSearchText(debouncedQuery)
    const matched = libraryExercises.filter((e) => {
      if (
        hasTextQuery
        && (!q || ![e.name, ...(e.aliases ?? [])]
          .some((name) => normalizeSearchText(name).includes(q)))
      ) return false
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
    return {
      sortedMatches: completionCounts === undefined
        ? []
        : sortLibraryExercises(matched, completionCounts, sort),
      matchCount: matched.length,
    }
  }, [debouncedQuery, muscleId, equipment, level, mechanic, force, category, region, libraryExercises, completionCounts, sort])
  const results = sortedMatches.slice(0, visibleCount)

  const offlineExercises = useMemo(
    () => sortedMatches
      .slice(0, LIBRARY_OFFLINE_EXERCISE_LIMIT)
      .filter((exercise) => !exercise.isCustom && exercise.images.length > 0),
    [sortedMatches],
  )
  const offlineImageUrls = useMemo(
    () => [...new Set(offlineExercises.flatMap((exercise) => exercise.images.map(imageUrl)))],
    [offlineExercises],
  )

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- a new result set invalidates the previous offline-photo status
    setOfflineImageStatus('idle')
  }, [sortedMatches])

  function handleClick(e: Exercise) {
    if (onPick) onPick(e)
    else if (picking && pickWorkoutId) navigate(`/library/${e.id}?pick=${pickWorkoutId}`)
    else navigate(`/library/${e.id}`)
  }

  async function saveFilteredImagesOffline() {
    if (!EXERCISE_PHOTOS_AVAILABLE || offlineImageUrls.length === 0 || offlineImageStatus === 'saving') return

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
  const activeFilterCount = [muscleId, equipment, level, mechanic, force, category, region]
    .filter((value) => value !== null).length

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
      {/*
        Wraps rather than compressing: at 375px "Exercise library" already takes two lines of 34px
        serif, and the action beside it had nowhere to go. `whitespace-nowrap` keeps the button's
        label intact so the row breaks between the two instead of inside the button.
      */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div>
          <h1 className="ol-screen-title text-ink">
            {picking ? 'Add exercise' : 'Exercise library'}
          </h1>
          <span className="text-xs text-muted-deep">
            {completionCounts === undefined
              ? 'Sorting exercise history...'
              : `Showing ${results.length} of ${plural(matchCount, 'exercise')}`}
          </span>
        </div>
        {/*
          Sentence case like the other 209 buttons in the app. Uppercase + label tracking was used
          on exactly two of them, and here it was also what made the label too wide to fit beside
          the title, so it wrapped mid-phrase.
        */}
        <Button
          size="sm"
          className="whitespace-nowrap"
          type="button"
          onClick={() => setCreatingCustom((open) => !open)}
        >
          {creatingCustom ? 'Close' : '+ Custom exercise'}
        </Button>
      </div>

      {creatingCustom && (
        <CustomExerciseForm
          onSaved={(id) => navigate(`/library/${id}${pickWorkoutId ? `?pick=${pickWorkoutId}` : ''}`)}
          onCancel={() => setCreatingCustom(false)}
        />
      )}

      {EXERCISE_PHOTOS_AVAILABLE && !picking && offlineExercises.length > 0 && (
        <div className="rounded-lg border border-ink/10 bg-surface-2">
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-expanded={offlineOpen}
            aria-controls="library-offline-photos"
            onClick={() => setOfflineOpen((open) => !open)}
            className="min-h-11 w-full justify-between px-3 text-left"
          >
            <span>Offline photos</span>
            <span className="text-xs font-normal text-muted-deep" aria-live="polite">
              {offlineImageStatus === 'saving' ? 'Saving…'
                : offlineImageStatus === 'saved' ? 'Saved'
                  : offlineImageStatus === 'partial' ? 'Partially saved'
                    : offlineImageStatus === 'error' ? 'Retry needed'
                      : offlineImageStatus === 'unsupported' ? 'Unavailable'
                        : plural(offlineExercises.length, 'exercise')}
            </span>
          </Button>
          <div
            id="library-offline-photos"
            hidden={!offlineOpen}
            className={offlineOpen
              ? 'flex flex-col gap-3 px-3 pb-3 sm:flex-row sm:items-center sm:justify-between'
              : 'hidden'}
          >
            <div>
              {/* Each number means something different — the cap, how many filtered exercises have
                  photos, and how many image files that covers. */}
              <p className="text-xs text-muted">
                Save photos so this filter works offline. Covers up to{' '}
                {LIBRARY_OFFLINE_EXERCISE_LIMIT} exercises — {offlineExercises.length}{' '}
                {offlineExercises.length === 1 ? 'exercise matches' : 'exercises match'} right now,{' '}
                {offlineImageUrls.length} {offlineImageUrls.length === 1 ? 'photo' : 'photos'} in total.
              </p>
              {offlineImageStatus === 'partial' && (
                <p className="mt-1 text-xs text-warning">Some filtered photos were saved; the rest were not. Workouts and backups are safe. Retry when online.</p>
              )}
              {offlineImageStatus === 'unsupported' && (
                <p className="mt-1 text-xs text-muted-deep">Offline photo storage is not available in this browser.</p>
              )}
              {offlineImageStatus === 'error' && (
                <p className="mt-1 text-xs text-danger">No filtered photos were saved. Workouts and backups are safe. Check browser storage or your connection and try again.</p>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              radius="md"
              type="button"
              onClick={() => void saveFilteredImagesOffline()}
              disabled={offlineImageStatus === 'saving'}
            >
              {offlineImageStatus === 'saving'
                ? 'Saving filtered photos...'
                : offlineImageStatus === 'saved'
                  ? 'Saved filtered photos offline'
                  : 'Save filtered photos offline'}
            </Button>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search exercises..."
          className="w-full rounded-lg border border-ink/10 bg-base-deep px-4 py-3 text-sm text-ink placeholder:text-muted-deep focus:border-accent focus:ring-2 focus:ring-accent/20"
        />
        {query && (
          <Button
            variant="ghost"
            size="xs"
            radius="full"
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 w-11 -translate-y-1/2"
            aria-label="Clear search"
          >
            ✕
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="min-h-11"
          aria-expanded={filtersOpen}
          aria-controls="library-filters"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          Filters{activeFilterCount > 0 ? ` · ${activeFilterCount} active` : ''}
        </Button>
        <label className="ml-auto flex items-center gap-2 text-xs text-muted" htmlFor="library-sort">
          <span className="hidden sm:inline">Sort by</span>
          <select
            id="library-sort"
            aria-label="Sort by"
            value={sort}
            onChange={(event) => setSort(event.target.value as LibrarySort)}
            className="min-h-11 rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          >
            <option value="most_completed">Most completed</option>
            <option value="alphabetical">Name A–Z</option>
          </select>
        </label>
      </div>

      {/* Filter Chips */}
      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="selected"
            size="xs"
            radius="full"
            onClick={clearAllFilters}
          >
            Clear all filters
          </Button>
          
          {muscleId && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Muscle: {MUSCLE_GROUPS.find(m => m.id === muscleId)?.name}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear muscle filter"
                onClick={() => setMuscleId(null)}
              >
                ✕
              </Button>
            </div>
          )}
          
          {equipment && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Equipment: {equipment}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear equipment filter"
                onClick={() => setEquipment(null)}
              >
                ✕
              </Button>
            </div>
          )}
          
          {level && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Level: {level}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear level filter"
                onClick={() => setLevel(null)}
              >
                ✕
              </Button>
            </div>
          )}
          
          {mechanic && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Mechanic: {mechanic}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear mechanic filter"
                onClick={() => setMechanic(null)}
              >
                ✕
              </Button>
            </div>
          )}
          
          {force && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Force: {force}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear force filter"
                onClick={() => setForce(null)}
              >
                ✕
              </Button>
            </div>
          )}
          
          {category && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Category: {category}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear category filter"
                onClick={() => setCategory(null)}
              >
                ✕
              </Button>
            </div>
          )}
          
          {region && (
            <div className="rounded-full bg-ink/5 px-3 py-1 text-xs text-ink">
              Region: {REGION_LABELS[region]}
              <Button
                variant="ghost"
                size="xs"
                radius="full"
                className="ml-2 w-11"
                aria-label="Clear movement pattern filter"
                onClick={() => setRegion(null)}
              >
                ✕
              </Button>
            </div>
          )}
        </div>
      )}

      <div id="library-filters" hidden={!filtersOpen} className={filtersOpen ? 'flex flex-col gap-3' : 'hidden'}>
      {/* Filter Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        <div>
          <label className="ol-row-label mb-1 block text-muted-deep" htmlFor="library-filter-muscle-group">Muscle group</label>
          <select
            id="library-filter-muscle-group"
            value={muscleId ?? ''}
            onChange={(e) => setMuscleId(e.target.value ? Number(e.target.value) : null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent focus:ring-2 focus:ring-accent/20"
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
          <label className="ol-row-label mb-1 block text-muted-deep" htmlFor="library-filter-equipment">Equipment</label>
          <select
            id="library-filter-equipment"
            value={equipment ?? ''}
            onChange={(e) => setEquipment(e.target.value || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent focus:ring-2 focus:ring-accent/20"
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
          <label className="ol-row-label mb-1 block text-muted-deep" htmlFor="library-filter-level">Level</label>
          <select
            id="library-filter-level"
            value={level ?? ''}
            onChange={(e) => setLevel(e.target.value as Exercise['level'] || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent focus:ring-2 focus:ring-accent/20"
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
          <label className="ol-row-label mb-1 block text-muted-deep" htmlFor="library-filter-mechanic">Mechanic</label>
          <select
            id="library-filter-mechanic"
            value={mechanic ?? ''}
            onChange={(e) => setMechanic(e.target.value as Exercise['mechanic'] || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent focus:ring-2 focus:ring-accent/20"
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
          <label className="ol-row-label mb-1 block text-muted-deep" htmlFor="library-filter-force">Force</label>
          <select
            id="library-filter-force"
            value={force ?? ''}
            onChange={(e) => setForce(e.target.value as Exercise['force'] || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent focus:ring-2 focus:ring-accent/20"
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
          <label className="ol-row-label mb-1 block text-muted-deep" htmlFor="library-filter-category">Category</label>
          <select
            id="library-filter-category"
            value={category ?? ''}
            onChange={(e) => setCategory(e.target.value || null)}
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink focus:border-accent focus:ring-2 focus:ring-accent/20"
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
      <fieldset className="min-w-0">
        <legend className="ol-row-label mb-2 text-muted-deep">Movement pattern</legend>
        <div className="flex flex-wrap gap-2">
          {(['push', 'pull', 'legs', 'core'] as Region[]).map((reg) => (
            <Button
              key={reg}
              variant={region === reg ? 'primary' : 'secondary'}
              size="sm"
              radius="lg"
              aria-pressed={region === reg}
              onClick={() => setRegion(region === reg ? null : reg)}
            >
              {REGION_LABELS[reg]}
            </Button>
          ))}
        </div>
      </fieldset>
      </div>

      {/* Results */}
      <ul className="flex flex-col gap-3">
        {completionCounts === undefined && (
          <li><LoadingState label="Ranking exercises from your workout history" /></li>
        )}
        {results.map((e) => (
          <li key={e.id}>
            <Button
              onClick={() => handleClick(e)}
              variant="secondary"
              size="md"
              radius="card"
              align="left"
              className="w-full gap-4"
            >
              {EXERCISE_PHOTOS_AVAILABLE && (
                <ExerciseImage
                  path={e.images[0]}
                  alt=""
                  className="aspect-square h-16 w-16 shrink-0 rounded-lg"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 wrap-break-word text-sm font-semibold text-ink">{e.name}</p>
                  <span className="ml-2 shrink-0 rounded-full bg-ink/5 px-2 py-1 text-xs font-medium capitalize text-ink">
                    {e.level}
                  </span>
                </div>
                {(completionCounts?.get(e.id) ?? 0) > 0 && (
                  <p className="mt-0.5 text-xs font-medium text-accent">
                    {completionCounts?.get(e.id)} completed {completionCounts?.get(e.id) === 1 ? 'workout' : 'workouts'}
                  </p>
                )}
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
            </Button>
          </li>
        ))}
        {completionCounts !== undefined && results.length === 0 && (
          <li className="py-12 text-center">
            <EmptyState
              title={debouncedQuery || hasActiveFilters ? 'No exercises match these filters' : 'No exercises available'}
              description={
                debouncedQuery || hasActiveFilters
                  ? 'Try a different search or clear the filters to browse the library.'
                  : 'The exercise library has no available records to browse.'
              }
              action={(debouncedQuery || hasActiveFilters) ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setQuery('')
                    clearAllFilters()
                  }}
                >
                  Clear search and filters
                </Button>
              ) : undefined}
            />
          </li>
        )}
      </ul>
      {completionCounts !== undefined && results.length < matchCount && (
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="min-h-11 self-center"
          onClick={() => setVisiblePage({
            key: resultKey,
            count: Math.min(visibleCount + LIBRARY_BATCH_SIZE, matchCount),
          })}
        >
          Show {Math.min(LIBRARY_BATCH_SIZE, matchCount - results.length)} more exercises
        </Button>
      )}
    </div>
  )
}
