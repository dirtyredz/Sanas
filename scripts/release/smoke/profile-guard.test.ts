import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const scriptsDir = join(__dirname, '../..')
const guard = join(__dirname, 'profile-guard.ps1')
const isWindows = process.platform === 'win32'

function launchers(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return launchers(path)
    return /\.(ps1|mjs|cjs|js)$/.test(name) && !name.endsWith('.test.ts') ? [path] : []
  })
}

describe('checked-in scripts never open the real profile', () => {
  const files = launchers(scriptsDir).filter((p) => p !== __filename)

  // A packaged Sanas.exe ignores --user-data-dir, so "isolating" with it opens %APPDATA%\sanas.
  it.each(files.map((p) => [relative(scriptsDir, p), p]))(
    '%s does not use --user-data-dir',
    (_n, path) => {
      expect(readFileSync(path, 'utf8')).not.toMatch(/--user-data-dir/)
    },
  )

  // Every script that starts the packaged exe must redirect with --smoke-user-data or declare a deliberate
  // real-profile run with a `# REAL-PROFILE:` marker.
  it.each(files.map((p) => [relative(scriptsDir, p), p]))(
    '%s redirects or declares real-profile use',
    (_n, path) => {
      const text = readFileSync(path, 'utf8')
      const launchesPackaged =
        /Sanas\.exe/.test(text) &&
        /(Start-Process|FileName\s*=|spawn\(|execFile\w*\()[^\n]*\$?\bexe\b/.test(text)
      if (!launchesPackaged) return
      expect(
        /Get-IsolatedSanasArguments|--smoke-user-data/.test(text) || /# REAL-PROFILE:/.test(text),
      ).toBe(true)
    },
  )
})

describe.skipIf(!isWindows)('profile-guard.ps1', { timeout: 120_000 }, () => {
  const run = (path: string, real: string) =>
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `$ErrorActionPreference='Stop'; . '${guard}'; Assert-NotRealProfile '${path}' '${real}'; 'ok'`,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 },
    ).trim()

  it('refuses the real profile and anything inside it', () => {
    expect(() =>
      run('C:\\Users\\x\\AppData\\Roaming\\sanas', 'C:\\Users\\x\\AppData\\Roaming\\sanas'),
    ).toThrow(/real profile/)
    expect(() =>
      run('C:\\Users\\x\\AppData\\Roaming\\SANAS\\sub\\', 'C:\\Users\\x\\AppData\\Roaming\\sanas'),
    ).toThrow(/real profile/)
    expect(() => run('', 'C:\\Users\\x\\AppData\\Roaming\\sanas')).toThrow(/isolated profile path/)
  })

  it('accepts a throwaway profile, including a sibling with the same prefix', () => {
    expect(run('C:\\work\\.tmp\\smoke\\user-data', 'C:\\Users\\x\\AppData\\Roaming\\sanas')).toBe(
      'ok',
    )
    expect(
      run(
        'C:\\Users\\x\\AppData\\Roaming\\sanas-backups\\a',
        'C:\\Users\\x\\AppData\\Roaming\\sanas',
      ),
    ).toBe('ok')
  })
})
