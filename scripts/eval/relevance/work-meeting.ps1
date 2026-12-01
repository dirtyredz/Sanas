<#
.SYNOPSIS
Work-meeting relevance replay: meeting 72's 47 requests (and meeting 71 as the AS9 control)
rebuilt through the production prompt builders at one or two git SHAs, answered, and scored
with the frozen rubric (scripts/eval/relevance/rubric.json).
.DESCRIPTION
Freezes a COPY of the database once into .tmp/eval/relevance/dataset/frozen.db (the source is
copied, never opened), extracts each ref's src/ with git archive into
.tmp/eval/relevance/trees/<sha>, then runs replay.eval.ts per run and ref, interleaved
(run 1: A, B; run 2: A, B; ...). Writes runs/, prompts/, summary.md and manifest.json under
.tmp/eval/relevance/<stamp>/. Live runs call the Anthropic API (paid) with the key from
ANTHROPIC_API_KEY or, if unset, the app's own settings.json. Logs to .tmp/owner-runs/.
.PARAMETER Refs
One or two git refs (before, after). Default: HEAD.
.PARAMETER Runs
Interleaved runs per ref (default 1; the plan's validation uses 3).
.PARAMETER Source
Database copy to freeze when no frozen dataset exists (default .tmp/diag2/sanas.db).
.PARAMETER AnswersFile
JSON {"<suggestion id>": "<answer>"} to score instead of calling the provider.
.PARAMETER DryRun
No provider calls: the stored historical answers stand in. Checks prompt reconstruction
fidelity and reproduces the historical rubric numbers.
.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\eval\relevance\work-meeting.ps1 -Refs 4c9f340 -DryRun
.EXAMPLE
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\eval\relevance\work-meeting.ps1 -Refs 4c9f340,work/x -Runs 3
.NOTES
Exit codes: 0 summary written; 1 any failure.
#>
[CmdletBinding()]
param(
  [string[]]$Refs = @('HEAD'),
  [ValidateRange(1, 10)][int]$Runs = 1,
  [string]$Source = '',
  [string]$Meetings = '72,71',
  [string]$AnswersFile = '',
  [string]$AnswerModel = 'claude-opus-5-5',
  [string]$NudgeModel = 'claude-sonnet-5-5',
  [ValidateSet('full', 'smart', 'points')][string]$WhisperMode = 'full',
  [string]$SettingsPath = "\\localhost\C$\Users\$env:USERNAME\AppData\Roaming\sanas\settings.json",
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '../../rehearsal/owner-run.ps1')
Initialize-OwnerRun 'eval-work-meeting-replay'
$saved = @{}
try {
  if ($Refs.Count -lt 1 -or $Refs.Count -gt 2) { throw 'Give one or two refs.' }
  $git = Find-Tool 'git.exe'; $tar = Find-Tool 'tar.exe'; $npx = Find-Tool 'npx.cmd'
  if (-not $git -or -not $tar -or -not $npx) { throw 'git, tar and npx must be on PATH.' }
  $evalDir = Join-Path $script:RepoRoot '.tmp/eval/relevance'
  if (-not $Source) { $Source = Join-Path $script:RepoRoot '.tmp/diag2/sanas.db' }
  $key = $env:ANTHROPIC_API_KEY; $workspace = $env:ANTHROPIC_WORKSPACE_ID
  if (-not $DryRun -and -not $AnswersFile -and -not $key) {
    if (-not (Test-Path -LiteralPath $SettingsPath)) { throw "ANTHROPIC_API_KEY is not set and $SettingsPath does not exist." }
    $settings = Get-Content -LiteralPath $SettingsPath -Raw | ConvertFrom-Json
    $key = $settings.anthropicApiKey; $workspace = $settings.anthropicWorkspaceId
    if (-not $key) { throw 'The app settings hold no Anthropic API key.' }
    Write-Log "Credentials: the app's settings.json"
  }
  Add-LogSecret $key; Add-LogSecret $workspace
  $trees = @()
  foreach ($ref in $Refs) {
    $sha = "$(& $git -C $script:RepoRoot rev-parse "$ref^{commit}" 2>$null)".Trim()
    if ($LASTEXITCODE -ne 0 -or -not $sha) { throw "Unknown git ref: $ref" }
    $root = Join-Path $evalDir "trees/$sha"
    if (-not (Test-Path -LiteralPath (Join-Path $root 'src'))) {
      New-Item -ItemType Directory -Path $root -Force | Out-Null
      $archive = Join-Path $evalDir "$sha.tar"
      if ((Invoke-Native $git @('archive', '--format=tar', "--output=$archive", $sha, 'src') $script:RepoRoot) -ne 0) { throw 'git archive failed.' }
      if ((Invoke-Native $tar @('-xf', $archive, '-C', $root) $script:RepoRoot) -ne 0) { throw 'tar extract failed.' }
      Remove-Item -LiteralPath $archive -Force
    }
    $trees += [pscustomobject]@{ Ref = $ref; Sha = $sha; Root = $root }
  }
  $out = Join-Path $evalDir ((Get-Date -Format 'yyyyMMdd-HHmmss') + $(if ($DryRun) { '-dry' } else { '' }))
  Write-Log "Refs: $(($trees | ForEach-Object { "$($_.Ref)=$($_.Sha)" }) -join ', '); runs: $Runs; dry run: $([bool]$DryRun); out: $out"
  $base = @{
    EVAL_REPLAY_OUT = $out; EVAL_REPLAY_DATA = (Join-Path $evalDir 'dataset'); EVAL_REPLAY_SOURCE = $Source
    EVAL_REPLAY_MEETINGS = $Meetings; EVAL_REPLAY_ANSWERS = $AnswersFile; EVAL_DRY = $(if ($DryRun) { '1' } else { '0' })
    EVAL_ANSWER_MODEL = $AnswerModel; EVAL_NUDGE_MODEL = $NudgeModel; EVAL_WHISPER_MODE = $WhisperMode
    ANTHROPIC_API_KEY = $key; ANTHROPIC_WORKSPACE_ID = $workspace
  }
  foreach ($k in @($base.Keys) + @('EVAL_REPLAY_MODE', 'EVAL_REPLAY_TREE', 'EVAL_REPLAY_SHA', 'EVAL_REPLAY_REF', 'EVAL_REPLAY_RUN')) { $saved[$k] = [Environment]::GetEnvironmentVariable($k) }
  foreach ($k in $base.Keys) { [Environment]::SetEnvironmentVariable($k, $base[$k]) }
  $vitest = @('vitest', 'run', '--config', 'scripts/eval/vitest.config.mts', 'scripts/eval/relevance/replay.eval.ts')
  for ($run = 1; $run -le $Runs; $run++) {
    foreach ($t in $trees) {
      $vars = @{ EVAL_REPLAY_MODE = 'run'; EVAL_REPLAY_TREE = $t.Root; EVAL_REPLAY_SHA = $t.Sha; EVAL_REPLAY_REF = $t.Ref; EVAL_REPLAY_RUN = "$run" }
      foreach ($k in $vars.Keys) { [Environment]::SetEnvironmentVariable($k, $vars[$k]) }
      Write-Log "Run $run, $($t.Ref) ($($t.Sha))"
      $code = Invoke-Native $npx $vitest $script:RepoRoot
      if ($code -ne 0) { throw "Replay failed (vitest exit $code) for run $run, $($t.Ref)." }
    }
  }
  [Environment]::SetEnvironmentVariable('EVAL_REPLAY_MODE', 'summary')
  $code = Invoke-Native $npx $vitest $script:RepoRoot
  if ($code -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $out 'summary.md'))) { throw "Summary failed (vitest exit $code)." }
  Write-Log "Summary: $(Join-Path $out 'summary.md')"
  Complete-OwnerRun 0
} catch {
  Complete-OwnerRun 1 $_.Exception.Message
} finally {
  foreach ($k in $saved.Keys) { [Environment]::SetEnvironmentVariable($k, $saved[$k]) }
}
