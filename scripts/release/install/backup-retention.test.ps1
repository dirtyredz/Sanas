$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backup-retention.ps1')
. (Join-Path $PSScriptRoot 'cold-backup.ps1')
function Write-OwnerLog([string]$Message) { Write-Output $Message }
function Assert-SanasExited {}
$fixture = [IO.DirectoryInfo]::new((Join-Path $PSScriptRoot "../../../.tmp/retention-$([guid]::NewGuid())"))
$root = Join-Path $fixture.FullName 'AppData\Roaming\sanas-backups'
function BackupPath([int]$id) { Join-Path $root ($id.ToString('x32')) }
try {
  foreach ($id in 1..10) {
    $folder = BackupPath $id
    [IO.Directory]::CreateDirectory("$folder\data") | Out-Null
    Set-Content -LiteralPath "$folder\data\db" -Value 'fixture'
    $entry = @{ path = 'data\db'; sha256 = (Get-FileHash -LiteralPath "$folder\data\db").Hash }
    if ($id -eq 7) { $entry.path = '..\outside' }
    if ($id -eq 8) { Set-Content -LiteralPath "$folder\extra" -Value 'unknown' }
    if ($id -eq 9) { continue }
    ConvertTo-Json -InputObject @($entry) | Set-Content -LiteralPath "$folder.manifest.json"
    if ($id -eq 10) {
      $target = [IO.Directory]::CreateDirectory("$($fixture.FullName)\outside")
      New-Item -ItemType Junction -Path "$folder\link" -Target $target.FullName | Out-Null
    }
    $day = if ($id -eq 7) { 20 } else { 11 - $id }
    [IO.File]::SetLastWriteTimeUtc("$folder.manifest.json", [datetime]::new(2026, 1, $day))
  }
  Remove-OldSanasBackups -Current (BackupPath 7) -Root $root
  if (!(Test-Path -LiteralPath (BackupPath 5))) { throw 'Pruned without a complete current backup' }
  $current = BackupPath 6
  Remove-OldSanasBackups -Current $current -Root $root
  foreach ($id in 1..10) {
    $folder = BackupPath $id
    $keep = $id -notin 4,5
    if ((Test-Path -LiteralPath $folder) -ne $keep -or
        (Test-Path -LiteralPath "$folder.manifest.json") -ne ($keep -and $id -ne 9)) {
      throw "Unexpected retention for backup $id"
    }
  }

  $data = Join-Path $fixture.FullName 'userdata'
  [IO.Directory]::CreateDirectory("$data\sub") | Out-Null
  Set-Content -LiteralPath "$data\sub\db" -Value 'fixture'
  $share = Join-Path $fixture.FullName 'share\SanasBackups'
  $local = Join-Path $fixture.FullName 'local\sanas-backups'
  $made = New-SanasBackup -Source $data -Primary $share -Fallback $local
  if ((Split-Path $made) -ne $share -or !(Test-Path -LiteralPath "$made.manifest.json") -or
      (Test-Path -LiteralPath $local)) { throw 'Reachable share not used' }
  $made = New-SanasBackup -Source $data -Primary $null -Fallback $local
  if ($made -isnot [string] -or (Split-Path $made) -ne $local -or !(Test-Path -LiteralPath "$made.manifest.json")) {
    throw 'Unset share did not back up locally'
  }
  # A share that retention would not prune is never written to.
  $otherName = Join-Path $fixture.FullName 'share\OtherName'
  $junction = Join-Path $fixture.FullName 'redirected'
  New-Item -ItemType Junction -Path $junction -Target (Split-Path $share) | Out-Null
  try {
    $kept = @(Get-ChildItem -LiteralPath $share -Force).Count
    foreach ($refused in $otherName, (Join-Path $junction 'SanasBackups')) {
      $made = New-SanasBackup -Source $data -Primary $refused -Fallback $local
      if ((Split-Path $made) -ne $local -or !(Test-Path -LiteralPath "$made.manifest.json") -or
          (Test-Path -LiteralPath $otherName) -or
          @(Get-ChildItem -LiteralPath $share -Force).Count -ne $kept) { throw "Unprunable share used: $refused" }
    }
  } finally {
    [IO.Directory]::Delete($junction)
  }
  # A file where a folder should be stands in for an unreachable share.
  $blocked = Join-Path $fixture.FullName 'blocked'
  Set-Content -LiteralPath $blocked -Value 'x'
  $made = New-SanasBackup -Source $data -Primary (Join-Path $blocked 'SanasBackups') -Fallback $local
  if ($made -isnot [string] -or (Split-Path $made) -ne $local) { throw 'Unreachable share did not fall back' }

  # The share accepts the folder, then fails a later write.
  $flaky = Join-Path $fixture.FullName 'flaky\SanasBackups'
  function Copy-Item([string]$LiteralPath, [string]$Destination) {
    if ($Destination.StartsWith($flaky)) { throw [IO.IOException]::new('share dropped') }
    Microsoft.PowerShell.Management\Copy-Item -LiteralPath $LiteralPath -Destination $Destination
  }
  $made = New-SanasBackup -Source $data -Primary $flaky -Fallback $local
  if ((Split-Path $made) -ne $local -or !(Test-Path -LiteralPath "$made.manifest.json") -or
      (Get-FileHash -LiteralPath "$made\sub\db").Hash -ne (Get-FileHash -LiteralPath "$data\sub\db").Hash) {
    throw 'Failed share write did not produce a verified local backup'
  }
  if (@(Get-ChildItem -LiteralPath $flaky -Force).Count) { throw 'Partial share backup left behind' }

  # A copy that does not match its source is fatal, with no second destination.
  function Copy-Item([string]$LiteralPath, [string]$Destination) { Set-Content -LiteralPath $Destination -Value 'bad' }
  $before = @(Get-ChildItem -LiteralPath $local -Force).Count
  $failed = $false
  try { New-SanasBackup -Source $data -Primary $flaky -Fallback $local | Out-Null } catch [IO.InvalidDataException] { $failed = $true }
  if (!$failed -or @(Get-ChildItem -LiteralPath $local -Force).Count -ne $before) { throw 'Hash mismatch was not fatal' }

  # An unreadable or vanished source aborts; it is not a share failure.
  function Assert-SourceFatal([string]$Case) {
    $failed = $false
    try { New-SanasBackup -Source $data -Primary $share -Fallback $local | Out-Null } catch [IO.InvalidDataException] { $failed = $true }
    if (!$failed -or @(Get-ChildItem -LiteralPath $local -Force).Count -ne $before) { throw "$Case source was not fatal" }
  }
  Remove-Item -LiteralPath Function:\Copy-Item
  $lock = [IO.File]::Open("$data\sub\db", 'Open', 'Read', 'None')
  try { Assert-SourceFatal 'Locked' } finally { $lock.Dispose() }
  function Copy-Item([string]$LiteralPath, [string]$Destination) {
    Microsoft.PowerShell.Management\Copy-Item -LiteralPath $LiteralPath -Destination $Destination
    Remove-Item -LiteralPath $LiteralPath
  }
  Assert-SourceFatal 'Vanished'
} finally {
  $junction = "$(BackupPath 10)\link"
  if ([IO.Directory]::Exists($junction)) { [IO.Directory]::Delete($junction) }
  if ($fixture.Exists) { $fixture.Delete($true) }
}
