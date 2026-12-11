<#
  Toolchain provisioning for the ANU runner (dot-sourced by setup-runner.ps1; functions only).
  Each tool lives in ONE stable directory named by toolchain.json (no version in the path). A `.pinned` file in it
  records the manifest digest; a different digest means the pin changed, so the directory is replaced and the
  downloaded archive deleted. Directories no manifest entry owns are removed on apply.
#>

function Get-FileDigest([string]$File, [string]$Algorithm) { (Get-FileHash -LiteralPath $File -Algorithm $Algorithm).Hash.ToLowerInvariant() }

function Get-Prop($Obj, [string]$Name) { $p = $Obj.PSObject.Properties[$Name]; if ($p) { $p.Value } else { $null } }

function Get-Tool($c, [string]$Id) { $c.Cfg.tools | Where-Object id -eq $Id | Select-Object -First 1 }

function Get-ToolDir($c, [string]$Id) { Join-Path $c.ToolsRoot (Get-Tool $c $Id).dir }

function Get-ToolDigest($t) { if (Get-Prop $t 'sha256') { $t.sha256 } else { $t.sha1 } }

function Get-Verified($c, [string]$Url, [string]$Name, [string]$Sha256, [string]$Sha1) {
  $dest = Join-Path $c.Downloads $Name
  $alg, $want = if ($Sha256) { 'SHA256', $Sha256 } else { 'SHA1', $Sha1 }
  if (-not (Test-Path -LiteralPath $dest) -or (Get-FileDigest $dest $alg) -ne $want) {
    Write-Log "download: $Url"
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $dest
    $got = Get-FileDigest $dest $alg
    if ($got -ne $want) { Remove-Item -LiteralPath $dest -Force; throw "$Name digest mismatch (got $got, want $want)" }
  }
  $dest
}

function Test-ToolCurrent($c, $t) {
  $dir = Join-Path $c.ToolsRoot $t.dir
  $marker = Join-Path $dir '.pinned'
  (Test-Path -LiteralPath (Join-Path $dir $t.probe)) -and (Test-Path -LiteralPath $marker) -and ((Get-Content -LiteralPath $marker -Raw).Trim() -eq (Get-ToolDigest $t))
}

function Install-Tool($c, $t) {
  $dir = Join-Path $c.ToolsRoot $t.dir
  if (Test-ToolCurrent $c $t) { Write-Log "tool ok: $($t.id)"; return }
  Write-Log "tool missing or pin changed: $($t.id) -> $dir"
  if (-not $c.Apply) { return }
  Assert-OwnPath $c $dir
  $name = [IO.Path]::GetFileName(([Uri]$t.url).AbsolutePath)
  $file = Get-Verified $c $t.url $name (Get-Prop $t 'sha256') (Get-Prop $t 'sha1')
  $stage = Join-Path $c.Downloads ('x-' + $t.id)
  Remove-OwnPath $c $stage
  Remove-OwnPath $c $dir
  if (Get-Prop $t 'file') {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    Copy-Item -LiteralPath $file -Destination (Join-Path $dir $t.file) -Force
  } elseif (Get-Prop $t 'sfx') {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $p = Start-Process -FilePath $file -ArgumentList @("-o`"$dir`"", '-y') -Wait -PassThru -WindowStyle Hidden
    if ($p.ExitCode -ne 0) { throw "$($t.id) self-extractor exited $($p.ExitCode)" }
  } else {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::ExtractToDirectory($file, $stage)
    $src = if (Get-Prop $t 'inner') { Join-Path $stage $t.inner } else { $stage }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dir) | Out-Null
    Move-Item -LiteralPath $src -Destination $dir
    Remove-OwnPath $c $stage
  }
  if (-not (Test-Path -LiteralPath (Join-Path $dir $t.probe))) { throw "$($t.id) installed but $($t.probe) is missing" }
  Write-Text $c (Join-Path $dir '.pinned') (Get-ToolDigest $t)
  Remove-Item -LiteralPath $file -Force
  Write-Log "tool installed: $($t.id) (archive deleted)"
}

# Removes tool directories left by earlier pins (version-named folders) that no manifest entry owns.
function Remove-ObsoleteTools($c) {
  $keep = @($c.Cfg.tools | ForEach-Object { ($_.dir -split '\\')[0] })
  foreach ($d in Get-ChildItem -LiteralPath $c.ToolsRoot -Directory) {
    if ($keep -notcontains $d.Name) { Write-Log "obsolete tool dir removed: $($d.FullName)"; Remove-OwnPath $c $d.FullName }
  }
}


function Install-Toolchain($c) {
  foreach ($t in $c.Cfg.tools) { Install-Tool $c $t }
  if ($c.Apply) { Remove-ObsoleteTools $c }
}
