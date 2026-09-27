---
tier: codex
attempts: 0
---

# Task: Add a private-by-default workout report preview

## Context
Read `AGENTS.md` and `Technical-Design-Document.md` first. Then read
`Competitive-Objectives-Feature-List.md` sections "Active Workout Logging" and "Immediate Product
Objective Order" item 10, `Feature-Inventory.md` workout-report notes, `Design-Language-Spec.md`,
`app/src/lib/workoutReport.ts`, and the current actions in
`app/src/features/history/WorkoutDetail.tsx`.

## Goal
Add an accessible preview for the existing deterministic text workout report before the existing
copy, text-download, and native-share actions. The preview must make clear that opening it sends
nothing off-device. This is a preview foundation only, not image export.

## File ownership
- `app/src/features/history/WorkoutDetail.tsx`
- New `app/src/features/history/WorkoutReportPreview.tsx`
- New focused component test for the preview
- `PROGRESS.md`

Do not add dependencies or edit database, backup, engines, or report-format logic.

## Acceptance criteria
- A Preview action opens a phone-friendly accessible dialog/panel containing exactly the current
  `buildWorkoutReport` text in a readable, selectable, preformatted region.
- Preview copy explicitly says the report remains private/on this device until the user chooses an
  action.
- Opening or closing the preview does not call clipboard, download, or native share APIs.
- Existing Copy, Download, and Share actions remain available from the preview via passed callbacks,
  with their existing status/error behavior preserved.
- Close button, Escape, and backdrop close work; focus enters the dialog and returns to the opener.
- Long report text scrolls within a mobile-height viewport without pushing controls off-screen.
- Tests cover exact content, no-side-effect open, action callbacks/status rendering, close paths,
  and focus restoration.
- Do not claim or implement PNG/SVG/image export in this slice.

## Required gates
```bash
npm --prefix app run test -- WorkoutReportPreview --run
npm --prefix app run lint
npm --prefix app run test
npm --prefix app run build
git diff --check
```

## On success
Append a newest-first dated entry to `PROGRESS.md`, then commit as
`P4: add private workout report preview`.

---
2026-07-10T04:20:56Z | completed by codex-b, committed on behalf @ 92608e5e1
