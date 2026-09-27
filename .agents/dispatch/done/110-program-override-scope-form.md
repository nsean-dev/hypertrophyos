---
tier: codex
attempts: 0
---

# Task: Replace program-day override prompts with a validated phone-first form

## Context
Read `AGENTS.md` and `Technical-Design-Document.md` first. Then read
`Competitive-Objectives-Feature-List.md` sections "Structured Programs and Templates" and
"Immediate Product Objective Order" item 8, `Programs-Spec.md`, `Design-Language-Spec.md`, and the
current override flow in `app/src/features/plan/PlanScreen.tsx`.

## Goal
Replace only the raw `window.prompt` chain used to create a program-day override with an accessible,
validated inline form or dialog. Keep the existing persistence operation and override precedence
semantics unchanged.

## File ownership
- `app/src/features/plan/PlanScreen.tsx`
- New `app/src/features/plan/ProgramDayOverrideCreateForm.tsx`
- New focused component test for the form
- `PROGRESS.md`

Do not edit Dexie schema, backup code, engine math, or unrelated program editing flows.

## Acceptance criteria
- "Add Override" opens the new form without calling `window.prompt`.
- Default name is human-readable and based on the program-day name, not an internal template id.
- Scope choices are exactly `cycle`, `future_cycles`, and `whole_program`, with plain-language
  consequences shown to the user.
- Cycle inputs display human cycle numbers `1..program.cycleCount` and convert to zero-based indices
  only for the existing `createProgramDayOverride` input.
- Validate required name, integer/bounded cycles, and start <= end. Invalid input writes nothing and
  shows an accessible inline error.
- `cycle` submits an inclusive end index; `future_cycles` submits `endCycleIndex: null`;
  `whole_program` submits `startCycleIndex: 0`, `endCycleIndex: null`, and the exact scope value
  `whole_program`.
- Cancel writes nothing. Async submit is double-tap guarded and exposes a busy state.
- Component tests cover all three payloads, 1-based-to-0-based conversion, bounds/order errors,
  cancel, and duplicate-submit protection.
- Preserve existing override list/delete behavior and Design Language tokens.

## Required gates
```bash
npm --prefix app run test -- ProgramDayOverrideCreateForm --run
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Append a newest-first dated entry to `PROGRESS.md`, then commit as
`P4: replace program override prompts with validated form`.

---
2026-07-10T03:50:17Z | completed by codex-a, committed on behalf @ a5fcbfa4d
