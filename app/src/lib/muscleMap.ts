// The 14-group canonical muscle taxonomy and the raw->canonical lookup,
// per Dataset-Profile.md. Every raw label in the dataset maps to exactly one group.
import type { MuscleGroup, Region } from '../types'

export const MUSCLE_GROUPS: MuscleGroup[] = [
  { id: 1, name: 'Chest', region: 'push', displayOrder: 1 },
  { id: 2, name: 'Shoulders', region: 'push', displayOrder: 2 },
  { id: 3, name: 'Triceps', region: 'push', displayOrder: 3 },
  { id: 4, name: 'Upper Back', region: 'pull', displayOrder: 4 },
  { id: 5, name: 'Lower Back', region: 'pull', displayOrder: 5 },
  { id: 6, name: 'Traps', region: 'pull', displayOrder: 6 },
  { id: 7, name: 'Biceps', region: 'pull', displayOrder: 7 },
  { id: 8, name: 'Forearms', region: 'pull', displayOrder: 8 },
  { id: 9, name: 'Quadriceps', region: 'legs', displayOrder: 9 },
  { id: 10, name: 'Hamstrings', region: 'legs', displayOrder: 10 },
  { id: 11, name: 'Glutes', region: 'legs', displayOrder: 11 },
  { id: 12, name: 'Calves', region: 'legs', displayOrder: 12 },
  { id: 13, name: 'Hips / Adductors', region: 'legs', displayOrder: 13 },
  { id: 14, name: 'Abdominals', region: 'core', displayOrder: 14 },
]

const NAME_TO_ID: Record<string, number> = Object.fromEntries(
  MUSCLE_GROUPS.map((g) => [g.name, g.id]),
)

/** Raw dataset label -> canonical group name. */
const RAW_TO_CANONICAL: Record<string, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  triceps: 'Triceps',
  biceps: 'Biceps',
  lats: 'Upper Back',
  'middle back': 'Upper Back',
  'lower back': 'Lower Back',
  traps: 'Traps',
  neck: 'Traps',
  forearms: 'Forearms',
  quadriceps: 'Quadriceps',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  adductors: 'Hips / Adductors',
  abductors: 'Hips / Adductors',
  abdominals: 'Abdominals',
}

/** Map a raw muscle label to its canonical group id, or null if unknown. */
export function canonicalMuscleId(rawLabel: string): number | null {
  const canonical = RAW_TO_CANONICAL[rawLabel.trim().toLowerCase()]
  return canonical ? NAME_TO_ID[canonical] : null
}

export function muscleGroupById(id: number): MuscleGroup | undefined {
  return MUSCLE_GROUPS.find((g) => g.id === id)
}

export function muscleName(id: number): string {
  return muscleGroupById(id)?.name ?? 'Unknown'
}

export const REGION_LABELS: Record<Region, string> = {
  push: 'Push',
  pull: 'Pull',
  legs: 'Legs',
  core: 'Core',
}
