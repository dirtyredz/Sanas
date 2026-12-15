// Planner/writer for seed-job7-glossary.ps1. Runs under ELECTRON_RUN_AS_NODE (better-sqlite3 is built for Electron).
// Args: <mode: show|apply> <db path>
// show: reads the db it is given (the ps1 hands it a COPY) and prints what would be added.
// apply: inserts the missing terms into the db it is given (the ps1 backs it up first), then reads them back.
// Writes only `glossary` rows (job_id, term, note), the columns db/repos/job/glossary.ts inserts. Never touches `jobs`.

const JOB_ID = 7
const JOB_NAME = 'CBC'
// Verified CBC people and system names from the job's own context and the 2026-12-15 meeting review.
// Colleagues and systems only; no plan-member names or PHI. Notes reach assistant prompts, so only
// unambiguous acronym expansions carry one.
const TERMS = [
  ['CBC', ''],
  ['Datasource', ''],
  ['ReportSource', ''],
  ['Control Source', ''],
  ['Leave', ''],
  ['RAG', 'retrieval-augmented generation'],
  ['BAA', 'Business Associate Agreement'],
  ['HIPAA', ''],
  ['PHI', 'protected health information'],
  ['EOI', 'Evidence of Insurability'],
  ['QLE', 'Qualifying Life Event'],
  ['Brandon', ''],
  ['Robin', ''],
  ['Leslie', ''],
  ['Shubh', ''],
  ['Ken', ''],
  ['Howard', ''],
]

/** Which TERMS job `jobId` lacks (case-insensitive), without writing. Throws if the job is not the expected one. */
function planSeed(db, jobId = JOB_ID, expectName = JOB_NAME, terms = TERMS) {
  const job = db.prepare('SELECT id, name FROM jobs WHERE id = ?').get(jobId)
  if (!job) throw new Error(`job ${jobId} not found`)
  if (job.name !== expectName)
    throw new Error(
      `job ${jobId} is named "${job.name}", expected "${expectName}"; nothing written`,
    )
  const have = new Set(
    db
      .prepare('SELECT term FROM glossary WHERE job_id = ?')
      .all(jobId)
      .map((r) => r.term.toLowerCase()),
  )
  const add = terms.filter(([term]) => !have.has(term.toLowerCase()))
  const skip = terms.filter(([term]) => have.has(term.toLowerCase()))
  return { job, add, skip }
}

/** Inserts the missing terms in one transaction and verifies by reading back. Returns the plan. */
function applySeed(db, jobId = JOB_ID, expectName = JOB_NAME, terms = TERMS) {
  const plan = planSeed(db, jobId, expectName, terms)
  const insert = db.prepare('INSERT INTO glossary (job_id, term, note) VALUES (?, ?, ?)')
  db.transaction(() => {
    for (const [term, note] of plan.add) insert.run(jobId, term, note)
  })()
  const rows = db.prepare('SELECT term FROM glossary WHERE job_id = ?').all(jobId)
  const missing = terms.filter(
    ([term]) => rows.filter((r) => r.term.toLowerCase() === term.toLowerCase()).length !== 1,
  )
  const after = db.prepare('SELECT name FROM jobs WHERE id = ?').get(jobId)
  if (missing.length > 0)
    throw new Error(`read-back: not exactly one row for ${missing.map(([t]) => t).join(', ')}`)
  if (!after || after.name !== expectName) throw new Error('read-back: job name changed')
  return { ...plan, total: rows.length }
}

module.exports = { JOB_ID, JOB_NAME, TERMS, planSeed, applySeed }

if (require.main === module) {
  const [mode, dbPath] = process.argv.slice(2)
  if (mode !== 'show' && mode !== 'apply') {
    console.error('usage: seed-job7-glossary.cjs <show|apply> <db path>')
    process.exit(2)
  }
  const Database = require('better-sqlite3')
  const db = new Database(dbPath, { fileMustExist: true })
  try {
    db.pragma('foreign_keys = ON')
    const result = mode === 'apply' ? applySeed(db) : planSeed(db)
    console.log(`job ${result.job.id} "${result.job.name}" (name is never changed)`)
    for (const [term, note] of result.add)
      console.log(`${mode === 'apply' ? 'added' : 'would add'}: ${term}${note ? ` (${note})` : ''}`)
    for (const [term] of result.skip) console.log(`already present: ${term}`)
    console.log(
      mode === 'apply'
        ? `applied: ${result.add.length} added, ${result.skip.length} already present; read-back OK, job ${JOB_ID} has ${result.total} terms`
        : `show: ${result.add.length} to add, ${result.skip.length} already present; nothing written`,
    )
  } catch (e) {
    console.error(`error: ${e instanceof Error ? e.message : String(e)}`)
    process.exitCode = 2
  } finally {
    db.close()
  }
}
