// The run store: how the jobs of one workflow run hand files to each other on the ANU runner without
// GitHub Actions artifacts (the artifact quota is exhausted; owner ruling 2026-11-25: GitHub only inside
// its free allowance, everything else on ANU). Pattern from command-deck scripts/ci/run-store.js.
//
//   node scripts/ci/run-store.mjs put --name <n> --from <path>... [--dry-run]
//   node scripts/ci/run-store.mjs get --name <n> --to <dir> --key <k> [--dry-run]
//
// Layout: <SANAS_CI_CACHE>\runs\<run id>-<attempt>\<name>\<files>. Files named by `--from` (a `*` is
// allowed in the last segment) are stored flat by base name. `put` prints `key=<run id>-<attempt>` (also to
// GITHUB_OUTPUT) so a later job, or a later attempt, can `get` exactly it. Every successful `put` also
// deletes run folders older than 3 days or beyond the newest 10 (never the one it writes into).
// Each verb logs and ends "OK" or "FAILED: <reason>" (exit 0 or 1).

import { appendFileSync } from 'node:fs'
import { cp, mkdir, readdir, rm, stat } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'

export const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000
export const KEEP_NEWEST = 10
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const KEY = /^\d{1,20}-\d{1,4}$/

const fail = (message) => new Error(message)

export function runKey(env) {
  const key = `${env.GITHUB_RUN_ID ?? ''}-${env.GITHUB_RUN_ATTEMPT ?? ''}`
  if (!KEY.test(key)) throw fail('GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT are required')
  return key
}

export function runsRoot(env) {
  if (!env.SANAS_CI_CACHE) throw fail('SANAS_CI_CACHE is not set (not the ANU runner?)')
  return join(resolve(env.SANAS_CI_CACHE), 'runs')
}

export function storePath(root, key, name) {
  if (!KEY.test(key ?? '')) throw fail(`not a run key: ${key}`)
  if (!NAME.test(name ?? '')) throw fail(`not a store name: ${name}`)
  return join(root, key, name)
}

/** Run folders to delete: older than `maxAgeMs` or beyond the newest `keep`. Entries are `{key, mtimeMs}`. */
export function selectPrune(entries, { now, maxAgeMs = MAX_AGE_MS, keep = KEEP_NEWEST }) {
  const sorted = entries.filter((e) => KEY.test(e.key)).sort((a, b) => b.mtimeMs - a.mtimeMs)
  return sorted.filter((e, i) => i >= keep || now - e.mtimeMs > maxAgeMs).map((e) => e.key)
}

async function expand(source) {
  const base = basename(source)
  if (!base.includes('*')) return [source]
  const pattern = new RegExp(`^${base.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`)
  const names = await readdir(dirname(source)).catch(() => [])
  return names.filter((n) => pattern.test(n)).map((n) => join(dirname(source), n))
}

const exists = (p) =>
  stat(p).then(
    () => true,
    () => false,
  )

async function put({ root, key, name, from, dryRun, log }) {
  if (!from.length) throw fail('--from is required')
  const dest = storePath(root, key, name)
  const sources = []
  for (const spec of from)
    for (const found of await expand(spec)) if (await exists(found)) sources.push(found)
  if (!sources.length) throw fail(`nothing to store for ${name}: ${from.join(', ')}`)
  log(`${dryRun ? 'would store' : 'storing'} ${name} in ${dest}`)
  sources.forEach((s) => log(`  ${s}`))
  if (dryRun) return
  await rm(dest, { recursive: true, force: true })
  await mkdir(dest, { recursive: true })
  for (const source of sources) await cp(source, join(dest, basename(source)), { recursive: true })
  const entries = []
  for (const d of await readdir(root, { withFileTypes: true })) {
    if (d.isDirectory() && d.name !== key)
      entries.push({ key: d.name, mtimeMs: (await stat(join(root, d.name))).mtimeMs })
  }
  for (const old of selectPrune(entries, { now: Date.now() })) {
    log(`  removing old run folder ${old}`)
    await rm(join(root, old), { recursive: true, force: true })
  }
}

async function get({ root, key, name, to, dryRun, log }) {
  if (!to) throw fail('--to is required')
  const source = storePath(root, key, name)
  if (!(await exists(source)))
    throw fail(
      `the run store has no ${name} for run ${key} (${source}); it may have expired (3 days) or never been stored`,
    )
  if (!(await readdir(source)).length) throw fail(`${name} for run ${key} is empty`)
  log(`${dryRun ? 'would fetch' : 'fetching'} ${name} of run ${key} into ${to}`)
  if (dryRun) return
  await mkdir(to, { recursive: true })
  await cp(source, to, { recursive: true })
}

export async function main(argv, env = process.env, log = console.log) {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      from: { type: 'string', multiple: true, default: [] },
      to: { type: 'string' },
      key: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
  })
  const [verb] = positionals
  const root = runsRoot(env)
  const common = { root, name: values.name, dryRun: values['dry-run'], log }
  if (verb === 'put') {
    const key = values.key ?? runKey(env)
    await put({ ...common, key, from: values.from })
    log(`key=${key}`)
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `key=${key}\n`)
  } else if (verb === 'get') {
    await get({ ...common, key: values.key, to: values.to })
  } else {
    throw fail('usage: run-store.mjs put|get ...')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    () => console.log('OK'),
    (error) => {
      console.log(`FAILED: ${error.message}`)
      process.exit(1)
    },
  )
}
