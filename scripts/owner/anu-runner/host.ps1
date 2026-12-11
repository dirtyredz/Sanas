<#
  Host identity and service management for the ANU runner (dot-sourced by setup-runner.ps1; functions only):
  the standard local account and its rights, ACLs, the runner application and registration, the per-runner
  .env/.path files, the job hooks and the Windows service. The account password lives only in memory.
#>

function New-RandomPassword([int]$Length = 32) {
  $classes = @('ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!#%+-.:=?@_')
  $all = -join $classes
  $rng = New-Object System.Security.Cryptography.RNGCryptoServiceProvider
  try {
    do {
      $bytes = New-Object byte[] $Length
      $rng.GetBytes($bytes)
      $pw = -join ($bytes | ForEach-Object { $all[$_ % $all.Length] })
    } until (@($classes | Where-Object { $pw.IndexOfAny($_.ToCharArray()) -ge 0 }).Count -eq $classes.Count)
  } finally { $rng.Dispose() }
  $pw
}

$script:LsaSource = @'
using System;
using System.Runtime.InteropServices;
using System.Security.Principal;
public static class SanasLsaRights {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct LSA_UNICODE_STRING { public ushort Length; public ushort MaximumLength; public string Buffer; }
  [StructLayout(LayoutKind.Sequential)]
  struct LSA_OBJECT_ATTRIBUTES { public int Length; public IntPtr RootDirectory; public IntPtr ObjectName; public uint Attributes; public IntPtr SecurityDescriptor; public IntPtr SecurityQualityOfService; }
  [DllImport("advapi32.dll")] static extern uint LsaOpenPolicy(IntPtr system, ref LSA_OBJECT_ATTRIBUTES attributes, uint access, out IntPtr policy);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode)] static extern uint LsaAddAccountRights(IntPtr policy, byte[] sid, LSA_UNICODE_STRING[] rights, uint count);
  [DllImport("advapi32.dll")] static extern uint LsaClose(IntPtr policy);
  [DllImport("advapi32.dll")] static extern int LsaNtStatusToWinError(uint status);
  public static void Grant(string sid, string right) {
    var attributes = new LSA_OBJECT_ATTRIBUTES();
    IntPtr policy;
    uint status = LsaOpenPolicy(IntPtr.Zero, ref attributes, 0x00000811, out policy);
    if (status != 0) throw new System.ComponentModel.Win32Exception(LsaNtStatusToWinError(status));
    try {
      var id = new SecurityIdentifier(sid);
      var bytes = new byte[id.BinaryLength];
      id.GetBinaryForm(bytes, 0);
      var name = new LSA_UNICODE_STRING { Buffer = right, Length = (ushort)(right.Length * 2), MaximumLength = (ushort)(right.Length * 2 + 2) };
      status = LsaAddAccountRights(policy, bytes, new[] { name }, 1);
      if (status != 0) throw new System.ComponentModel.Win32Exception(LsaNtStatusToWinError(status));
    } finally { LsaClose(policy); }
  }
}
'@

function Test-Administrator([string]$Sid) {
  $group = [ADSI]'WinNT://./Administrators,group'
  foreach ($m in @($group.Invoke('Members'))) {
    $bytes = $m.GetType().InvokeMember('objectSid', 'GetProperty', $null, $m, $null)
    if ((New-Object Security.Principal.SecurityIdentifier $bytes, 0).Value -eq $Sid) { return $true }
  }
  $false
}

function Grant-Acl($c, [string]$Path, [string]$Rights) {
  Assert-OwnPath $c $Path
  & icacls.exe $Path /grant "${script:RunnerAccount}:(OI)(CI)$Rights" /T /C /Q | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "icacls failed on $Path" }
}

# Refuses to adopt a same-named account this script did not create.
function Get-RunnerUser {
  $user = Get-LocalUser -Name $script:RunnerAccount -ErrorAction SilentlyContinue
  if ($user -and $user.Description -ne $script:AccountMarker) { throw "a local account named $($script:RunnerAccount) exists and was not created by this script; refusing to adopt it" }
  $user
}

function Initialize-RunnerAccount($c, [string]$Password) {
  $account = $script:RunnerAccount
  $secure = ConvertTo-SecureString $Password -AsPlainText -Force
  if (Get-RunnerUser) { Set-LocalUser -Name $account -Password $secure }
  else {
    New-LocalUser -Name $account -Password $secure -Description $script:AccountMarker -PasswordNeverExpires -UserMayNotChangePassword -AccountNeverExpires | Out-Null
    Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $account -ErrorAction SilentlyContinue
  }
  $user = Get-LocalUser -Name $account
  if (Test-Administrator ([string]$user.Sid)) { throw "$account is an administrator; the runner account must be a standard user" }
  if (-not ('SanasLsaRights' -as [type])) { Add-Type -TypeDefinition $script:LsaSource -Language CSharp }
  [SanasLsaRights]::Grant([string]$user.Sid, 'SeServiceLogonRight')
  Grant-Acl $c $c.CiRoot 'M'
  Grant-Acl $c $c.ToolsRoot 'RX'
  Write-Log "account ready: $account (standard user, log on as a service, modify on $($c.CiRoot), read on $($c.ToolsRoot))"
}

function Install-RunnerApp($c) {
  if (Test-Path -LiteralPath (Join-Path $c.RunnerDir 'config.cmd')) { return }
  $r = $c.Cfg.runner
  $zip = Get-Verified $c $r.url ([IO.Path]::GetFileName(([Uri]$r.url).AbsolutePath)) $r.sha256 $null
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $c.RunnerDir)
  Remove-Item -LiteralPath $zip -Force
  Write-Log "runner $($r.version) extracted (archive deleted)"
}

