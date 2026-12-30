# Where the install cold backup goes: a new folder on the NAS, or in the local fallback when the
# share cannot be written. The backup is never skipped; a failing fallback throws.
function New-SanasBackupFolder {
  param([string]$Primary, [string]$Fallback)
  $ErrorActionPreference = 'Stop'
  $name = [guid]::NewGuid().ToString('N')
  try {
    return [IO.Directory]::CreateDirectory((Join-Path $Primary $name)).FullName
  } catch {
    Write-OwnerLog "Backup share unavailable: $Primary. Backing up locally to $Fallback instead." | Out-Host
  }
  return [IO.Directory]::CreateDirectory((Join-Path $Fallback $name)).FullName
}
