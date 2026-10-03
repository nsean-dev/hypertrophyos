// Test-only in-memory stand-in for the Dexie database, shared by the db/operations test files.
// Each test file loads it through vi.hoisted and mocks ../db with mockDbModule().
export type AtomicMemoryRow = { id: string; [key: string]: unknown }

interface FailureOwner {
  consumeFailure(table: string, operation: string): void
}
class AtomicMemoryCollection {
  private readonly table: AtomicMemoryTable
  private readonly predicate: (row: AtomicMemoryRow) => boolean
  private readonly sortKey: string | null
  private readonly descending: boolean

  constructor(
    table: AtomicMemoryTable,
    predicate: (row: AtomicMemoryRow) => boolean = () => true,
    sortKey: string | null = null,
    descending = false,
  ) {
    this.table = table
    this.predicate = predicate
    this.sortKey = sortKey
    this.descending = descending
  }

  equals(value: unknown): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      (row) => this.predicate(row) && row[this.sortKey ?? ''] === value,
    )
  }

  anyOf(values: readonly unknown[]): AtomicMemoryCollection {
    const allowed = new Set(values)
    return new AtomicMemoryCollection(
      this.table,
      (row) => this.predicate(row) && allowed.has(row[this.sortKey ?? '']),
    )
  }

  aboveOrEqual(value: unknown): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      (row) => this.predicate(row) && (row[this.sortKey ?? ''] as number) >= (value as number),
      this.sortKey,
      this.descending,
    )
  }

  between(lower: unknown, upper: unknown, includeLower = true, includeUpper = false): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      (row) => {
        const value = row[this.sortKey ?? ''] as number
        return this.predicate(row) &&
          (includeLower ? value >= (lower as number) : value > (lower as number)) &&
          (includeUpper ? value <= (upper as number) : value < (upper as number))
      },
      this.sortKey,
      this.descending,
    )
  }

  filter(predicate: (row: AtomicMemoryRow) => boolean): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this.table, (row) => this.predicate(row) && predicate(row))
  }

  sortBy(key: string): Promise<AtomicMemoryRow[]> {
    return new AtomicMemoryCollection(this.table, this.predicate, key).toArray()
  }

  reverse(): AtomicMemoryCollection {
    return new AtomicMemoryCollection(
      this.table,
      this.predicate,
      this.sortKey,
      !this.descending,
    )
  }

  async toArray(): Promise<AtomicMemoryRow[]> {
    const rows = this.table.rowsMatching(this.predicate)
    if (this.sortKey != null) {
      rows.sort((left, right) => {
        const leftValue = left[this.sortKey ?? '']
        const rightValue = right[this.sortKey ?? '']
        const result =
          leftValue === rightValue ? 0 : leftValue == null ? -1 : rightValue == null ? 1 : leftValue < rightValue ? -1 : 1
        return this.descending ? -result : result
      })
    }
    return rows
  }

  async count(): Promise<number> {
    return (await this.toArray()).length
  }

  async delete(): Promise<number> {
    const rows = await this.toArray()
    for (const row of rows) await this.table.delete(row.id)
    return rows.length
  }
}

class AtomicMemoryTable implements FailureOwner {
  readonly rows = new Map<string, AtomicMemoryRow>()
  private readonly owner: AtomicMemoryDatabase
  readonly name: string

  constructor(owner: AtomicMemoryDatabase, name: string) {
    this.owner = owner
    this.name = name
  }

  consumeFailure(table: string, operation: string): void {
    this.owner.consumeFailure(table, operation)
  }

  async get(id: string): Promise<AtomicMemoryRow | undefined> {
    const row = this.rows.get(id)
    return row == null ? undefined : structuredClone(row)
  }

  async put<T extends { id: string }>(row: T): Promise<string> {
    this.consumeFailure(this.name, 'put')
    this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
    return row.id
  }

  async add<T extends { id: string }>(row: T): Promise<string> {
    this.consumeFailure(this.name, 'add')
    if (this.rows.has(row.id)) throw new Error(`${this.name} id ${row.id} already exists.`)
    this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
    return row.id
  }

  async bulkPut<T extends { id: string }>(rows: T[]): Promise<void> {
    this.consumeFailure(this.name, 'bulkPut')
    for (const row of rows) this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
  }

  async bulkAdd<T extends { id: string }>(rows: T[]): Promise<void> {
    this.consumeFailure(this.name, 'bulkAdd')
    const pending = new Set<string>()
    for (const row of rows) {
      if (this.rows.has(row.id) || pending.has(row.id)) {
        throw new Error(`${this.name} id ${row.id} already exists.`)
      }
      pending.add(row.id)
    }
    for (const row of rows) this.rows.set(row.id, structuredClone(row) as AtomicMemoryRow)
  }

  async update(id: string, patch: Record<string, unknown>): Promise<number> {
    this.consumeFailure(this.name, 'update')
    const row = this.rows.get(id)
    if (!row) return 0
    this.rows.set(id, { ...row, ...structuredClone(patch) })
    return 1
  }

  async delete(id: string): Promise<void> {
    this.consumeFailure(this.name, 'delete')
    this.rows.delete(id)
  }

  async bulkDelete(ids: string[]): Promise<void> {
    this.consumeFailure(this.name, 'bulkDelete')
    for (const id of ids) this.rows.delete(id)
  }

  async clear(): Promise<void> {
    this.consumeFailure(this.name, 'clear')
    this.rows.clear()
  }

  async toArray(): Promise<AtomicMemoryRow[]> {
    return [...this.rows.values()].map((row) => structuredClone(row))
  }

  async count(): Promise<number> {
    return this.rows.size
  }

