// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { EXERCISES, bundledInstructionsLoaded, getExercise, loadBundledInstructions } from './content'

const REPO_APP = resolve(__dirname, '../..')

describe('on-demand exercise instructions', () => {
  /*
   * The split exists because instruction text was 571 KB of the 737 KB catalog (77.6%) and only one
   * screen renders it, yet it rode in a `modulepreload`ed chunk on every cold start.
   */
  it('keeps instruction text out of the eagerly imported catalog', () => {
    const lean = readFileSync(resolve(REPO_APP, 'src/data/exercisesLean.json'), 'utf8')
    expect(lean).not.toContain('"instructions"')

    const source = JSON.parse(readFileSync(resolve(REPO_APP, 'src/data/exercises.json'), 'utf8'))
    const lite = JSON.parse(lean)
    // The split must lose nothing but the steps themselves.
    expect(lite).toHaveLength(source.length)
    expect(lite.map((e: { id: string }) => e.id)).toEqual(source.map((e: { id: string }) => e.id))
  })

  it('covers every exercise that has no eagerly backfilled steps', () => {
    const byId = JSON.parse(
      readFileSync(resolve(REPO_APP, 'public/exercise-instructions.json'), 'utf8'),
    ) as Record<string, string[]>
    const uncovered = EXERCISES.filter(
      (exercise) => exercise.instructions.length === 0 && !byId[exercise.id]?.length,
    )
    expect(uncovered).toEqual([])
  })

  /*
   * sw.js precaches same-origin paths with cache.addAll(), which is ATOMIC: one missing asset
   * rejects the whole shell precache and the app loses offline support entirely - not just the
   * missing file. This caught a real mistake twice while the split was being built (the asset was
   * not in vite's PUBLIC_ASSETS allowlist, then not in the deploy guard's expected set), so it is
   * pinned rather than left to a future reviewer.
   */
  it('precaches only assets the build is allowed to emit', () => {
    const sw = readFileSync(resolve(REPO_APP, 'public/sw.js'), 'utf8')
    const viteConfig = readFileSync(resolve(REPO_APP, 'vite.config.ts'), 'utf8')
    const deployGuard = readFileSync(resolve(REPO_APP, 'scripts/check-public-build.mjs'), 'utf8')

    const shellBlock = sw.slice(sw.indexOf('const APP_SHELL = ['), sw.indexOf(']', sw.indexOf('const APP_SHELL = [')))
    const precached = [...shellBlock.matchAll(/'\/([^']+)'/g)].map((m) => m[1]).filter(Boolean)
    expect(precached.length).toBeGreaterThan(0)

    for (const asset of precached) {
      expect(viteConfig, `${asset} is precached but not in vite's PUBLIC_ASSETS allowlist`).toContain(
        `'${asset}'`,
      )
      expect(deployGuard, `${asset} is precached but not an expected deploy artifact`).toContain(
        `'${asset}'`,
      )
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
