# diff-review workflow

Use this when a JavaScript workflow runner is not available for `.claude/workflows/diff-review.js`.

Review the current diff in four independent passes, then refute each finding against the actual code
before reporting it:

1. **Correctness:** async ordering, Dexie transaction scope, null handling, sort/order bugs, stale
   React state, and double-submit risks.
2. **Back-compat:** IndexedDB upgrades, legacy database migration, JSON backup/restore versions,
   deterministic export ordering, and parent/child link validation.
3. **Invariants:** logged sets as source of truth, kg internal, 14-group taxonomy, pure engines with
   centralized tunables, and no out-of-scope media/cloud/social features.
4. **Tests/UX:** tests cover empty input, old files, malformed files, orphan links, clamping, and the
   visible user flow without relying on manual checks.

For every candidate issue, name the file, concrete failure scenario, severity, and fix. Drop anything
that cannot be reproduced or defended from the code.
