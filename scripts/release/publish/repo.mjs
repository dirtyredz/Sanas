import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// The one definition of the GitHub repo that releases are published to and installed from:
// electron-builder.yml's `publish` block. Release scripts read it here instead of hardcoding it.
const configPath = fileURLToPath(new URL('../../../electron-builder.yml', import.meta.url))

// Node builtins only: the release workflow's `version` job runs without `npm ci`, so this
// reads the three scalar keys of the top-level `publish:` block instead of loading a YAML parser.
function publishBlock(text) {
  const lines = text.split(/\r?\n/)
  const starts = lines.flatMap((l, i) => (/^publish:\s*(#.*)?$/.test(l) ? [i] : []))
  if (starts.length !== 1) return {}
  const block = {}
  for (const line of lines.slice(starts[0] + 1)) {
    if (/^\S/.test(line)) break
    const m = /^\s+(provider|owner|repo):\s*([^\s#]+)\s*(#.*)?$/.exec(line)
    if (m) block[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return block
}

export function releaseRepo(path = configPath) {
  const publish = publishBlock(readFileSync(path, 'utf8'))
  if (publish.provider !== 'github' || !publish.owner || !publish.repo)
    throw new Error('electron-builder.yml publish must name a github owner and repo')
  return { owner: publish.owner, repo: publish.repo, slug: publish.owner + '/' + publish.repo }
}

// `node repo.mjs` prints owner/repo for the PowerShell owner scripts.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  console.log(releaseRepo().slug)
