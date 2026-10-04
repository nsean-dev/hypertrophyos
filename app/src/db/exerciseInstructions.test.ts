// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import swSource from '../../public/sw.js?raw'
import viteConfigSource from '../../vite.config.ts?raw'
import deployGuardSource from '../../scripts/check-public-build.mjs?raw'
import leanCatalog from '../data/exercisesLean.json'
import fullCatalog from '../data/exercises.json'
import bundledInstructions from '../../public/exercise-instructions.json'
import { EXERCISES, bundledInstructionsLoaded, getExercise, loadBundledInstructions } from './content'

const instructionsById = bundledInstructions as Record<string, string[]>

describe('on-demand exercise instructions', () => {
  /*
   * The split exists because instruction text was 571 KB of the 737 KB catalog (77.6%) and only one
   * screen renders it, yet it rode in a `modulepreload`ed chunk on every cold start.
   */
  it('keeps instruction text out of the eagerly imported catalog', () => {
    expect(JSON.stringify(leanCatalog)).not.toContain('"instructions"')

    // The split must lose nothing but the steps themselves.
    const lean = leanCatalog as { id: string }[]
    const full = fullCatalog as { id: string }[]
    expect(lean).toHaveLength(full.length)
    expect(lean.map((e) => e.id)).toEqual(full.map((e) => e.id))
  })

  it('covers every exercise that has no eagerly backfilled steps', () => {
    const uncovered = EXERCISES.filter(
      (exercise) => exercise.instructions.length === 0 && !instructionsById[exercise.id]?.length,
    )
    expect(uncovered).toEqual([])
  })

  /*
   * sw.js precaches same-origin paths, and one missing asset is enough to lose offline support.
   * This caught a real mistake twice while the split was being built - the asset was absent from
   * vite's PUBLIC_ASSETS allowlist, then from the deploy guard's expected set - so it is pinned
   * rather than left to a future reviewer.
   */
  it('precaches only assets the build is allowed to emit', () => {
    const shellStart = swSource.indexOf('const APP_SHELL = [')
    const shellBlock = swSource.slice(shellStart, swSource.indexOf(']', shellStart))
    const precached = [...shellBlock.matchAll(/'\/([^']+)'/g)].map((m) => m[1]).filter(Boolean)
    expect(precached.length).toBeGreaterThan(0)

    for (const asset of precached) {
      expect(viteConfigSource, `${asset} is precached but not in vite's PUBLIC_ASSETS allowlist`)
        .toContain(`'${asset}'`)
      expect(deployGuardSource, `${asset} is precached but not an expected deploy artifact`)
        .toContain(`'${asset}'`)
    }
  })
})

describe('loadBundledInstructions', () => {
  it('fills steps in place so existing references see them', async () => {
    const target = EXERCISES.find((e) => e.instructions.length === 0)
    if (!target) throw new Error('expected at least one exercise awaiting on-demand steps')

    const fetchStub = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ [target.id]: ['step one', 'step two'] }),
    } as unknown as Response)

    await loadBundledInstructions(fetchStub as unknown as typeof fetch)

    // Same object identity the engines and copy helpers already hold.
    expect(getExercise(target.id)?.instructions).toEqual(['step one', 'step two'])
    expect(bundledInstructionsLoaded()).toBe(true)
  })

  it('is a no-op once loaded, so opening many exercises does not refetch', async () => {
    const fetchStub = vi.fn()
    await loadBundledInstructions(fetchStub as unknown as typeof fetch)
    expect(fetchStub).not.toHaveBeenCalled()
  })
})
