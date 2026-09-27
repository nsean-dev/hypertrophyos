---
description: Implement the next unbuilt feature/phase from the design docs, spec-first.
---

Read `PROGRESS.md` to see what's done and what's next, then implement the next item in build-phase order (P1 → P4 per `MVP-Prioritization.md`).

Follow the `spec-driven-build` skill:
1. Open `Technical-Design-Document.md` and the companion doc for this feature.
2. Match the schema field names, units (kg internal), and 14-group taxonomy exactly.
3. Keep engines pure with a single config object; no inline magic numbers.
4. Write unit tests, using the worked examples in the spec docs as fixtures.
5. Update `PROGRESS.md` with what you completed and what's next.
6. Commit in small, focused commits referencing the phase/feature.

If $ARGUMENTS is provided, implement that specific feature instead of the next one in order.

Before writing code, briefly state which spec section you're implementing and the key fields/contract you'll match, so it can be checked against the design.
