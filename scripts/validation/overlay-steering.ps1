<#
.SYNOPSIS
Measure overlay steering (validation B and C, plus the A workflow) on the INSTALLED Sanas app in a real meeting.
.DESCRIPTION
Dry run by default: finds the installed app, prints the plan and exits OK without touching anything.
With -Run it stops any running installed Sanas, relaunches it with a loopback-only debug port, attaches to the
overlay, prompts you to start a real meeting, drives 1 warm-up + 3 steering submissions through the real UI,
then Clear, a 120 s expiry and a new-meeting check. At the end it stops the debug instance and relaunches Sanas
normally. Exit 0 = PASS (live advice relevance still needs your review), 2 = FAIL, 3 = INCOMPLETE (a leg skipped or unobserved), 1 = error. Results (JSON + markdown + overlay screenshots) are written under .tmp/owner-runs/overlay-steering-<stamp>/.
Only timings, lengths and your own steer text are logged; screenshots show overlay content and stay on this PC.
Requires a real meeting with your normal keys (provider charges apply). Never touches other apps.
.PARAMETER Run
Execute the measurement. Without it the script is a dry run.
.PARAMETER DryRun
Explicit dry run (the default).
.PARAMETER SkipExpiry
Skip the 120 s expiry check (saves about 2.5 minutes). The run then ends INCOMPLETE (exit 3), never PASS.
.PARAMETER SkipNewMeeting
Skip the stop-and-start-a-new-meeting check. The run then ends INCOMPLETE (exit 3), never PASS.
.PARAMETER SteerText
The steering message to send. Default is the owner's own wording.
.PARAMETER Port
Loopback debug port (default 9333).
.PARAMETER AppPath
Installed Sanas.exe, when it is not in the default per-user install location.
.EXAMPLE
powershell -File C:\Users\dirty\projects\sanas\scripts\validation\overlay-steering.ps1 -Run
#>
[CmdletBinding()]
param(
  [switch]$Run, [switch]$DryRun, [switch]$SkipExpiry, [switch]$SkipNewMeeting,
  [string]$SteerText = 'hey conversation shifting I need to be more proactive what do I say',
  [int]$Port = 9333, [string]$AppPath
)
$ErrorActionPreference = 'Stop'
# REAL-PROFILE: deliberately drives the owner's installed app on the real profile in a real meeting (a packaged build cannot be redirected).
. (Join-Path $PSScriptRoot '../rehearsal/owner-run.ps1')
Initialize-OwnerRun 'overlay-steering'

function Find-InstalledSanas([string]$Override) {
  $candidates = @()
  if ($Override) { $candidates += $Override }
  if ($env:LOCALAPPDATA) { $candidates += (Join-Path $env:LOCALAPPDATA 'Programs\Sanas\Sanas.exe') }
  foreach ($hive in 'HKCU:', 'HKLM:') {
    $key = Get-ItemProperty "$hive\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue |
      Where-Object { $_.DisplayName -eq 'Sanas' -and $_.InstallLocation }
    foreach ($k in $key) { $candidates += (Join-Path $k.InstallLocation 'Sanas.exe') }
  }
  foreach ($c in $candidates) {
    if ($c -and (Test-Path -LiteralPath $c)) {
      $full = (Resolve-Path -LiteralPath $c).Path
      if ($full.StartsWith($script:RepoRoot, [StringComparison]::OrdinalIgnoreCase)) { continue }  # never a dev build
      return $full
    }
  }
  return $null
}

function Get-InstalledProcesses([string]$Exe) {
  @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path -ieq $Exe })
}

function Stop-InstalledSanas([string]$Exe) {
  $procs = Get-InstalledProcesses $Exe
  if (-not $procs.Count) { return }
  Write-Log "Stopping $($procs.Count) installed Sanas process(es)."
  $procs | Stop-Process -Force -ErrorAction SilentlyContinue
  $deadline = (Get-Date).AddSeconds(15)
  while ((Get-InstalledProcesses $Exe).Count -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 300 }
  if ((Get-InstalledProcesses $Exe).Count) { throw 'Installed Sanas did not exit.' }
}

$wasRunning = $false
$exe = $null
$launched = $false
$exitCode = 0
$reason = $null
try {
  $exe = Find-InstalledSanas $AppPath
  if (-not $exe) { throw 'Installed Sanas not found (looked in %LOCALAPPDATA%\Programs\Sanas and the uninstall registry). Pass -AppPath.' }
  $version = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
  $node = Find-Tool 'node'
  if (-not $node) { throw 'node is not on PATH.' }
  $running = Get-InstalledProcesses $exe
  $probe = Join-Path $PSScriptRoot 'overlay-steering-probe.mjs'
  $outDir = Join-Path $script:RepoRoot ('.tmp/owner-runs/overlay-steering-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))

  Write-Log "Installed app: $exe (version $version)"
  Write-Log "Plan: stop installed Sanas if running ($($running.Count) process(es) now - an active meeting would be lost), relaunch with --remote-debugging-port=$Port on 127.0.0.1,"
  Write-Log '      wait for you to start a real meeting, run 1 warm-up + 3 steering submissions, Clear, 120 s expiry (unless -SkipExpiry),'
  Write-Log '      new-meeting check (unless -SkipNewMeeting), then stop the debug instance and relaunch Sanas normally.'
  Write-Log "Steer text: $SteerText"
  Write-Log "Results folder: $outDir"
  if (-not $Run) { $reason = 'Dry run: nothing launched, stopped or measured. Re-run with -Run during a real meeting.' }
  else {
  $wasRunning = [bool]$running.Count
  Stop-InstalledSanas $exe
  Start-Process -FilePath $exe -ArgumentList "--remote-debugging-port=$Port", '--remote-debugging-address=127.0.0.1' | Out-Null
  $launched = $true
  Write-Log 'Sanas relaunched with the debug port.'

  $probeArgs = @($probe, "--port=$Port", "--out=$outDir", "--steer=$SteerText", "--app-version=$version")
  if ($SkipExpiry) { $probeArgs += '--skip-expiry' }
  if ($SkipNewMeeting) { $probeArgs += '--skip-new-meeting' }
  $code = Invoke-Native $node $probeArgs $script:RepoRoot
  if ($code -eq 2) { $exitCode = 2; $reason = "FAIL: measured, but a leg failed. Read $outDir\results.md" }
  elseif ($code -eq 3) { $exitCode = 3; $reason = "INCOMPLETE: a leg was skipped or its evidence missing, so this is not a PASS. Read $outDir\results.md" }
  elseif ($code -ne 0) { throw 'The measurement did not complete.' }
  else { Write-Log "PASS on every automated leg. Live relevance of the advice needs your review of the screenshots. Results: $outDir\results.md" }
  }
} catch {
  Write-Log ('Operation failed: ' + $_.Exception.Message)
  $exitCode = 1
} finally {
  if ($launched) {
    try {
      Stop-InstalledSanas $exe
      if ($wasRunning) { Start-Process -FilePath $exe | Out-Null; Write-Log 'Sanas relaunched normally (debug port closed).' }
      else { Write-Log 'Debug instance stopped (Sanas was not running before).' }
    } catch { Write-Log ('Cleanup problem: ' + $_.Exception.Message) }
  }
}
Complete-OwnerRun $exitCode $reason
