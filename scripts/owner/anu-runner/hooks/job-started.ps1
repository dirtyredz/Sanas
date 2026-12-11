<#
.SYNOPSIS
  Runner job-started hook: waits for spare capacity on ANU, then lowers the job to BelowNormal priority.
.DESCRIPTION
  ANU is shared (owner rule 2026-10-23): a second heavy job may start only with >= 8 GB free RAM and CPU
  load < 50 %, checked just before starting, and the Command Deck runner keeps priority. This hook polls
  until both hold and at most one other Runner.Worker is active, or fails the job after the wait limit.
  Then it sets the parent Runner.Worker to BelowNormal so every step inherits it.
  Status goes to the job console only. Exit codes: 0 = capacity available, 1 = gave up waiting.
#>
$ErrorActionPreference = 'Stop'
$minFreeMb = 8192
$maxCpu = 50
$maxOtherWorkers = 1
$waitLimitMin = 90

function Write-HookLog([string]$m) {
  Write-Host ("job-started $m")
}

# This job's own Runner.Worker: the nearest ancestor of the hook process.
function Get-OwnWorkerId {
  $procId = $PID
  for ($i = 0; $i -lt 8; $i++) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$procId"
    if (-not $p) { return 0 }
    if ($p.Name -eq 'Runner.Worker.exe') { return [int]$p.ProcessId }
    $procId = $p.ParentProcessId
  }
  0
}

$ownWorker = Get-OwnWorkerId

function Get-Capacity {
  $os = Get-CimInstance Win32_OperatingSystem
  $cpu = [int](Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
  $others = @(Get-Process -Name 'Runner.Worker' -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $ownWorker }).Count
  [pscustomobject]@{ FreeMb = [int]($os.FreePhysicalMemory / 1024); Cpu = $cpu; Workers = $others }
}

$deadline = (Get-Date).AddMinutes($waitLimitMin)
while ($true) {
  $c = Get-Capacity
  $ok = $c.FreeMb -ge $minFreeMb -and $c.Cpu -lt $maxCpu -and $c.Workers -le $maxOtherWorkers
  if ($ok) { Write-HookLog "go: free=$($c.FreeMb)MB cpu=$($c.Cpu)% otherWorkers=$($c.Workers)"; break }
  if ((Get-Date) -gt $deadline) {
    Write-HookLog "gave up after $waitLimitMin min: free=$($c.FreeMb)MB cpu=$($c.Cpu)% otherWorkers=$($c.Workers)"
    Write-Host "ANU has no spare capacity (free=$($c.FreeMb) MB, cpu=$($c.Cpu)%); re-run the job later."
    exit 1
  }
  Start-Sleep -Seconds 30
}

if ($ownWorker) {
  (Get-Process -Id $ownWorker).PriorityClass = 'BelowNormal'
  Write-HookLog "Runner.Worker $ownWorker set to BelowNormal"
}
exit 0
