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
 * `exercises.json` remains the single source of truth. The lean catalog, instruction payload, and
 * compact positive limitation-tag index are all DERIVED from it by this script. The third output
 * lets synchronous pure engines classify against full instruction content without eagerly shipping
 * that content or changing behavior after a detail screen hydrates it. The script runs in `prebuild`
 * and its outputs are committed so a plain `dev` run works without a build step.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import {
  exerciseMatchesLimitationText,
  LIMITATION_TAGS,
} from '../src/lib/limitationMatcher.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const SOURCE = resolve(here, '../src/data/exercises.json')
const LEAN_OUT = resolve(here, '../src/data/exercisesLean.json')
const INSTRUCTIONS_OUT = resolve(here, '../public/exercise-instructions.json')
const LIMITATIONS_OUT = resolve(here, '../src/data/exerciseLimitations.json')

const source = JSON.parse(readFileSync(SOURCE, 'utf8'))
if (!Array.isArray(source)) {
  throw new Error('exercises.json must be an array of exercise records.')
}

const lean = []
const instructions = {}
const limitations = {}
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
  const normalized = {
    ...row,
    instructions: Array.isArray(steps) ? steps : [],
  }
  const tags = LIMITATION_TAGS.filter((tag) => exerciseMatchesLimitationText(normalized, tag))
  if (tags.length > 0) limitations[row.id] = tags
}

// Stable key order keeps the emitted file byte-identical between runs, so a rebuild does not show
// up as a spurious diff or bust the service-worker cache for no reason.
const orderedInstructions = Object.fromEntries(
  Object.keys(instructions)
    .sort()
    .map((id) => [id, instructions[id]]),
)
const orderedLimitations = Object.fromEntries(
  Object.keys(limitations)
    .sort()
    .map((id) => [id, limitations[id]]),
)

writeFileSync(LEAN_OUT, `${JSON.stringify(lean)}\n`)
writeFileSync(INSTRUCTIONS_OUT, `${JSON.stringify(orderedInstructions)}\n`)
writeFileSync(LIMITATIONS_OUT, `${JSON.stringify(orderedLimitations)}\n`)

const kb = (n) => `${Math.round(n / 1024)} KB`
console.log(
  `[split-exercise-instructions] ${source.length} records -> lean ${kb(
    JSON.stringify(lean).length,
  )}, instructions ${kb(JSON.stringify(orderedInstructions).length)} (${
    Object.keys(orderedInstructions).length
  } records with steps), limitations ${kb(JSON.stringify(orderedLimitations).length)} (${
    Object.keys(orderedLimitations).length
  } classified records)`,
)