  async bulkGet(ids: readonly string[]): Promise<(AtomicMemoryRow | undefined)[]> {
    return Promise.all(ids.map((id) => this.get(id)))
  }

  filter(predicate: (row: AtomicMemoryRow) => boolean): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this, predicate)
  }

  where(keyOrObject: string | Record<string, unknown>): AtomicMemoryCollection {
    if (typeof keyOrObject === 'string') {
      return new AtomicMemoryCollection(this, () => true, keyOrObject)
    }
    return new AtomicMemoryCollection(this, (row) =>
      Object.entries(keyOrObject).every(([key, value]) => row[key] === value),
    )
  }

  orderBy(key: string): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this, () => true, key)
  }

  toCollection(): AtomicMemoryCollection {
    return new AtomicMemoryCollection(this)
  }

  rowsMatching(predicate: (row: AtomicMemoryRow) => boolean): AtomicMemoryRow[] {
    return [...this.rows.values()]
      .filter(predicate)
      .map((row) => structuredClone(row))
  }

  snapshot(): Map<string, AtomicMemoryRow> {
    return new Map([...this.rows].map(([id, row]) => [id, structuredClone(row)]))
  }

  restore(snapshot: Map<string, AtomicMemoryRow>): void {
    this.rows.clear()
    for (const [id, row] of snapshot) this.rows.set(id, structuredClone(row))
  }

  reset(): void {
    this.rows.clear()
  }
}

class AtomicMemoryDatabase implements FailureOwner {
  readonly workouts = new AtomicMemoryTable(this, 'workouts')
  readonly workoutExercises = new AtomicMemoryTable(this, 'workoutExercises')
  readonly exerciseSets = new AtomicMemoryTable(this, 'exerciseSets')
  readonly exerciseSetSegments = new AtomicMemoryTable(this, 'exerciseSetSegments')
  readonly settings = new AtomicMemoryTable(this, 'settings')
  readonly planConfig = new AtomicMemoryTable(this, 'planConfig')
  readonly bodyMetrics = new AtomicMemoryTable(this, 'bodyMetrics')
  readonly progressPhotos = new AtomicMemoryTable(this, 'progressPhotos')
  readonly gymProfiles = new AtomicMemoryTable(this, 'gymProfiles')
  readonly gymEquipment = new AtomicMemoryTable(this, 'gymEquipment')
  readonly programs = new AtomicMemoryTable(this, 'programs')
  readonly workoutTemplates = new AtomicMemoryTable(this, 'workoutTemplates')
  readonly templateExercises = new AtomicMemoryTable(this, 'templateExercises')
  readonly programCycleOverrides = new AtomicMemoryTable(this, 'programCycleOverrides')
  readonly exerciseFeedback = new AtomicMemoryTable(this, 'exerciseFeedback')
  readonly customExercises = new AtomicMemoryTable(this, 'customExercises')
  readonly transactionTables: string[][] = []
  private failure: { table: string; operation: string } | null = null

  private tables(): AtomicMemoryTable[] {
    return [
      this.workouts,
      this.workoutExercises,
      this.exerciseSets,
      this.exerciseSetSegments,
      this.settings,
      this.planConfig,
      this.bodyMetrics,
      this.progressPhotos,
      this.gymProfiles,
      this.gymEquipment,
      this.programs,
      this.workoutTemplates,
      this.templateExercises,
      this.programCycleOverrides,
      this.exerciseFeedback,
      this.customExercises,
    ]
  }

  failNext(table: string, operation: string): void {
    this.failure = { table, operation }
  }

  consumeFailure(table: string, operation: string): void {
    if (!this.failure || this.failure.table !== table || this.failure.operation !== operation) return
    this.failure = null
    throw new Error(`Injected ${table}.${operation} failure`)
  }

  async transaction<T>(...args: unknown[]): Promise<T> {
    const callback = args.at(-1)
    if (typeof callback !== 'function') throw new Error('transaction callback missing')
    const tableArgs = args.slice(1, -1).flatMap((arg) => Array.isArray(arg) ? arg : [arg])
    this.transactionTables.push(
      tableArgs.map((table) => (table as AtomicMemoryTable).name),
    )
    const snapshots = this.tables().map((table) => ({ table, snapshot: table.snapshot() }))
    try {
      return await (callback as () => Promise<T>)()
    } catch (error) {
      for (const { table, snapshot } of snapshots) table.restore(snapshot)
      throw error
    }
  }

  reset(): void {
    for (const table of this.tables()) table.reset()
    this.transactionTables.length = 0
    this.failure = null
  }
}

export { AtomicMemoryCollection }
export const atomicDb = new AtomicMemoryDatabase()
export const idControl = {
      make: null as ((prefix: string) => string) | null,
    }

export function mockDbModule(actual: typeof import('../../db')) {
  return {
    ...actual,
    db: atomicDb,
    newId: (prefix = 'id') => idControl.make?.(prefix) ?? actual.newId(prefix),
    getSettings: async () => (await atomicDb.settings.get('singleton')) ?? actual.DEFAULT_SETTINGS,
    getPlanConfig: async () => (await atomicDb.planConfig.get('singleton')) ?? actual.DEFAULT_PLAN,
    updateSettings: async (patch: Record<string, unknown>) => {
      const current = (await atomicDb.settings.get('singleton')) ?? actual.DEFAULT_SETTINGS
      await atomicDb.settings.put({ ...current, ...patch, id: 'singleton' })
    },
    updatePlanConfig: async (patch: Record<string, unknown>) => {
      const current = (await atomicDb.planConfig.get('singleton')) ?? actual.DEFAULT_PLAN
      await atomicDb.planConfig.put({ ...current, ...patch, id: 'singleton' })
    },
  }
}
