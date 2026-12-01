import { existsSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { defineConfig, type Plugin } from 'vitest/config'

// Runs the paid prompt evals (*.eval.ts), never part of `npm test`. Several source trees can be
// loaded side by side: the current src/ and older copies extracted by topic-switch.ps1 or
// relevance/work-meeting.ps1 under .tmp/eval/. '@shared/…' must resolve inside whichever tree
// is importing it, which a global alias cannot do, so this plugin resolves it per importer (the
// tree root is the path before the importer's first '/src/'). A tree's `db/index` (Electron
// userData + better-sqlite3) becomes a stub serving the replay's working database copy.

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const DB_STUB = '\0eval-replay-db'

function treeOf(importer: string | undefined): string {
  const p = (importer ?? '').replace(/\\/g, '/')
  const at = p.indexOf('/src/')
  return at >= 0 ? p.slice(0, at) : repo
}

function perTree(): Plugin {
  return {
    name: 'eval-per-tree',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (source === 'electron') return join(repo, 'src/main/test-support/electron-stub.ts')
      if (source.startsWith('@shared/')) {
        const base = join(treeOf(importer), 'src/shared', source.slice('@shared/'.length))
        for (const candidate of [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts')])
          if (existsSync(candidate)) return candidate
        return (await this.resolve(base, importer, { skipSelf: true }))?.id ?? null
      }
      if (!importer || !/(^|\/)(index|db)$|^\.\.?\/?$/.test(source)) return null
      const id = (await this.resolve(source, importer, { skipSelf: true }))?.id
      return id && id.replace(/\\/g, '/').endsWith('/src/main/db/index.ts') ? DB_STUB : null
    },
    load(id) {
      if (id !== DB_STUB) return null
      return `export function getDb() {
  const db = globalThis.__sanasReplayDb
  if (!db) throw new Error('eval: no replay database is open')
  return db
}
export function openDb() { return Promise.resolve(getDb()) }
export function closeDb() {}`
    },
  }
}

export default defineConfig({
  root: repo,
  plugins: [perTree()],
  test: {
    include: ['scripts/eval/**/*.eval.ts'],
    testTimeout: 6 * 60 * 60_000,
    fileParallelism: false,
  },
})
