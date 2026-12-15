<#
.SYNOPSIS
  Seeds the CBC job's (job 7) STT glossary with its verified people and system names. Changes nothing by default.

.DESCRIPTION
  Show (the default): copies the live Sanas database (plus its -wal/-shm) to a temp folder and lists, from the COPY
  only, which terms would be added and which are already present. Sanas may be running during a show run.
  -Apply: refuses while Sanas.exe, or any electron/node process whose command line mentions sanas, runs (checked
  again once the lock is held). The seeder then takes an EXCLUSIVE SQLite lock on the live DB, holds it on one
  connection through a timestamped backup next to the DB (db + -wal/-shm), the insert of only the missing terms
  and the read-back, and commits. A Sanas started mid-apply gets SQLITE_BUSY. A refusal writes nothing.
  Job 7 must be named "CBC"; its name and every other job column are never written. Terms are colleagues and
  systems only (no plan-member names or PHI); the list lives in seed-job7-glossary.cjs. Re-running is a no-op.
  Runs from any directory. Logs to <repo>\.tmp\owner-runs\. Ends OK/FAILED.
  Exit codes: 0 done, 1 a prerequisite is missing or refused, 2 the step failed.

.PARAMETER DryRun
  Print what would happen (paths, mode) without copying or reading the database.
.PARAMETER DbPath
  Live database path (default: the real Sanas data folder via the UNC admin share).
.PARAMETER Apply
  Write the missing terms to the live database (see DESCRIPTION for the guards). Without it nothing is written there.
#>
[CmdletBinding()]
param(
  [switch]$DryRun,
  [string]$DbPath = '//localhost/C$/Users/dirty/AppData/Roaming/sanas/sanas.db',
  [switch]$Apply
)
Set-StrictMode -Version 2.0
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../rehearsal/owner-run.ps1')
Initialize-OwnerRun 'seed-job7-glossary'
$mode = if ($Apply) { 'APPLY' } else { 'show only' }
Write-Log "Job 7 glossary seed ($mode$(if ($DryRun) { ', dry run' })). Repo: $script:RepoRoot"

$electron = Join-Path $script:RepoRoot 'node_modules/electron/dist/electron.exe'
$seeder = Join-Path $PSScriptRoot 'seed-job7-glossary.cjs'
if (-not (Test-Path -LiteralPath $electron)) { Complete-OwnerRun 1 "Electron not found at $electron (run npm install)." }
if (-not (Test-Path -LiteralPath $DbPath)) { Complete-OwnerRun 1 "Database not found: $DbPath" }
if ($Apply -and (Get-Process -Name 'Sanas' -ErrorAction SilentlyContinue)) { Complete-OwnerRun 1 'Sanas is running; close it before -Apply.' }
if ($DryRun) {
  if ($Apply) { Write-Log "DRY RUN: would back up $DbPath (+wal/shm) next to it, then add the missing job 7 glossary terms and read them back." }
  else { Write-Log "DRY RUN: would copy $DbPath (+wal/shm) to a temp folder and list the job 7 glossary terms to add, from the copy." }
  Complete-OwnerRun 0
}

function Invoke-Seeder([string]$SeedMode, [string]$Path, [string]$BackupBase = '') {
  $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  $seedArgs = @($seeder, $SeedMode, $Path); if ($BackupBase) { $seedArgs += $BackupBase }
  $lines = & $electron @seedArgs 2>&1 | ForEach-Object { [string]$_ }
  $code = $LASTEXITCODE; $ErrorActionPreference = $prev
  $lines | ForEach-Object { Write-Log $_ }
  return $code
}

$env:ELECTRON_RUN_AS_NODE = '1'
$tmp = $null
try {
  if ($Apply) {
    $stamp = Get-Date -Format 'yyyy-MM-dd-HHmmss'
    $backup = "$DbPath.bak-$stamp-before-job7-glossary"
    Write-Log "Backup (taken by the seeder while it holds the exclusive lock): $backup"
    $code = Invoke-Seeder 'apply' $DbPath $backup
    if ($code -ne 0) { Complete-OwnerRun 2 "apply failed or refused (exit $code); nothing was written. A backup may exist at $backup." }
  } else {
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('sanas-glossary-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    foreach ($suffix in '', '-wal', '-shm') {
      if (Test-Path -LiteralPath ($DbPath + $suffix)) { Copy-Item -LiteralPath ($DbPath + $suffix) -Destination (Join-Path $tmp ('copy.db' + $suffix)) }
    }
    $code = Invoke-Seeder 'show' (Join-Path $tmp 'copy.db')
    if ($code -ne 0) { Complete-OwnerRun 2 "show failed (exit $code)." }
    Write-Log 'Nothing was written. Re-run with -Apply (Sanas closed) to add the terms.'
  }
} finally {
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  if ($tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
Complete-OwnerRun 0
