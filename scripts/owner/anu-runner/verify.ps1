<#
  Installation verification for the ANU runner (dot-sourced by setup-runner.ps1; functions only). Changes nothing.
#>

# Node has one owner, the manifest: the installed node.exe must report exactly the pinned version.
function Test-NodeMatchesManifest($c) {
  $node = Get-Tool $c 'node'
  if ($node.url -notmatch '/v(\d+\.\d+\.\d+)/') { return "node pin has no version in its url" }
  $want = "v$($Matches[1])"
  $got = (& (Join-Path (Join-Path $c.ToolsRoot $node.dir) 'node.exe') --version) -join ''
  if ($got.Trim() -ne $want) { return "node is $got, manifest pins $want" }
  $null
}

# The runner PATH must resolve bash to the pinned Git, and the hooks must load under the runner's execution policy: execute the installed probe script (written by -Apply) the way the runner does
# (powershell -command ". 'script'") with exactly the policy variable the runner .env carries.
function Test-HooksRunnable($c) {
  $envLine = Get-Content -LiteralPath (Join-Path $c.RunnerDir '.env') | Where-Object { $_ -like 'PSExecutionPolicyPreference=*' } | Select-Object -First 1
  if (-not $envLine) { return 'runner .env lacks PSExecutionPolicyPreference' }
  $pathLine = Get-Content -LiteralPath (Join-Path $c.RunnerDir '.env') | Where-Object { $_ -like 'PATH=*' } | Select-Object -First 1
  if (-not $pathLine) { return 'runner .env lacks PATH (shell: bash would resolve the WSL launcher)' }
  $oldPath = $env:PATH
  try { $env:PATH = $pathLine.Split('=', 2)[1]; $bash = (Get-Command bash.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source } finally { $env:PATH = $oldPath }
  if (-not $bash -or -not $bash.StartsWith($c.ToolsRoot, [StringComparison]::OrdinalIgnoreCase)) { return "bash resolves to '$bash' under the runner PATH, not the pinned Git" }
  $probe = Join-Path $c.HooksDir 'probe.ps1'
  if (-not (Test-Path -LiteralPath $probe)) { return 'hook probe missing; run -Apply' }
  $old = $env:PSExecutionPolicyPreference
  try {
    $env:PSExecutionPolicyPreference = $envLine.Split('=', 2)[1]
    & powershell.exe -NoProfile -Command ". '$probe'" 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { return "hook probe failed to run under the runner policy (exit $LASTEXITCODE)" }
  } finally {
    $env:PSExecutionPolicyPreference = $old
  }
  $null
}

function Invoke-Verify($c) {
  $bad = @()
  foreach ($t in $c.Cfg.tools) { if (-not (Test-ToolCurrent $c $t)) { $bad += "tool $($t.id) missing or not at the pinned digest" } }
  if (-not $bad.Count) { $nodeProblem = Test-NodeMatchesManifest $c; if ($nodeProblem) { $bad += $nodeProblem } }
  if (-not $bad.Count) { $hookProblem = Test-HooksRunnable $c; if ($hookProblem) { $bad += $hookProblem } }
  $account = $script:RunnerAccount
  $u = Get-LocalUser -Name $account -ErrorAction SilentlyContinue
  if (-not $u) { $bad += "account $account" } elseif (Test-Administrator ([string]$u.Sid)) { $bad += "account $account is an administrator" }
  foreach ($f in '.runner', '.credentials', '.env', '.path', '.service') { if (-not (Test-Path -LiteralPath (Join-Path $c.RunnerDir $f))) { $bad += "runner file $f" } }
  if (-not (Test-ServiceHealthy)) { $bad += "service $($script:RunnerServiceName) not running as .\$account with automatic start" }
  if ($bad.Count) { throw ('verify failed: ' + ($bad -join '; ')) }
  Write-Log 'verify: tools, node version, account, runner files and service are all in place'
}
