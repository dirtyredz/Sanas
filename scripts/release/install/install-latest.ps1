param([switch]$DryRun)
. (Join-Path $PSScriptRoot '../../owner/owner-run.ps1')
. (Join-Path $PSScriptRoot 'install-version.ps1')
. (Join-Path $PSScriptRoot 'backup-retention.ps1')
. (Join-Path $PSScriptRoot 'cold-backup.ps1')
$BackupShare = [Environment]::GetEnvironmentVariable('SANAS_BACKUP_SHARE', 'User')
function Assert-SanasExited {
  $active = @(Get-CimInstance Win32_Process | Where-Object {
    $_.Name -ieq 'Sanas.exe' -or
    ($_.Name -ieq 'electron.exe' -and ($_.ExecutablePath -match '[\\/]sanas[\\/]' -or $_.CommandLine -match '(?i)sanas|out[\\/]main[\\/]index.js'))
  })
  if ($active.Count) { throw 'Exit dev and installed Sanas before installing. No processes were stopped.' }
}
Invoke-OwnerRun 'install-latest' {
  if ($DryRun) {
    $destination = if (Test-SanasBackupShare $BackupShare 'local sanas-backups') { "$BackupShare (local sanas-backups if unreachable)" } else { 'local sanas-backups' }
    Write-OwnerLog "DRY RUN: validate latest stable installer, require Sanas exited, cold-backup and hash all user data to $destination, install and verify version. No download, backup or installation performed."
    return
  }
  Assert-SanasExited
  $repo = Get-ReleaseRepo
  $release = Invoke-GhJson @('api', "repos/$repo/releases/latest")
  if ($release.draft -or $release.prerelease -or $release.tag_name -notmatch '^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$') { throw 'Invalid stable release.' }
  $version = $release.tag_name.Substring(1)
  $folder = Join-Path $script:OwnerRoot ('.tmp/install/' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $folder -Force | Out-Null
  & gh release download $release.tag_name --repo $repo --dir $folder --pattern "Sanas-$version-x64-Setup.exe" --pattern "Sanas-$version-x64-Setup.exe.blockmap" --pattern 'latest.yml' 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'Release download failed.' }
  & node (Join-Path $PSScriptRoot 'validate-download.mjs') $folder $version 1>$null 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'Installer metadata verification failed.' }
  Assert-SanasExited
  $source = Join-Path $env:APPDATA 'sanas'
  $verifiedBackup = $null
  if (Test-Path -LiteralPath $source) {
    if ((Get-Item -LiteralPath $source).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'User data root is a reparse point; backup needs manual inspection.' }
    $verifiedBackup = New-SanasBackup -Source $source -Primary $BackupShare -Fallback (Join-Path $env:APPDATA 'sanas-backups')
    Write-OwnerLog "Verified cold backup: $verifiedBackup"
  }
  Assert-SanasExited
  $installer = Join-Path $folder "Sanas-$version-x64-Setup.exe"
  $process = Start-Process -FilePath $installer -ArgumentList '/S' -PassThru -Wait -WindowStyle Hidden
  if ($process.ExitCode -ne 0) { throw 'Installer failed.' }
  $installed = Join-Path $env:LOCALAPPDATA 'Programs/sanas/Sanas.exe'
  if (-not (Test-Path -LiteralPath $installed)) { throw 'Installed executable not found at expected per-user path.' }
  $installedVersion = (Get-Item -LiteralPath $installed).VersionInfo.ProductVersion
  if (-not (Test-SanasInstalledVersion -InstalledVersion $installedVersion -ReleaseVersion $version)) { throw 'Installed version mismatch.' }
  if ($verifiedBackup) {
    try {
      Remove-OldSanasBackups -Current $verifiedBackup -Root (Split-Path $verifiedBackup)
    } catch {
      Write-OwnerLog 'Backup retention incomplete. Inspect the backup folder manually.'
    }
  }
  Write-OwnerLog "Installed $version. Launch Sanas and confirm existing jobs, meetings, transcripts and recordings."
}
