import { useState } from 'react'
import { dismissNumericKeyboardOnEnter } from '../../ui/numericKeyboard'
import {
MAX_MACHINE_EXERCISES_PER_STATION,
MAX_MACHINE_STATION_PROFILES,
normalizeMachineStationProfiles,
} from '../../lib/machineStations'
import { Button } from '../../ui'
import EmptyState from '../../ui/EmptyState'
import type {
MachineStationProfile
} from '../../types'
import { Field } from './PlanFormControls'
import type { Units } from '../../types'
import { kgForEditing,listMachineExerciseOptions,parseWeightListToKg,storedKgFromTyped,unitWord } from './planShared'


// Called only from the add-station click handler; kept outside the component so time reads stay out of render.
function newMachineStationId(position: number): string {
  return `machine_station_${Date.now().toString(36)}_${position}`
}

export function MachineStationEditor({
  value,
  onChange,
  units,
}: {
  value: MachineStationProfile[]
  onChange: (profiles: MachineStationProfile[]) => void
  /** The lifter's display unit: stack loads are typed and shown in it, and saved as kg. */
  units: Units
}) {
  const unitName = unitWord(units)
  const [exerciseQuery, setExerciseQuery] = useState('')
  const profiles = normalizeMachineStationProfiles(value)
  const machineExerciseOptions = listMachineExerciseOptions()
  const query = exerciseQuery.trim().toLowerCase()
  const visibleExercises = machineExerciseOptions.filter((exercise) =>
    query === '' || exercise.name.toLowerCase().includes(query),
  )

  function update(next: unknown) {
    onChange(normalizeMachineStationProfiles(next))
  }

  function addStation() {
    const assigned = new Set(profiles.flatMap((profile) => profile.exerciseIds))
    const firstAvailable = machineExerciseOptions.find((exercise) => !assigned.has(exercise.id))
    if (!firstAvailable) return
    update([
      ...profiles,
      {
        id: newMachineStationId(profiles.length + 1),
        name: firstAvailable.name,
        exerciseIds: [firstAvailable.id],
        availableWeightsKg: [],
        loadingIncrementKg: null,
      },
    ])
  }

  function updateStation(id: string, patch: Partial<MachineStationProfile>) {
    update(profiles.map((profile) => profile.id === id ? { ...profile, ...patch } : profile))
  }

  function toggleMachineExercise(stationId: string, exerciseId: string, checked: boolean) {
    const profile = profiles.find((item) => item.id === stationId)
    if (!profile) return

    if (!checked) {
      if (profile.exerciseIds.length <= 1) return
      updateStation(stationId, {
        exerciseIds: profile.exerciseIds.filter((id) => id !== exerciseId),
      })
      return
    }

    if (profile.exerciseIds.includes(exerciseId)
      || profile.exerciseIds.length >= MAX_MACHINE_EXERCISES_PER_STATION) return

    const previousStation = profiles.find((item) =>
      item.id !== stationId && item.exerciseIds.includes(exerciseId),
    )
    if (previousStation?.exerciseIds.length === 1
      && !confirm(
        `This is the only exercise mapped to ${previousStation.name}. Moving it will remove that station and its stack settings. Continue?`,
      )) return

    update(profiles.map((item) => ({
      ...item,
      exerciseIds: item.id === stationId
        ? [...item.exerciseIds, exerciseId]
        : item.exerciseIds.filter((id) => id !== exerciseId),
    })))
  }

  return (
    <Field
      label="Machine stations"
      hint="Optional station-specific stack loads. Map each machine exercise once; unmapped exercises use the generic machine inventory."
    >
      <div className="flex flex-col gap-2 rounded-card border border-ink/[0.07] p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {profiles.length === 0 ? (
            <EmptyState
              className="flex-1"
              title="No machine stations yet"
              description="Add a station to map machine-specific loads."
            />
          ) : (
            <p className="text-xs text-muted-deep">
              {profiles.length} named station{profiles.length === 1 ? '' : 's'}
            </p>
          )}
          <Button
            size="sm" className="self-start"
            type="button"
            onClick={addStation}
            disabled={machineExerciseOptions.length === 0 || profiles.length >= MAX_MACHINE_STATION_PROFILES}
          >
            Add machine station
          </Button>
        </div>
        {profiles.length > 0 && (
          <input
            type="search"
            value={exerciseQuery}
            onChange={(event) => setExerciseQuery(event.target.value)}
            placeholder="Filter machine exercises"
            aria-label="Filter machine exercises"
            className="w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
          />
        )}
        {profiles.map((profile, index) => {
          const stationExercises = machineExerciseOptions.filter((exercise) =>
            profile.exerciseIds.includes(exercise.id) || query === '' || exercise.name.toLowerCase().includes(query),
          )
          return (
            <div key={profile.id} className="rounded-lg border border-ink/[0.07] bg-surface-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <label className="text-xs font-semibold text-ink" htmlFor={`machine-station-name-${profile.id}`}>
                  Station {index + 1} name
                </label>
                <input
                  id={`machine-station-name-${profile.id}`}
                  defaultValue={profile.name}
                  onBlur={(event) => updateStation(profile.id, { name: event.target.value })}
                  aria-label={`Station ${index + 1} name`}
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
                />
              </div>
              <Button
                type="button"
                variant="danger"
                size="xs"
                radius="md"
                onClick={() => update(profiles.filter((item) => item.id !== profile.id))}
                aria-label={`Remove ${profile.name}`}
                className="mt-5"
              >
                Remove
              </Button>
            </div>
            <fieldset
              className="mt-3"
              aria-describedby={`machine-station-exercise-hint-${profile.id}`}
            >
              <legend className="text-xs font-semibold text-ink">
                Machine exercises for {profile.name}
              </legend>
              <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-ink/10 bg-base-deep p-1">
                {stationExercises.map((exercise) => {
                  const selected = profile.exerciseIds.includes(exercise.id)
                  const disabled = selected
                    ? profile.exerciseIds.length <= 1
                    : profile.exerciseIds.length >= MAX_MACHINE_EXERCISES_PER_STATION
                  return (
                    <label
                      key={exercise.id}
                      className={`flex min-h-11 items-center gap-3 rounded-md px-2.5 text-sm ${
                        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-surface-2'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={disabled}
                        onChange={(event) => toggleMachineExercise(profile.id, exercise.id, event.target.checked)}
                        className="h-5 w-5 shrink-0 accent-brand"
                      />
                      <span className="min-w-0 flex-1 text-ink">{exercise.name}</span>
                    </label>
                  )
                })}
              </div>
              <p
                id={`machine-station-exercise-hint-${profile.id}`}
                className="ol-secondary mt-1 leading-4 text-muted-deep"
              >
                {profile.exerciseIds.length} selected. Choose up to {MAX_MACHINE_EXERCISES_PER_STATION};
                an exercise can belong to one station, and selecting it here moves it from another.
                Moving a station’s last exercise asks before removing its stack settings.
              </p>
            </fieldset>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-ink" htmlFor={`machine-station-loads-${profile.id}`}>
                  Exact stack loads ({unitName})
                </label>
                <input
                  id={`machine-station-loads-${profile.id}`}
                  key={`${units}:${profile.availableWeightsKg.join(',')}`}
                  defaultValue={profile.availableWeightsKg.map((kg) => kgForEditing(kg, units)).join(', ')}
                  onBlur={(event) => updateStation(profile.id, { availableWeightsKg: parseWeightListToKg(event.target.value, units) })}
                  placeholder={units === 'kg' ? '10, 20, 30, 40' : '20, 40, 60, 80'}
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-ink" htmlFor={`machine-station-step-${profile.id}`}>
                  Station loading step ({unitName})
                </label>
                <input
                  id={`machine-station-step-${profile.id}`}
                  type="number"
                  inputMode="decimal"
                  enterKeyHint="done"
                  onKeyDown={dismissNumericKeyboardOnEnter}
                  min={kgForEditing(0.25, units)}
                  max={kgForEditing(50, units)}
                  step={units === 'kg' ? 0.25 : 0.5}
                  key={`${units}:${profile.loadingIncrementKg ?? 'none'}`}
                  defaultValue={profile.loadingIncrementKg == null ? '' : kgForEditing(profile.loadingIncrementKg, units)}
                  onBlur={(event) => {
                    const raw = event.target.value.trim()
                    updateStation(profile.id, {
                      loadingIncrementKg: raw === '' ? null : storedKgFromTyped(Number(raw), units),
                    })
                  }}
                  placeholder="Use plan step"
                  className="mt-1 w-full rounded-lg border border-ink/10 bg-base-deep px-3 py-2 text-sm text-ink"
                />
              </div>
            </div>
            </div>
          )
        })}
        {profiles.length > 0 && visibleExercises.length === 0 && (
          <EmptyState
            className="mt-2"
            title="No machine exercises match this filter"
            description="Clear the filter to see the machine exercises available for mapping."
          />
        )}
      </div>
    </Field>
  )
}
