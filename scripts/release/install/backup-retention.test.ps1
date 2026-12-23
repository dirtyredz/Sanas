$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'backup-retention.ps1')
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
  Remove-OldSanasBackups -Current (BackupPath 7) -ProfileRoot $fixture.FullName
  if (!(Test-Path -LiteralPath (BackupPath 5))) { throw 'Pruned without a complete current backup' }
  $current = BackupPath 6
  Remove-OldSanasBackups -Current $current -ProfileRoot $fixture.FullName
  foreach ($id in 1..10) {
    $folder = BackupPath $id
    $keep = $id -notin 4,5
    if ((Test-Path -LiteralPath $folder) -ne $keep -or
        (Test-Path -LiteralPath "$folder.manifest.json") -ne ($keep -and $id -ne 9)) {
      throw "Unexpected retention for backup $id"
    }
  }
} finally {
  $junction = "$(BackupPath 10)\link"
  if ([IO.Directory]::Exists($junction)) { [IO.Directory]::Delete($junction) }
  if ($fixture.Exists) { $fixture.Delete($true) }
}
