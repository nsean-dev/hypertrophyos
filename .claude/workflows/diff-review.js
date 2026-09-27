// Reusable adversarial diff-review workflow for HypertrophyOS.
//
// Reviews a change across independent lenses, then adversarially verifies every finding (refute by
// default) so only confirmed issues survive. Built for this repo's invariants (logged set is source
// of truth; kg internal; 14-group taxonomy; pure unit-tested engines; offline-first Dexie + JSON
// backup back-compat).
//
// Invoke:
//   Workflow({ name: 'diff-review', args: {
//     diffPath: 'C:/.../some.diff',                 // optional: a unified diff to anchor the review
//     changedFiles: ['app/src/db/operations.ts'],   // files the reviewers must read in full
//     contextFiles: ['app/src/types.ts'],           // extra files for grounding (optional)
//     focus: 'pay attention to the backup version guard',  // optional extra emphasis
//   }})
// Returns { confirmed: [...], dropped: [...], summary }. All inputs optional; with none, reviewers
// fall back to `git diff` via Bash.

export const meta = {
  name: 'diff-review',
  description: 'Adversarial multi-lens review of a code change; verifies each finding before reporting',
  phases: [
    { title: 'Review', detail: 'independent lenses surface candidate findings from the diff' },
    { title: 'Verify', detail: 'adversarially refute each finding; keep only confirmed ones' },
  ],
}

const a = args || {}
const diffPath = a.diffPath || null
const changedFiles = Array.isArray(a.changedFiles) ? a.changedFiles : []
const contextFiles = Array.isArray(a.contextFiles) ? a.contextFiles : []
const focus = typeof a.focus === 'string' && a.focus.trim() ? a.focus.trim() : null

const sourceInstruction = diffPath
  ? `Read the unified diff at: ${diffPath}`
  : `Run \`git diff\` (and \`git diff --cached\`) via Bash to see the change.`
const filesInstruction = [
  changedFiles.length ? `Changed files to read in full: ${changedFiles.join(', ')}` : '',
  contextFiles.length ? `Context files for grounding: ${contextFiles.join(', ')}` : '',
].filter(Boolean).join('\n')
const focusInstruction = focus ? `\nExtra emphasis from the requester: ${focus}` : ''

const FINDINGS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] },
          file: { type: 'string' },
          location: { type: 'string', description: 'function / symbol / line range' },
          issue: { type: 'string' },
          why: { type: 'string', description: 'concrete failure mode or scenario' },
          suggestedFix: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['severity', 'file', 'location', 'issue', 'why', 'suggestedFix', 'confidence'],
      },
    },
  },
  required: ['findings'],
}

const VERDICT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    isReal: { type: 'boolean' },
    severity: { type: 'string', enum: ['blocker', 'major', 'minor', 'nit'] },
    reasoning: { type: 'string' },
    recommendedFix: { type: 'string' },
  },
  required: ['isReal', 'severity', 'reasoning', 'recommendedFix'],
}

const LENSES = [
  {
    key: 'correctness',
    prompt: `Review ONLY for correctness/logic bugs: wrong async/await or transaction scoping, Dexie
"table not part of transaction" risks, off-by-one or ordering errors, null/undefined handling, lost
updates, incorrect field copies, and React state/effect bugs (stale closures, missing guards, double
submits). Flag a finding only if you can name a concrete input or sequence that triggers it.`,
  },
  {
    key: 'backcompat',
    prompt: `Review ONLY for data migration & backward-compatibility: Dexie version bumps and store
declarations, IndexedDB upgrade safety, JSON backup/restore round-trips across versions (old files
must still restore), version-acceptance logic, deterministic export ordering, and parent/child link
validation. Flag anything that could break existing user data or previously-exported backups.`,
  },
  {
    key: 'invariants',
    prompt: `Review ONLY for HypertrophyOS core-invariant violations: (1) the logged ExerciseSet is the
single source of truth — derived data must stay rebuildable and nothing may fabricate logged sets;
(2) weight stored in kg, converted only at display; (3) 14-group muscle taxonomy (primary 1.0 /
secondary 0.5); (4) engines/helpers pure + unit-tested with tunables in one config, no inline magic
numbers; (5) no exercise videos / no mandatory cloud. Flag any violation.`,
  },
  {
    key: 'tests',
    prompt: `Review ONLY the tests: do they actually assert the behavior they claim, match the repo's
pure-test conventions, and cover the edge cases this change introduces (empty input, unknown ids,
version downgrade, orphan links, blank-name coercion, idempotency)? Flag missing or weak assertions
and untested branches in the changed code.`,
  },
]

phase('Review')

const reviewed = await pipeline(
  LENSES,
  (lens) =>
    agent(
      `You are an expert reviewer for the HypertrophyOS workout app (React 19 + TypeScript + Dexie/IndexedDB, offline-first).
${sourceInstruction}
${filesInstruction}${focusInstruction}

${lens.prompt}

Be precise and grounded in the actual code — read the files, do not speculate. Return ONLY findings
in your assigned lens. An empty findings array is a valid, good answer if the change is clean.`,
      { label: `review:${lens.key}`, phase: 'Review', schema: FINDINGS_SCHEMA },
    ).then((r) => ({ lens: lens.key, findings: (r && r.findings) || [] })),
  (review) =>
    parallel(
      review.findings.map((f) => () =>
        agent(
          `Adversarially verify this code-review finding against the ACTUAL code. Default to isReal=false
unless you can confirm a concrete, triggerable failure — reject vague, stylistic, or speculative claims.
${sourceInstruction}
Files: ${[...changedFiles, ...contextFiles].join(', ') || '(use git/Read to locate)'}

FINDING (lens: ${review.lens}):
${JSON.stringify(f, null, 2)}

Confirm or refute. If real, set the severity you can defend and a concrete recommendedFix. If the code
already handles the case, set isReal=false and explain where.`,
          { label: `verify:${review.lens}:${f.file.split('/').pop()}`, phase: 'Verify', schema: VERDICT_SCHEMA },
        ).then((v) => ({ lens: review.lens, finding: f, verdict: v })),
      ),
    ),
)

const judged = reviewed.flat().filter(Boolean).filter((x) => x.verdict)
const confirmed = judged
  .filter((x) => x.verdict.isReal)
  .map((x) => ({ ...x.finding, lens: x.lens, severity: x.verdict.severity, recommendedFix: x.verdict.recommendedFix, reasoning: x.verdict.reasoning }))
const dropped = judged
  .filter((x) => !x.verdict.isReal)
  .map((x) => ({ file: x.finding.file, issue: x.finding.issue, lens: x.lens, whyDropped: x.verdict.reasoning }))

const order = { blocker: 0, major: 1, minor: 2, nit: 3 }
confirmed.sort((x, y) => (order[x.severity] ?? 9) - (order[y.severity] ?? 9))

log(`diff-review: ${confirmed.length} confirmed, ${dropped.length} refuted`)

return {
  confirmed,
  dropped,
  summary: {
    confirmedCount: confirmed.length,
    droppedCount: dropped.length,
    bySeverity: confirmed.reduce((m, f) => ({ ...m, [f.severity]: (m[f.severity] || 0) + 1 }), {}),
  },
}
