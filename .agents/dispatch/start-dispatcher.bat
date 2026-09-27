@echo off
rem HypertrophyOS dispatcher launcher: one Windows Terminal window, three X-safe tabs.
set REPO=C:\Users\dohhi\Claude\Projects\HypertrophyOS
set WREPO=/mnt/c/Users/dohhi/Claude/Projects/HypertrophyOS

rem --suppressApplicationTitle keeps these names fixed - without it, bash/wsl
rem often overwrites the tab title from its own prompt after the first command.
wt --title "HypertrophyOS Dispatcher (X-safe)" --suppressApplicationTitle powershell -ExecutionPolicy Bypass -File "%REPO%\.agents\dispatch\dispatch.ps1" ^
 ; new-tab --title "Admin (X-safe)" --suppressApplicationTitle wsl bash "%WREPO%/.agents/dispatch/admin-watch.sh" ^
 ; new-tab --title "Shell" --suppressApplicationTitle wsl --cd "%WREPO%"
