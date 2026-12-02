<#
.SYNOPSIS
  Shows the owner-reviewable cleanup of the Constellation (job 3) always-on Notes and Talking points. Changes nothing by default.

.DESCRIPTION
  Copies the live Sanas database (plus its -wal/-shm) to a temp folder, reads job 3 from the COPY only and writes
  <repo>\.tmp\a2\notes-cleanup-diff.md (exact before/after) and <repo>\.tmp\a2\notes-archive.md (exact removed text).
  The live file is never opened or written unless -Apply is passed. Sanas may be running during a show run.
  Rule: Notes shrink to a few lines of durable job background (deck-specific prose, code maps, slide pointers and
  hedge lines go); Talking points that steer to writeback/AS9 regardless of topic are removed.
  -Apply additionally needs -ConfirmSanasClosed, refuses while Sanas.exe runs, refuses if job 3 changed since the
  last show run, takes a timestamped backup next to the live DB first, and only then updates job 3.
  Runs from any directory. Logs to <repo>\.tmp\owner-runs\. Ends OK/FAILED.
  Exit codes: 0 done, 1 a prerequisite is missing or refused, 2 the step failed.

.PARAMETER DryRun
  Print what would happen (paths, mode) without copying or reading the database.
.PARAMETER DbPath
  Live database path (default: the real Sanas data folder via the UNC admin share).
.PARAMETER Apply
  Write the cleanup to the live database (see DESCRIPTION for the guards). Without it nothing is ever written there.
.PARAMETER ConfirmSanasClosed
  Required with -Apply: the owner states Sanas is closed.
#>
[CmdletBinding()]
param(
  [switch]$DryRun,
  [string]$DbPath = '//localhost/C$/Users/dirty/AppData/Roaming/sanas/sanas.db',
  [switch]$Apply,
  [switch]$ConfirmSanasClosed
)
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../rehearsal/owner-run.ps1')
Initialize-OwnerRun 'constellation-notes-cleanup'
$mode = if ($Apply) { 'APPLY' } else { 'show only' }
Write-Log "Constellation notes cleanup ($mode$(if ($DryRun) { ', dry run' })). Repo: $script:RepoRoot"

$electron = Join-Path $script:RepoRoot 'node_modules/electron/dist/electron.exe'
$reader = Join-Path $PSScriptRoot 'constellation-notes-cleanup.cjs'
$outDir = Join-Path $script:RepoRoot '.tmp/a2'
if (-not (Test-Path -LiteralPath $electron)) { Complete-OwnerRun 1 "Electron not found at $electron (run npm install)." }
if (-not (Test-Path -LiteralPath $DbPath)) { Complete-OwnerRun 1 "Database not found: $DbPath" }
if ($Apply -and -not $ConfirmSanasClosed) { Complete-OwnerRun 1 '-Apply needs -ConfirmSanasClosed.' }
if ($Apply -and (Get-Process -Name 'Sanas' -ErrorAction SilentlyContinue)) { Complete-OwnerRun 1 'Sanas is running; close it before -Apply.' }
if ($DryRun) {
  Write-Log "DRY RUN: would copy $DbPath (+wal/shm) to a temp folder, read job 3 from the copy, write $outDir\notes-cleanup-diff.md and notes-archive.md."
  if ($Apply) { Write-Log 'DRY RUN: would back up the live DB, then update job 3.' }
  Complete-OwnerRun 0
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ('sanas-a2-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  foreach ($suffix in '', '-wal', '-shm') {
    if (Test-Path -LiteralPath ($DbPath + $suffix)) { Copy-Item -LiteralPath ($DbPath + $suffix) -Destination (Join-Path $tmp ('copy.db' + $suffix)) }
  }
  $env:ELECTRON_RUN_AS_NODE = '1'
  $lines = @()
  $copy = Join-Path $tmp 'copy.db'
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $lines = & $electron $reader show $copy $outDir 2>&1 | ForEach-Object { [string]$_ }
  $code = $LASTEXITCODE; $ErrorActionPreference = $prev
  $lines | ForEach-Object { Write-Log $_ }
  if ($code -ne 0) { Complete-OwnerRun 2 "reader failed (exit $code)." }

  if ($Apply) {
    $hash = ($lines | Where-Object { $_ -like 'before-hash=*' } | Select-Object -First 1) -replace '^before-hash=', ''
    $stamp = Get-Date -Format 'yyyy-MM-dd-HHmmss'
    $backup = "$DbPath.bak-$stamp-before-notes-cleanup"
    foreach ($suffix in '', '-wal', '-shm') {
      if (Test-Path -LiteralPath ($DbPath + $suffix)) { Copy-Item -LiteralPath ($DbPath + $suffix) -Destination ($backup + $suffix) }
    }
    Write-Log "Backup: $backup"
    $lines = & $electron $reader apply $DbPath $outDir $hash 2>&1 | ForEach-Object { [string]$_ }
    $code = $LASTEXITCODE
    $lines | ForEach-Object { Write-Log $_ }
    if ($code -ne 0) { Complete-OwnerRun 2 "apply failed (exit $code); the backup is at $backup." }
  } else {
    Write-Log 'Nothing was applied. Review .tmp/a2/notes-cleanup-diff.md.'
  }
} finally {
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
Complete-OwnerRun 0
