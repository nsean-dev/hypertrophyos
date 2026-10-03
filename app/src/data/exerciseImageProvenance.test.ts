import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * Every exercise image shipped from public/exercise-images must be a reviewed, rights-cleared file
 * recorded in exercise-image-provenance.json (see docs/EXERCISE_IMAGES.md). This keeps unvetted or
 * third-party photos from being committed again.
 */
const IMAGE_ROOT = join(process.cwd(), 'public', 'exercise-images')
const MANIFEST = JSON.parse(
  readFileSync(join(process.cwd(), 'src', 'data', 'exercise-image-provenance.json'), 'utf8'),
) as { images: Array<Record<string, unknown>> }

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((name: string) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? listFiles(full) : [relative(IMAGE_ROOT, full).split('\\').join('/')]
  })
}

describe('exercise image provenance', () => {
  it('records every committed exercise image as AI-generated and human-reviewed', () => {
    const recorded = new Map(MANIFEST.images.map((entry) => [entry.path, entry]))
    for (const file of listFiles(IMAGE_ROOT)) {
      const entry = recorded.get(file)
      expect(entry, `${file} has no provenance entry`).toBeDefined()
      expect(entry?.source, file).toBe('ai-generated')
      expect(typeof entry?.tool === 'string' && entry.tool.length > 0, `${file} needs the generator tool`).toBe(true)
      expect(typeof entry?.reviewedAt === 'string' && !Number.isNaN(Date.parse(entry.reviewedAt as string)), `${file} needs a review date`).toBe(true)
    }
  })

  it('lists no image that is not actually committed', () => {
    const files = new Set(listFiles(IMAGE_ROOT))
    for (const entry of MANIFEST.images) expect(files.has(entry.path as string), `${String(entry.path)} is missing`).toBe(true)
  })
})
