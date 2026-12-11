<#
  Shared context and path guard for the ANU runner installer (dot-sourced by setup-runner.ps1; functions only).
  Every path the installer creates or changes must pass Assert-OwnPath: only the two manifest roots are allowed.
#>

# The fixed identities of this one-runner installer (ADR 2026-12-10).
$script:RunnerRepo = 'dirtyredz/Sanas'
$script:RunnerName = 'anu-sanas'
$script:RunnerAccount = 'sanas-ci'
$script:RunnerServiceName = 'actions.runner.dirtyredz-Sanas.anu-sanas'
$script:AccountMarker = 'Sanas CI runner (disposable)'
$script:ProtectedPaths = @('E:\', 'C:\ProgramData\CommandDeckCI', 'G:\ci', 'G:\Work', 'G:\family-command-center-ci', 'G:\family-hq-ci', 'C:\Program Files\Plex', 'C:\Users\David')

function New-RunnerContext([string]$Here, [bool]$Apply) {
  $cfg = Get-Content -LiteralPath (Join-Path $Here 'toolchain.json') -Raw | ConvertFrom-Json
  $ci = $cfg.ciRoot
  [pscustomobject]@{
    Here = $Here; Apply = $Apply; Cfg = $cfg
    ToolsRoot = $cfg.toolsRoot; CiRoot = $ci
    RunnerDir = Join-Path $ci 'runner'; WorkDir = Join-Path $ci 'w'; HooksDir = Join-Path $ci 'hooks'
    CacheDir = Join-Path $ci 'cache'; TmpDir = Join-Path $ci 't'; LogDir = Join-Path $ci 'logs'
    Downloads = Join-Path $ci 'downloads'
  }
}

function Assert-OwnPath($c, [string]$Path) {
  $full = [IO.Path]::GetFullPath($Path).TrimEnd('\') + '\'
  foreach ($p in $script:ProtectedPaths) {
    if ($full.StartsWith($p.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { throw "refusing protected path $Path" }
  }
  $ok = $false
  foreach ($root in $c.ToolsRoot, $c.CiRoot) { if ($full.StartsWith($root.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { $ok = $true } }
  if (-not $ok) { throw "path $Path is outside $($c.ToolsRoot) and $($c.CiRoot)" }
}

function Initialize-Dir($c, [string]$Path) {
  Assert-OwnPath $c $Path
  if (-not (Test-Path -LiteralPath $Path)) {
    if ($c.Apply) { New-Item -ItemType Directory -Force -Path $Path | Out-Null }
    Write-Log "dir: $Path"
  }
}

function Write-Text($c, [string]$Path, [string]$Text) {
  Assert-OwnPath $c $Path
  [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding $false))
}

function Remove-OwnPath($c, [string]$Path) {
  Assert-OwnPath $c $Path
  if (Test-Path -LiteralPath $Path) { Remove-Item -LiteralPath $Path -Recurse -Force }
}
