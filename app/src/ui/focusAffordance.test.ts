import { describe, expect, it } from 'vitest'

/*
 * Guard: `outline-none` must not come back.
 *
 * `index.css` gives every control a keyboard focus ring via
 * `:where(button, select, textarea, input, [role=button], a[href], summary):focus-visible`.
 * `:where()` contributes ZERO specificity, which is what makes the rule easy to opt out of - and
 * also what makes it silently loseable. Tailwind's `outline-none` compiles to
 *
 *     .outline-none { outline: transparent solid 2px; outline-offset: 2px }
 *
 * at specificity (0,1,0), so a single `outline-none` on a control beats the global rule and
 * resolves its focus ring to *transparent* - the control looks styled, and is simply unreachable
 * for a keyboard user.
 *
 * That is not hypothetical: 18 inputs shipped in exactly that state, four of them with no focus
 * affordance of any kind. They were found by reading the compiled CSS, not by any test, which is
 * why this guard exists.
 *
 * If a control ever genuinely needs to suppress the ring, it must provide an equivalent visible
 * focus affordance and be listed here deliberately - do not delete this test to make it pass.
 */
const SOURCES = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('keyboard focus affordance', () => {
  it('has sources to scan (the guard is not silently vacuous)', () => {
    // Without this, a glob that matched nothing would make every assertion below trivially pass.
    expect(Object.keys(SOURCES).length).toBeGreaterThan(50)
  })

  it('no component suppresses its focus ring with outline-none', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => !path.endsWith('.test.tsx'))
      .filter(([, source]) => /\boutline-none\b/.test(source))
      .map(([path]) => path)

    expect(offenders).toEqual([])
  })
})
