# The one contract for a backup root: why retention would not prune it, or nothing if it would.
# -AllowMissing is for a destination that has not been created yet.
function Get-SanasBackupRootRefusal {
  param([string]$Root, [switch]$AllowMissing)
  # Only a drive or UNC folder named as install-latest.ps1 names its backup roots.
  if ($Root -notmatch '\A([a-z]:\\|\\\\)' -or (Split-Path $Root -Leaf) -notin 'sanas-backups', 'SanasBackups') {
    return 'it is not a drive or UNC folder named SanasBackups or sanas-backups'
  }
  for ($dir = [IO.DirectoryInfo]::new($Root); $dir; $dir = $dir.Parent) {
    if ($AllowMissing -and !$dir.Exists) { continue }
    if ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) { return 'its path is redirected or cannot be read' }
  }
}

function Remove-OldSanasBackups {
  param([string]$Current, [string]$Root)
  $ErrorActionPreference = 'Stop'
  if (Get-SanasBackupRootRefusal $Root) { return }
  $base = [IO.DirectoryInfo]::new($Root)
  if ([IO.Path]::GetDirectoryName($Current) -ine $base.FullName) { return }
  $link = [IO.FileAttributes]::ReparsePoint

  function Test-CompletePair($folder, $manifest, $removals) {
    $folder.Refresh()
    $manifest.Refresh()
    if (($folder.Attributes -band $link) -or ($manifest.Attributes -band $link)) { return $false }
    $json = [IO.File]::ReadAllText($manifest.FullName).Trim()
    if (!$json.StartsWith('[') -or !$json.EndsWith(']')) { return $false }
    $expected = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($entry in (ConvertFrom-Json -InputObject $json)) {
      if ($entry -isnot [pscustomobject] -or @($entry.PSObject.Properties).Count -ne 2 -or
          $entry.path -isnot [string] -or $entry.sha256 -isnot [string] -or
          $entry.sha256 -notmatch '\A[0-9a-f]{64}\z' -or !$expected.Add($entry.path)) { return $false }
    }
    if (!$expected.Count) { return $false }

    # Match names from disk exactly. Manifest strings are never used as filesystem paths.
    $pending = [Collections.Generic.Stack[IO.DirectoryInfo]]::new()
    $pending.Push($folder)
    while ($pending.Count) {
      foreach ($child in $pending.Pop().GetFileSystemInfos()) {
        if (($child.Attributes -band $link) -or $child.Name -match '[. ]$') { return $false }
        if ($null -ne $removals) { $removals.Push($child) }
        if ($child -is [IO.DirectoryInfo]) {
          $pending.Push($child)
        } elseif (!$expected.Remove($child.FullName.Substring($folder.FullName.Length + 1))) {
          return $false
        }
      }
    }
    return $expected.Count -eq 0
  }

  $manifests = [Collections.Generic.Dictionary[string,IO.FileInfo]]::new([StringComparer]::Ordinal)
  foreach ($file in $base.GetFiles()) { $manifests.Add($file.Name, $file) }
  $pairs = foreach ($folder in $base.GetDirectories()) {
    if ($folder.Name -notmatch '\A[0-9a-f]{32}\z') { continue }
    $manifest = $manifests[$folder.Name + '.manifest.json']
    if (!$manifest) { continue }
    try {
      if (Test-CompletePair $folder $manifest) {
        [pscustomobject]@{ Folder = $folder; Manifest = $manifest; Completed = $manifest.LastWriteTimeUtc }
      }
    } catch {
      Write-Warning "Skipping unreadable backup pair $($folder.Name)"
    }
  }
  $ordered = @($pairs | Sort-Object Completed -Descending)
  if ($ordered.Count -le 3 -or $ordered.Folder.FullName -inotcontains $Current) { return }
  foreach ($pair in $ordered) {
    if ($pair.Completed -ge $ordered[2].Completed -or $pair.Folder.FullName -ieq $Current) { continue }
    # Recheck before removal and never recursively delete uninspected additions.
    $removals = [Collections.Generic.Stack[IO.FileSystemInfo]]::new()
    if (!(Test-CompletePair $pair.Folder $pair.Manifest $removals) -or
        $pair.Manifest.LastWriteTimeUtc -ne $pair.Completed) { continue }
    foreach ($item in $removals) { $item.Delete() }
    $pair.Folder.Delete()
    $pair.Manifest.Delete()
  }
}
