// Which running processes could have the Sanas profile open: the packaged Sanas.exe, or an unpackaged
// electron.exe / node.exe whose command line references sanas (this repo, a worktree, the profile dir).
const { execFileSync } = require('node:child_process')

/** `procs`: [{ pid, name, commandLine }]. `selfPid` (the seeder's own electron.exe) is never blocking. */
function findBlockingProcesses(procs, selfPid = process.pid) {
  return procs.filter((p) => {
    if (p.pid === selfPid) return false
    if (/^sanas(\.exe)?$/i.test(p.name ?? '')) return true
    return /^(electron|node)(\.exe)?$/i.test(p.name ?? '') && /sanas/i.test(p.commandLine ?? '')
  })
}

function listProcesses() {
  const out = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      'Get-CimInstance Win32_Process | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress',
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
  const rows = JSON.parse(out)
  return (Array.isArray(rows) ? rows : [rows]).map((r) => ({
    pid: r.ProcessId,
    name: r.Name,
    commandLine: r.CommandLine,
  }))
}

module.exports = { findBlockingProcesses, listProcesses }
