# The install cold backup, from destination to verified manifest. The NAS is tried first; a failure
# writing or reading it retries in the local fallback. An unset share, or one retention would not prune,
# goes straight there. An unreadable or changed source, or a hash mismatch, throws.
# Needs Write-OwnerLog and Assert-SanasExited from the caller, and backup-retention.ps1.
function Test-SanasBackupShare {
  param([string]$Share, [string]$Fallback)
  if (!$Share) {
    Write-OwnerLog "SANAS_BACKUP_SHARE is not set. Backing up locally to $Fallback." | Out-Host
    return $false
  }
  # Judge the root retention will be handed: the parent of a backup folder inside the share.
  $root = [IO.Path]::GetDirectoryName([IO.Path]::Combine($Share, 'backup'))
  $refusal = Get-SanasBackupRootRefusal $root -AllowMissing
  if ($refusal) {
    Write-OwnerLog "Not writing to the backup share $Share, which retention would not prune: $refusal. Backing up locally to $Fallback." | Out-Host
    return $false
  }
  return $true
}

function New-SanasBackup {
  param([string]$Source, [string]$Primary, [string]$Fallback)
  $ErrorActionPreference = 'Stop'
  if (Test-SanasBackupShare $Primary $Fallback) {
    $folder = Join-Path $Primary ([guid]::NewGuid().ToString('N'))
    $created = $false
    try {
      [IO.Directory]::CreateDirectory($folder) | Out-Null
      $created = $true
      Copy-SanasBackup -Source $Source -Folder $folder
      return $folder
    } catch [IO.InvalidDataException] {
      throw
    } catch {
      Write-OwnerLog "Backup share failed: $Primary ($($_.Exception.Message)). Backing up locally to $Fallback instead." | Out-Host
      if ($created) {
        try {
          foreach ($partial in "$folder.manifest.json", $folder) {
            if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial -Recurse -Force }
          }
        } catch {
          Write-OwnerLog "Partial backup left behind: $folder" | Out-Host
        }
      }
    }
  }
  $folder = Join-Path $Fallback ([guid]::NewGuid().ToString('N'))
  [IO.Directory]::CreateDirectory($folder) | Out-Null
  Copy-SanasBackup -Source $Source -Folder $folder
  return $folder
}

function Read-SanasSource([scriptblock]$Read) {
  try { & $Read } catch { throw [IO.InvalidDataException]::new("User data could not be read: $($_.Exception.Message)") }
}

# InvalidDataException marks the failures that another destination must not paper over.
function Copy-SanasBackup {
  param([string]$Source, [string]$Folder)
  $manifest = @()
  foreach ($file in Read-SanasSource { Get-ChildItem -LiteralPath $Source -Recurse -Force -ErrorAction Stop }) {
    if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw [IO.InvalidDataException]::new('User data contains a reparse point; backup needs manual inspection.') }
    $relative = $file.FullName.Substring($Source.Length + 1)
    $target = Join-Path $Folder $relative
    if ($file.PSIsContainer) { New-Item -ItemType Directory -Path $target -Force | Out-Null; continue }
    New-Item -ItemType Directory -Path (Split-Path $target) -Force | Out-Null
    $before = (Read-SanasSource { (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256 -ErrorAction Stop).Hash })
    try {
      Copy-Item -LiteralPath $file.FullName -Destination $target
    } catch {
      # A copy fails from either end; a source that no longer reads is what aborts.
      (Read-SanasSource { (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256 -ErrorAction Stop).Hash }) | Out-Null
      throw
    }
    $after = (Read-SanasSource { (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256 -ErrorAction Stop).Hash })
    if ($before -ne $after -or $before -ne (Get-FileHash -LiteralPath $target -Algorithm SHA256 -ErrorAction Stop).Hash) { throw [IO.InvalidDataException]::new('Cold backup verification failed.') }
    $manifest += @{ path = $relative; sha256 = $before }
  }
  if (@(Read-SanasSource { Get-ChildItem -LiteralPath $Source -File -Recurse -Force -ErrorAction Stop }).Count -ne $manifest.Count) { throw [IO.InvalidDataException]::new('User data changed during backup.') }
  try { Assert-SanasExited } catch { throw [IO.InvalidDataException]::new($_.Exception.Message) }
  foreach ($entry in $manifest) {
    if ((Read-SanasSource { (Get-FileHash -LiteralPath (Join-Path $Source $entry.path) -Algorithm SHA256 -ErrorAction Stop).Hash }) -ne $entry.sha256 -or (Get-FileHash -LiteralPath (Join-Path $Folder $entry.path) -Algorithm SHA256 -ErrorAction Stop).Hash -ne $entry.sha256) { throw [IO.InvalidDataException]::new('Backup manifest verification failed.') }
  }
  ConvertTo-Json -InputObject $manifest -Depth 3 | Set-Content -LiteralPath ($Folder + '.manifest.json')
}
