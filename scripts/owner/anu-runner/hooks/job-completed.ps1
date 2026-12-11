<#
.SYNOPSIS
  Runner job-completed hook: stops processes left behind by the job, empties the temp dir and prunes stale caches.
.DESCRIPTION
  Only processes whose executable lives under this runner's own C:\Tools\sanas-ci are stopped (stray node/npm
  processes), so other projects' processes on the shared ANU box are never
  touched. Retention keeps G: from filling: the static temp dir (<ciRoot>\t) is emptied after every job, and files
  in cache\npm, cache\electron and cache\electron-builder that were neither read nor written for 30 days are
  deleted (then empty folders). cache\runs (the run store) is owned by scripts/ci/run-store.mjs and never pruned here.
  Status goes to the job console only; nothing is logged to disk. Never fails the job.
#>
$ErrorActionPreference = 'Continue'
$ciRoot = if ($env:SANAS_CI_ROOT) { $env:SANAS_CI_ROOT } else { 'G:\sanas-ci' }
$toolsRoot = if ($env:SANAS_TOOLS_ROOT) { $env:SANAS_TOOLS_ROOT } else { 'C:\Tools\sanas-ci' }
$cacheMaxAgeDays = 30

$stopped = 0
foreach ($p in Get-CimInstance Win32_Process) {
  if ($p.ExecutablePath -and $p.ExecutablePath.StartsWith($toolsRoot + '\', [StringComparison]::OrdinalIgnoreCase)) {
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
    $stopped++
  }
}
Write-Host ('job-completed: stopped {0} process(es) under {1}' -f $stopped, $toolsRoot)

$tmp = Join-Path $ciRoot 't'
if (Test-Path -LiteralPath $tmp) {
  Get-ChildItem -LiteralPath $tmp -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "job-completed: temp dir $tmp emptied"
}

$cutoff = (Get-Date).AddDays(-$cacheMaxAgeDays)
$pruned = 0
foreach ($name in 'npm', 'electron', 'electron-builder') {
  $root = Join-Path (Join-Path $ciRoot 'cache') $name
  if (-not (Test-Path -LiteralPath $root)) { continue }
  foreach ($f in Get-ChildItem -LiteralPath $root -Recurse -File -Force -ErrorAction SilentlyContinue) {
    if ($f.LastAccessTime -lt $cutoff -and $f.LastWriteTime -lt $cutoff) {
      Remove-Item -LiteralPath $f.FullName -Force -ErrorAction SilentlyContinue
      if (-not (Test-Path -LiteralPath $f.FullName)) { $pruned++ }
    }
  }
  foreach ($d in Get-ChildItem -LiteralPath $root -Recurse -Directory -Force -ErrorAction SilentlyContinue | Sort-Object { $_.FullName.Length } -Descending) {
    if (-not (Get-ChildItem -LiteralPath $d.FullName -Force -ErrorAction SilentlyContinue)) { Remove-Item -LiteralPath $d.FullName -Force -ErrorAction SilentlyContinue }
  }
}
Write-Host "job-completed: pruned $pruned cache file(s) not used for $cacheMaxAgeDays days"
exit 0
