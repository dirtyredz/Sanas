// Reader/planner for constellation-notes-trim2.ps1. Runs under ELECTRON_RUN_AS_NODE (better-sqlite3 is built for Electron).
// Args: <mode: show|apply> <db path> <outDir> [expected before-hash for apply]
// Edits only job 3 Notes, and only when they are exactly the text left by constellation-notes-cleanup. Talking points are never touched.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const Database = require('better-sqlite3')

const JOB_ID = 3
const LINE_1 =
  'JOB BACKGROUND — NUCOWM Work Package Creator (nucowm-app web frontend, nucowm-api backend).'
const LINE_3 =
  'Systems, write path, retrieval and troubleshooting detail are in the job reference document and past meetings; use those, and do not steer the conversation toward this topic unless it is raised.'
const EXPECTED_NOTES = [
  LINE_1,
  'Current work: AS9 writeback (the Constellation/ATLAS integration). Edits made in the app are queued as writeback changes and sent to AS9 by a writeback service, including Work Standards documents.',
  LINE_3,
].join('\n')
const NEW_NOTES = [
  LINE_1,
  'Background: this job includes the Constellation/ATLAS integration and related NUCOWM systems; it is background knowledge, not the topic of any given meeting.',
  LINE_3,
].join('\n')

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex')
const fence = (s) => '```text\n' + s + '\n```'

const [mode, dbPath, outDir, expectHash] = process.argv.slice(2)
const db = new Database(dbPath)
try {
  const job = db
    .prepare('SELECT id, name, notes, talking_points FROM jobs WHERE id = ?')
    .get(JOB_ID)
  if (!job) throw new Error(`job ${JOB_ID} not found`)
  if (job.notes !== EXPECTED_NOTES)
    throw new Error(
      'job 3 Notes are not the known post-cleanup text; refusing (see notes-trim2-diff.md if present)',
    )
  const beforeHash = sha(job.notes + '\u0000' + job.talking_points)
  const afterHash = sha(NEW_NOTES + '\u0000' + job.talking_points)
  if (mode === 'apply') {
    if (beforeHash !== expectHash)
      throw new Error('job 3 changed since the diff was produced; re-run show and re-review')
    db.prepare('UPDATE jobs SET notes = ? WHERE id = ?').run(NEW_NOTES, JOB_ID)
    console.log(
      `applied: notes ${job.notes.length} -> ${NEW_NOTES.length} chars; talking points untouched; after-hash=${afterHash}`,
    )
  } else {
    fs.mkdirSync(outDir, { recursive: true })
    const diff = [
      `# Job ${JOB_ID} (${job.name}) — Notes trim 2 (SHOW ONLY, nothing applied)`,
      '',
      `before-hash: ${beforeHash}`,
      `after-hash: ${afterHash}`,
      `Notes: ${job.notes.length} -> ${NEW_NOTES.length} chars. Talking points unchanged (${job.talking_points.length} chars).`,
      `Notes sha256 before: ${sha(job.notes)}`,
      `Notes sha256 after: ${sha(NEW_NOTES)}`,
      '',
      '## Notes — BEFORE (exact)',
      fence(job.notes),
      '',
      '## Notes — AFTER (exact)',
      fence(NEW_NOTES),
      '',
    ].join('\n')
    const diffPath = path.join(outDir, 'notes-trim2-diff.md')
    fs.writeFileSync(diffPath, diff)
    console.log(`before-hash=${beforeHash}`)
    console.log(`after-hash=${afterHash}`)
    console.log(`diff: ${diffPath} (${fs.statSync(diffPath).size} bytes)`)
  }
} finally {
  db.close()
}
