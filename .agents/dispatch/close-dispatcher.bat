@echo off
rem Optional graceful drain helper for the HypertrophyOS dispatcher.
rem Closing its Windows Terminal window/tab with X is safe at any time: active
rem work is recovered and requeued automatically on the next start.
rem This helper pauses new work, waits for the current task to finish, and then
rem leaves the dispatcher stopped for a clean handoff.
set WREPO=/mnt/c/Users/dohhi/Claude/Projects/HypertrophyOS

wsl bash -lc "cd '%WREPO%' && bash .agents/dispatch/admin.sh close"

echo.
echo The graceful drain is complete. You may close the dispatcher window/tabs,
echo or simply use X at any time in the future. This window will stay open -
echo press any key to close it.
pause >nul
