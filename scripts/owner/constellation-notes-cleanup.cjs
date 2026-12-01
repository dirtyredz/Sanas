// Reader/planner for constellation-notes-cleanup.ps1. Runs under ELECTRON_RUN_AS_NODE (better-sqlite3 is built for Electron).
// Args: <mode: show|apply> <db path> <outDir> [expected before-hash for apply]
// show: opens a COPY readonly-in-practice, writes the diff + archive files. apply: edits the db it is given (the ps1 backs it up first).
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const Database = require('better-sqlite3')

const JOB_ID = 3
// Short durable background kept in always-on Notes; everything else lives in the reference document and past meetings.
const KEPT_NOTES = [
  'JOB BACKGROUND — NUCOWM Work Package Creator (nucowm-app web frontend, nucowm-api backend).',
  'Current work: AS9 writeback (the Constellation/ATLAS integration). Edits made in the app are queued as writeback changes and sent to AS9 by a writeback service, including Work Standards documents.',
  'Systems, write path, retrieval and troubleshooting detail are in the job reference document and past meetings; use those, and do not steer the conversation toward this topic unless it is raised.',
].join('\n')
// Dropped: any slide-numbered deck item ("N: ...") or one that steers toward the writeback/AS9 work regardless of topic.
const STEERING =
  /^[0-9]+:|writeback|AS9|\bOLE\b|\bINSERT\b|\bUPDATE\b|\bDELETE\b|dispatch|\b202\b|boomi|\bsync|work standard/i

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')
const fence = (s) => '```text\n' + s + '\n```'

function plan(job) {
  const items = job.talking_points.split(/\r?\n/).filter((l) => l.trim())
  const keptItems = items.filter((l) => !STEERING.test(l))
  const droppedItems = items.filter((l) => STEERING.test(l))
  return { notes: KEPT_NOTES, talking: keptItems.join('\n'), droppedItems, keptItems }
}

const [mode, dbPath, outDir, expectHash] = process.argv.slice(2)
const db = new Database(dbPath, mode === 'show' ? { readonly: false } : {})
try {
  const job = db
    .prepare('SELECT id, name, notes, talking_points FROM jobs WHERE id = ?')
    .get(JOB_ID)
  if (!job) throw new Error(`job ${JOB_ID} not found`)
  const p = plan(job)
  const beforeHash = sha(job.notes + '\u0000' + job.talking_points)
  if (mode === 'apply') {
    if (beforeHash !== expectHash)
      throw new Error('job 3 changed since the diff was produced; re-run show and re-review')
    db.prepare('UPDATE jobs SET notes = ?, talking_points = ? WHERE id = ?').run(
      p.notes,
      p.talking,
      JOB_ID,
    )
    console.log(
      `applied: notes ${job.notes.length} -> ${p.notes.length} chars, talking points ${job.talking_points.length} -> ${p.talking.length} chars`,
    )
  } else {
    fs.mkdirSync(outDir, { recursive: true })
    const diff = [
      `# Job ${JOB_ID} (${job.name}) — always-on Notes and Talking points cleanup (SHOW ONLY, nothing applied)`,
      '',
      `before-hash: ${beforeHash}`,
      `Notes: ${job.notes.length} -> ${p.notes.length} chars. Talking points: ${job.talking_points.length} chars (${p.droppedItems.length + p.keptItems.length} items) -> ${p.talking.length} chars (${p.keptItems.length} items).`,
      '',
      '## Notes — BEFORE (exact)',
      fence(job.notes),
      '',
      '## Notes — AFTER (exact)',
      fence(p.notes),
      '',
      '## Talking points — BEFORE (exact)',
      fence(job.talking_points),
      '',
      '## Talking points — AFTER (exact)',
      fence(p.talking || '(empty: every item steered to writeback/AS9)'),
      '',
      '## Talking points removed',
      ...p.droppedItems.map((l) => `- ${l}`),
      '',
    ].join('\n')
    const archive = [
      `# Job ${JOB_ID} (${job.name}) — removed always-on text (exact), archived ${new Date().toISOString()}`,
      '',
      '## Notes (full original)',
      fence(job.notes),
      '',
      '## Talking points removed',
      fence(p.droppedItems.join('\n')),
      '',
    ].join('\n')
    const diffPath = path.join(outDir, 'notes-cleanup-diff.md')
    const archivePath = path.join(outDir, 'notes-archive.md')
    fs.writeFileSync(diffPath, diff)
    fs.writeFileSync(archivePath, archive)
    console.log(`before-hash=${beforeHash}`)
    console.log(`diff: ${diffPath} (${fs.statSync(diffPath).size} bytes)`)
    console.log(`archive: ${archivePath} (${fs.statSync(archivePath).size} bytes)`)
  }
} finally {
  db.close()
}
