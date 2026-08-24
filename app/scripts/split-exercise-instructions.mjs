#!/usr/bin/env node
/*
 * Split the bundled exercise catalog into a lean catalog and an on-demand instructions file.
 *
 * WHY: `src/data/exercises.json` is 980 KB across 875 records, and `instructions` is 571 KB of it -
 * 77.6%. Because `db/content.ts` imports that JSON statically, and the home route reaches
 * `db/content` through `ui/hooks.ts` and two widgets, the whole catalog lands in a
 * `modulepreload`ed chunk. Every cold start therefore paid ~202 KB gzip (983 KB raw) before the app
 * was usable, to ship instruction text that only the Exercise Detail screen ever renders.
 *
 * `exercises.json` remains the single source of truth. Both outputs are DERIVED from it by this
 * script so the two cannot drift; the script runs in `prebuild` and its outputs are committed so a
 * plain `dev` run works without a build step.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const SOURCE = resolve(here, '../src/data/exercises.json')
const LEAN_OUT = resolve(here, '../src/data/exercisesLean.json')
const INSTRUCTIONS_OUT = resolve(here, '../public/exercise-instructions.json')

const source = JSON.parse(readFileSync(SOURCE, 'utf8'))
if (!Array.isArray(source)) {
  throw new Error('exercises.json must be an array of exercise records.')
}

const lean = []
const instructions = {}
for (const row of source) {
  if (typeof row?.id !== 'string' || row.id === '') {
    throw new Error('Every exercise record needs a string id before it can be split.')
  }
  const { instructions: steps, ...rest } = row
  lean.push(rest)
  // Only records that actually carry steps enter the map. `content.ts` still applies
  // INSTRUCTION_BACKFILL for the handful of source rows that ship without any, so an absent key
  // here is not the same thing as "this exercise has no instructions".
  if (Array.isArray(steps) && steps.length > 0) instructions[row.id] = steps
}

// Stable key order keeps the emitted file byte-identical between runs, so a rebuild does not show
// up as a spurious diff or bust the service-worker cache for no reason.
const orderedInstructions = Object.fromEntries(
  Object.keys(instructions)
    .sort()
    .map((id) => [id, instructions[id]]),
)

writeFileSync(LEAN_OUT, `${JSON.stringify(lean)}\n`)
writeFileSync(INSTRUCTIONS_OUT, `${JSON.stringify(orderedInstructions)}\n`)

const kb = (n) => `${Math.round(n / 1024)} KB`
console.log(
  `[split-exercise-instructions] ${source.length} records -> lean ${kb(
    JSON.stringify(lean).length,
  )}, instructions ${kb(JSON.stringify(orderedInstructions).length)} (${
    Object.keys(orderedInstructions).length
  } records with steps)`,
)