function Register-Runner($c, [string]$Token) {
  $env:ACTIONS_RUNNER_INPUT_TOKEN = $Token
  try {
    $cfgArgs = @('--unattended', '--url', "https://github.com/$($script:RunnerRepo)", '--name', $script:RunnerName, '--labels', 'sanas-ci', '--work', $c.WorkDir, '--replace')
    $code = Invoke-Native (Join-Path $c.RunnerDir 'config.cmd') $cfgArgs $c.RunnerDir
    if ($code -ne 0) { throw "config.cmd exited $code" }
  } finally { Remove-Item Env:ACTIONS_RUNNER_INPUT_TOKEN -ErrorAction SilentlyContinue }
}

function Get-ToolPaths($c) {
  $paths = @()
  foreach ($t in $c.Cfg.tools) { foreach ($p in $t.path) { $paths += (Join-Path (Join-Path $c.ToolsRoot $t.dir) $p).TrimEnd('\', '.') } }
  $paths
}

# PSExecutionPolicyPreference makes the runner's hook scripts (run as `powershell -command ". 'hook.ps1'"`) load
# under the service account without a machine-wide or per-user execution policy change (Windows PowerShell 5.1).
function Write-RunnerEnvironment($c) {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine') -split ';' | Where-Object { $_ -and (Test-Path -LiteralPath ([Environment]::ExpandEnvironmentVariables($_))) }
  $pathLine = ((Get-ToolPaths $c) + $machine) -join ';'
  # PATH goes in .env as well as .path: the runner resolves `shell: bash` against its own process PATH (where
  # C:\Windows\System32\bash.exe, the WSL launcher, wins); .path only prepends to step environments.
  $vars = [ordered]@{
    PATH = $pathLine
    npm_config_cache = Join-Path $c.CacheDir 'npm'
    ELECTRON_CACHE = Join-Path $c.CacheDir 'electron'
    ELECTRON_BUILDER_CACHE = Join-Path $c.CacheDir 'electron-builder'
    SANAS_CI_CACHE = $c.CacheDir
    PSExecutionPolicyPreference = 'Bypass'
    TEMP = $c.TmpDir
    TMP = $c.TmpDir
    SANAS_CI_ROOT = $c.CiRoot
    SANAS_TOOLS_ROOT = $c.ToolsRoot
    GIT_CONFIG_COUNT = '2'
    GIT_CONFIG_KEY_0 = 'core.autocrlf'
    GIT_CONFIG_VALUE_0 = 'false'
    GIT_CONFIG_KEY_1 = 'core.longpaths'
    GIT_CONFIG_VALUE_1 = 'true'
    ACTIONS_RUNNER_HOOK_JOB_STARTED = Join-Path $c.HooksDir 'job-started.ps1'
    ACTIONS_RUNNER_HOOK_JOB_COMPLETED = Join-Path $c.HooksDir 'job-completed.ps1'
  }
  Write-Text $c (Join-Path $c.RunnerDir '.env') (($vars.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join "`r`n")
  Write-Text $c (Join-Path $c.RunnerDir '.path') $pathLine
  Write-Log 'runner .env and .path written (per-runner; the machine environment is untouched)'
}

function Install-Hooks($c) {
  foreach ($f in 'job-started.ps1', 'job-completed.ps1', 'probe.ps1') {
    Copy-Item -LiteralPath (Join-Path $c.Here "hooks\$f") -Destination (Join-Path $c.HooksDir $f) -Force
  }
  Write-Log "hooks copied to $($c.HooksDir)"
}

function Get-RunnerService { Get-CimInstance Win32_Service -Filter "Name='$($script:RunnerServiceName)'" -ErrorAction SilentlyContinue }

function Stop-RunnerService {
  if (Get-RunnerService) { Stop-Service -Name $script:RunnerServiceName -ErrorAction SilentlyContinue; Write-Log "service stopped: $($script:RunnerServiceName)" }
}

function Install-Service($c, [string]$Password) {
  $name = $script:RunnerServiceName
  if (Get-RunnerService) { Stop-Service -Name $name -ErrorAction SilentlyContinue; & sc.exe delete $name | Out-Null; Start-Sleep -Seconds 2 }
  $exe = Join-Path $c.RunnerDir 'bin\RunnerService.exe'
  $r = Invoke-CimMethod -ClassName Win32_Service -MethodName Create -Arguments @{
    Name = $name; DisplayName = "GitHub Actions Runner ($($script:RunnerRepo) $($script:RunnerName))"
    PathName = "`"$exe`""; ServiceType = [byte]16; ErrorControl = [byte]1; StartMode = 'Automatic'
    DesktopInteract = $false; StartName = ".\$($script:RunnerAccount)"; StartPassword = $Password
  }
  if ($r.ReturnValue -ne 0) { throw "Win32_Service.Create returned $($r.ReturnValue)" }
  & sc.exe failure $name reset= 86400 actions= restart/60000/restart/60000/restart/60000 | Out-Null
  Write-Text $c (Join-Path $c.RunnerDir '.service') $name
  Write-Log "service created: $name (runs as .\$($script:RunnerAccount), automatic start)"
}

function Test-ServiceHealthy {
  $svc = Get-RunnerService
  [bool]($svc -and $svc.State -eq 'Running' -and $svc.StartMode -eq 'Auto' -and $svc.StartName -eq ".\$($script:RunnerAccount)")
}
