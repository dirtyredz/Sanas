# Dot-sourced by scripts that launch a PACKAGED Sanas.exe. A packaged build ignores the Chromium
# user-data switch and --dev-user-data; only `--smoke` + `--smoke-user-data=<dir>` redirects the profile (src/main/lifecycle/user-data.ts).
function Get-SanasRealProfile { [IO.Path]::GetFullPath((Join-Path $env:APPDATA 'sanas')) }

# Throws unless $Path is a different directory from the owner's real profile (%APPDATA%\sanas) and not inside it.
function Assert-NotRealProfile([string]$Path, [string]$RealProfile = (Get-SanasRealProfile)) {
  if (-not $Path) { throw 'Refusing to launch Sanas without an isolated profile path.' }
  $sep = [IO.Path]::DirectorySeparatorChar
  $real = [IO.Path]::GetFullPath($RealProfile).TrimEnd($sep)
  $full = [IO.Path]::GetFullPath($Path).TrimEnd($sep)
  if ($full -ieq $real -or ($full + $sep).StartsWith($real + $sep, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to launch Sanas: '$full' is the real profile ($real)."
  }
}

# The only argument list that isolates a packaged launch. Always passes the redirect; refuses the real profile.
function Get-IsolatedSanasArguments([string]$UserData, [string]$Report) {
  Assert-NotRealProfile $UserData
  '--smoke --smoke-report="' + $Report + '" --smoke-user-data="' + $UserData + '"'
}
