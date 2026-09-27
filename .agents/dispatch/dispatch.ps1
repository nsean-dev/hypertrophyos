# Windows wrapper: runs the dispatcher inside WSL and restarts it if it dies.
# Usage: powershell -ExecutionPolicy Bypass -File .agents\dispatch\dispatch.ps1
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$wslPath = (wsl wslpath -a ($repo.Path -replace '\\','/')).Trim()
if ([string]::IsNullOrWhiteSpace($wslPath)) { throw "Could not convert the repository path to WSL format." }

$dispatchDir = Join-Path $repo.Path ".agents\dispatch"
$pausePath = Join-Path $dispatchDir "PAUSE"
$logPaths = @(
    (Join-Path $dispatchDir "dispatch.log"),
    (Join-Path $dispatchDir "current-task.log"),
    (Join-Path $dispatchDir "gates.log")
)
$pollSeconds = 15
$staleMinutes = 45
$restartDelaySeconds = 60

function Stop-LinuxDispatcher {
    param([string]$LinuxPidPath)

    # wsl.exe is only the Windows client. Stop the dispatcher process group
    # inside WSL first so codex/npm children cannot retain the flock and make
    # the next visible restart exit with code 3.
    $stopScript = @"
pid_file='$LinuxPidPath'
if [ -r "`$pid_file" ]; then
  read -r pid pgid < "`$pid_file"
  pgid="`$pgid"
  [ -n "`$pgid" ] || pgid="`$pid"
  case "`$pid:`$pgid" in
    ''|*[!0-9:]*) exit 0 ;;
  esac
  kill -TERM -- "-`$pgid" 2>/dev/null || kill -TERM "`$pid" 2>/dev/null || true
  sleep 5
  kill -KILL -- "-`$pgid" 2>/dev/null || kill -KILL "`$pid" 2>/dev/null || true
fi
"@
    & wsl.exe bash -lc $stopScript | Out-Host
}

while ($true) {
    Write-Host "[dispatch.ps1] starting dispatcher in WSL ($wslPath)"
    Write-Host "[dispatch.ps1] X-close is safe; an in-flight task is recovered and requeued on the next start."
    $child = Start-Process -FilePath "wsl.exe" `
        -ArgumentList @("bash", "$wslPath/.agents/dispatch/dispatch.sh") `
        -NoNewWindow -PassThru
    $staleRestart = $false
    $runStartedAt = [DateTime]::UtcNow
    $wasPaused = Test-Path -LiteralPath $pausePath
    $pauseAnnounced = $false

    while (-not $child.HasExited) {
        $child.Refresh()
        if ($child.HasExited) { break }

        $paused = Test-Path -LiteralPath $pausePath
        if ($paused) {
            $wasPaused = $true
            if (-not $pauseAnnounced) {
                Write-Host "[dispatch.ps1] PAUSE is present; stale watchdog is suspended until resume."
                $pauseAnnounced = $true
            }
        } else {
            if ($wasPaused) {
                # Do not compare a resumed run against timestamps from a long
                # intentional pause.
                $runStartedAt = [DateTime]::UtcNow
                $wasPaused = $false
            }
            $pauseAnnounced = $false
            $freshest = Get-Item -LiteralPath $logPaths -ErrorAction SilentlyContinue |
                Sort-Object LastWriteTimeUtc -Descending |
                Select-Object -First 1
            # Existing log files are often older than the new WSL launch. A
            # fresh run gets the full stale window before it can be restarted.
            $lastProgressAt = $runStartedAt
            if ($null -ne $freshest -and $freshest.LastWriteTimeUtc -gt $lastProgressAt) {
                $lastProgressAt = $freshest.LastWriteTimeUtc
            }
            $age = ([DateTime]::UtcNow - $lastProgressAt).TotalMinutes
            if ($age -gt $staleMinutes) {
                Write-Host "[dispatch.ps1] no dispatcher progress for $([int]$age)m; stopping stale WSL run so it can restart."
                Stop-LinuxDispatcher -LinuxPidPath "$wslPath/.agents/dispatch/dispatcher.pid"
                $child.Refresh()
                if (-not $child.HasExited) {
                    Stop-Process -Id $child.Id -Force -ErrorAction SilentlyContinue
                }
                $staleRestart = $true
                break
            }
        }
        Start-Sleep -Seconds $pollSeconds
        $child.Refresh()
    }

    $child.Refresh()
    if (-not $child.HasExited) { [void]$child.WaitForExit(15000) }
    $child.Refresh()
    if (-not $child.HasExited) {
        Stop-Process -Id $child.Id -Force -ErrorAction SilentlyContinue
        [void]$child.WaitForExit(5000)
    }
    $exitCode = $child.ExitCode
    if ($exitCode -eq 3) { Write-Host "[dispatch.ps1] another dispatcher is already running - exiting."; break }
    if (Test-Path -LiteralPath $pausePath) {
        Write-Host "[dispatch.ps1] dispatcher exited while PAUSE was present (code $exitCode); leaving it stopped."
        break
    }
    if ($staleRestart) {
        Write-Host "[dispatch.ps1] stale run stopped; restarting in $restartDelaySeconds seconds."
    } elseif (@(129, 130, 143) -contains $exitCode) {
        Write-Host "[dispatch.ps1] dispatcher stopped by terminal/window close (code $exitCode); active work will be recovered on the next start."
        break
    } else {
        Write-Host "[dispatch.ps1] dispatcher exited (code $exitCode); restarting in $restartDelaySeconds seconds."
    }
    Start-Sleep -Seconds $restartDelaySeconds
}
