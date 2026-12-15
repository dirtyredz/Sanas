<#
.SYNOPSIS
Compare answer speed in the installed Sanas app's latest real meeting with the meeting 83 baseline (read-only).
.DESCRIPTION
Copies the real profile's sanas.db (+ -wal/-shm) to ONE scratch folder <repo>\.tmp\answer-speed\<stamp>\ (main logs only once a meeting qualifies; deleted on exit) and reads only
the copies; never writes the profile and never launches Sanas. Picks the newest ENDED meeting that started after the
v0.1.30 install (12:20 PM CT 2026-12-15; the DB stores UTC, default 2026-12-15 18:20:00), takes its "[sanas] latency"
records, and compares median/p90 ask-to-first-readable of manual answers (per request kind and pooled), the chat
first-text-to-readable median (> 2 s means conditional slice C is needed) and token usage with the meeting 83 baseline
recomputed from the same logs (reported 6.7 s; recompute 6.153 s). Verdict: PASS (pooled median below baseline, no manual
error/timeout), FAIL, or INCONCLUSIVE (fewer than 5 manual samples). Report: <repo>\.tmp\answer-speed\answer-speed-installed.md.
Exit codes: 0 PASS or INCONCLUSIVE report produced, 2 FAIL verdict, 1 error or no eligible meeting. Needs Node 22+ (node:sqlite).
.PARAMETER DryRun
Copy the profile and print what would be measured (meetings found, baseline recompute); no report written.
.PARAMETER WaitForMeetingEnd
Poll every 30 s for an ended meeting after the install, then report. Use as a background job.
.PARAMETER TimeoutMinutes
Hard limit for -WaitForMeetingEnd (default 240). Exits 1 on timeout.
.PARAMETER Pool
Pool every ended meeting after the install instead of only the newest.
.PARAMETER ProfileDir
Real Sanas profile folder (default the real path through the MSIX shadow-proof UNC share).
.PARAMETER InstallUtc
Install cutoff as the DB's UTC text, 'yyyy-MM-dd HH:mm:ss'.
.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\dirty\projects\sanas\scripts\validation\answer-speed-compare.ps1 -DryRun
.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File C:\Users\dirty\projects\sanas\scripts\validation\answer-speed-compare.ps1 -WaitForMeetingEnd -TimeoutMinutes 480
#>
[CmdletBinding()]
param(
  [switch]$DryRun, [switch]$WaitForMeetingEnd, [int]$TimeoutMinutes = 240, [switch]$Pool,
  [string]$ProfileDir = '\\localhost\C$\Users\dirty\AppData\Roaming\sanas',
  [string]$InstallUtc = '2026-12-15 18:20:00'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../rehearsal/owner-run.ps1')
Initialize-OwnerRun 'answer-speed-compare'
try {
  $node = Find-Tool 'node.exe'
  if (-not $node) { throw 'node.exe was not found on PATH.' }
  $arguments = @((Join-Path $PSScriptRoot 'answer-speed-compare.mjs'), '--profile', $ProfileDir, '--install-utc', $InstallUtc)
  if ($DryRun) { $arguments += '--dry-run' }
  if ($WaitForMeetingEnd) { $arguments += @('--wait', "$TimeoutMinutes") }
  if ($Pool) { $arguments += '--pool' }
  $code = Invoke-Native $node $arguments $script:RepoRoot
  Complete-OwnerRun $code
} catch { Complete-OwnerRun 1 $_.Exception.Message }
