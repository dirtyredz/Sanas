<#
.SYNOPSIS
  Installs (or verifies) the Sanas GitHub Actions runner on ANU (ADR 2026-12-10). Run it ON ANU.

.DESCRIPTION
  Thin coordinator. Idempotent. Creates the dedicated standard local account, the pinned toolchain under
  C:\Tools\sanas-ci, the runner application, work directory, caches and logs under G:\sanas-ci, and
  installs the runner as an auto-start Windows service that runs as that account with labels
  self-hosted, Windows, X64, sanas-ci. The work is split across modules in this folder:
    runner-context.ps1  fixed identities, path guard (only the two manifest roots, never the protected paths)
    toolchain.ps1       pinned tools, obsolete-directory cleanup
    host.ps1            local account, ACLs, runner registration, .env/.path, hooks, Windows service
    verify.ps1          read-only installation check
  Logging, secret redaction and the final status line come from owner-run.ps1 in this folder (a verbatim copy of the owner-run 1.1.0 template; the repo's own scripts/owner/owner-run.ps1 is a different API).

  DRY RUN IS THE DEFAULT: without -Apply it only reports what it would do and downloads nothing.

  Safety rules (owner CLAUDE.md, "ANU"): never touches Plex, E:\, C:\ProgramData\CommandDeckCI, the cd-ci
  account, G:\ci, G:\family-command-center-ci (anu-mcp) or any machine PATH/environment. Tools and caches are
  addressed per runner through the runner's own .path and .env files. The account password is generated in
  memory, handed to the service control manager through WMI and never printed, logged or stored (reset it with
  `net user sanas-ci *` and re-run -Apply to re-install the service). The registration token is read from stdin
  (-TokenFromStdin) and reaches the runner only through its process environment; it is redacted from the log.

  From the owner PC (the agent runs this itself):
    scp -r scripts/owner/anu-runner anu:G:/sanas-ci-stage/
    ssh anu 'powershell -NoProfile -ExecutionPolicy Bypass -File G:\sanas-ci-stage\anu-runner\setup-runner.ps1'
    gh api -X POST repos/dirtyredz/Sanas/actions/runners/registration-token --jq .token |
      ssh anu 'powershell -NoProfile -ExecutionPolicy Bypass -File G:\sanas-ci-stage\anu-runner\setup-runner.ps1 -Apply -TokenFromStdin'

.PARAMETER Apply
  Make the changes. Without it nothing is changed.
.PARAMETER Verify
  Check the installed state (tools, node version, account, service, runner files) and change nothing.
.PARAMETER TokenFromStdin
  Read the one-time runner registration token from the first line of stdin. Only needed while the runner is
  not yet configured.

.NOTES
  Exit codes: 0 = OK, 1 = FAILED (reason and log path on the last line). Log: G:\sanas-ci\logs\setup.log
  (one fixed file, overwritten on every invocation).
#>
[CmdletBinding()]
param(
  [switch]$Apply,
  [switch]$Verify,
  [switch]$TokenFromStdin
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version 2.0
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

. (Join-Path $PSScriptRoot 'owner-run.ps1')
foreach ($module in 'runner-context', 'toolchain', 'host', 'verify') { . (Join-Path $PSScriptRoot "$module.ps1") }

Initialize-OwnerRunLog (Join-Path $env:TEMP 'sanas-setup-early.log')
try {
  if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators')) { throw 'run from an elevated PowerShell (ssh anu is one)' }
  if ($Apply -and $Verify) { throw '-Apply cannot be combined with -Verify' }
  $c = New-RunnerContext $PSScriptRoot ([bool]$Apply)
  Assert-OwnPath $c $c.CiRoot; Assert-OwnPath $c $c.ToolsRoot
  New-Item -ItemType Directory -Force -Path $c.LogDir | Out-Null
  Initialize-OwnerRunLog (Join-Path $c.LogDir 'setup.log')
  Write-Log ('mode: {0}' -f $(if ($Apply) { 'APPLY' } elseif ($Verify) { 'VERIFY' } else { 'DRY RUN (nothing changes without -Apply)' }))

  $token = $null
  if ($TokenFromStdin) {
    $token = [Console]::In.ReadLine()
    if (-not $token) { throw '-TokenFromStdin given but stdin was empty' }
    $token = $token.Trim()
    Add-LogSecret $token
  }

  if ($Verify) { Invoke-Verify $c; Complete-OwnerRun 0 }

  $os = Get-CimInstance Win32_OperatingSystem
  Write-Log ('ANU load before start: free RAM {0} MB, CPU {1} %' -f [int]($os.FreePhysicalMemory / 1024), [int](Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average)

  if ($Apply) { Stop-RunnerService }
  foreach ($d in $c.CiRoot, $c.RunnerDir, $c.WorkDir, $c.HooksDir, $c.CacheDir, $c.TmpDir, $c.Downloads, $c.ToolsRoot) { Initialize-Dir $c $d }
  Install-Toolchain $c

  $user = Get-RunnerUser
  Write-Log ('account: {0}' -f $(if ($user) { "$($script:RunnerAccount) exists (password will be reset)" } else { "$($script:RunnerAccount) will be created (standard user)" }))
  $configured = Test-Path -LiteralPath (Join-Path $c.RunnerDir '.runner')
  if (-not $configured -and -not $token -and $Apply) { throw 'runner is not configured; pass the registration token with -TokenFromStdin' }
  Write-Log ('runner: {0}' -f $(if ($configured) { 'already configured' } else { "will register $($script:RunnerRepo) as $($script:RunnerName) with labels sanas-ci" }))
  if (-not $Apply) { Write-Log 'dry run: nothing was changed'; Complete-OwnerRun 0 }

  Install-RunnerApp $c
  Install-Hooks $c
  Write-RunnerEnvironment $c

  $password = New-RandomPassword
  Add-LogSecret $password
  Initialize-RunnerAccount $c $password
  if (-not $configured) { Register-Runner $c $token }
  Grant-Acl $c $c.RunnerDir 'M'
  Install-Service $c $password
  Start-Service -Name $script:RunnerServiceName
  Write-Log "service started; confirm it is online with: gh api repos/$($script:RunnerRepo)/actions/runners"
  Get-ChildItem -LiteralPath $c.Downloads -Force | ForEach-Object { Remove-OwnPath $c $_.FullName }
  Get-ChildItem -LiteralPath $c.LogDir -File | Where-Object Name -ne 'setup.log' | Remove-Item -Force -ErrorAction SilentlyContinue
  Invoke-Verify $c
  Complete-OwnerRun 0
} catch {
  Complete-OwnerRun 1 (Hide-Secrets ([string]$_.Exception.Message))
}
