---
tier: codex
attempts: 0
commit_paths:
  - app/src/features/body/BodyMap.test.tsx
---

# Task: Add focused tests for BodyMap

## Context

Read CLAUDE.md, app/src/features/body/BodyMap.tsx, and the existing body tests before editing.
This is a test-only task. Add app/src/features/body/BodyMap.test.tsx.

## Goal

Cover the current component behavior:

- both Front and Back SVG figures render with their accessible labels;
- recovery values map to the data-muscle rectangles and produce the expected red/green
  HSL endpoints;
- a muscle group absent from the recovery input uses the component's fresh/default color.

Use the actual MuscleRecoveryState shape from app/src/types.ts. Assert observable SVG
attributes and accessible roles, not implementation details outside the current component.

## Constraints

- Modify only app/src/features/body/BodyMap.test.tsx.
- Do not edit BodyMap.tsx or any other source file.
- Do not add dependencies.

## Required gate

    npm --prefix app run test -- BodyMap.test.tsx --run

Commit as: Tests: cover BodyMap recovery rendering

---
2026-08-02T05:26:12Z | completed by codex-b, committed on behalf @ b81e30cd1
