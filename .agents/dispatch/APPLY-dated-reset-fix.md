# Pending fix: parse_reset_minutes cannot read a DATE-qualified reset window

**Apply this only while the dispatcher is STOPPED.** `dispatch.sh` is read by bash incrementally by
byte offset, so editing it while it runs shifts every offset after the edit and can make the
interpreter execute a garbage fragment when its main loop finally exits.

## The defect

`parse_reset_minutes()` handles a time-only reset (`"...try again at 6:27 AM."`) but not one that
carries a date. Observed live 2026-08-18, codex-b:

    ERROR: You've hit your usage limit. Upgrade to Plus to continue using Codex,
    or try again at Sep 10th, 2026 9:25 PM.

The existing regex needs digits immediately after `"try again at "`, so this falls through to
`cooldownMinutesDefault` (300m). The account is then retried every 5 hours for **three weeks**,
each attempt burning a queue->active->fail->requeue cycle.

Measured against the real log: correct answer is **33,921 minutes (~23.5 days)**, not 300.

## To apply

1. Stop the dispatcher (from WSL, not Git Bash - the PID namespaces differ and a Git Bash `kill`
   silently does nothing):

       wsl bash -lc 'kill $(pgrep -f "bash .*dispatch\.sh" | head -1)'

2. Insert the contents of `dated-reset.patch.sh` into `parse_reset_minutes()` in `dispatch.sh`,
   immediately BEFORE the line:

       # "try again in 7h30m" / "in 7h 30m" / "in 7 hours 30 minutes" / "in 45 minutes"

   It must go before the time-only branch so a dated reset is never read as a same-day one.

3. `bash -n dispatch.sh` to check syntax, then restart.

## Verified behaviour of the patch

| input | result |
| --- | --- |
| `try again at Sep 10th, 2026 9:25 PM` | 33921 min |
| `try again at Sep 10, 2026 9:25 PM` (no ordinal) | 33921 min |
| `try again at September 10th, 2026 9:25 PM` | 33921 min |
| `try again at 6:27 AM` (time-only) | no match - falls to the existing branch, unchanged |
| `try again at Jan 1st, 2020 9:25 PM` (past) | no match - will not yield 0 |
