// Read-only answer-speed comparison on the installed app's real profile. It only copies the DB
// (with -wal/-shm) and, once a meeting qualifies, the main logs to one scratch folder under .tmp
// (deleted on exit), then reads the copies; it never writes the profile and never launches Sanas. Usage: node answer-speed-compare.mjs [--dry-run] [--wait <minutes>] [--pool]
//   [--profile <dir>] [--install-utc "YYYY-MM-DD HH:MM:SS"]
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import {
  BASELINE_MEETING_ID,
  INSTALL_UTC,
  baselineFrom,
  endedSince,
  parseLatencyLines,
  pickMeetings,
  renderReport,
  summarizeMeeting,
  verdict,
} from './answer-speed-metrics.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
const args = process.argv.slice(2)
const flag = (n) => args.includes(n)
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
const profile = opt('--profile', '\\\\localhost\\C$\\Users\\dirty\\AppData\\Roaming\\sanas')
const installUtc = opt('--install-utc', INSTALL_UTC)
const waitMinutes = Number(opt('--wait', 0))
const log = (m) => console.log(`${new Date().toTimeString().slice(0, 8)} ${m}`)

const scratch = join(root, '.tmp', 'answer-speed', new Date().toISOString().replace(/[:.]/g, '-'))

/** Copies the small DB files, replacing the previous copy in the one scratch folder. */
function copyDb() {
  mkdirSync(scratch, { recursive: true })
  for (const f of ['sanas.db', 'sanas.db-wal', 'sanas.db-shm']) {
    rmSync(join(scratch, f), { force: true })
    if (existsSync(join(profile, f))) copyFileSync(join(profile, f), join(scratch, f))
  }
  return scratch
}

/** Copies the large main logs; called only once a meeting is worth measuring. */
function copyLogs() {
  const logs = join(profile, 'logs')
  const names = existsSync(logs) ? readdirSync(logs).filter((n) => /\.log(\.\d+)?$/.test(n)) : []
  for (const n of names) copyFileSync(join(logs, n), join(scratch, n))
  return names
}

function readMeetings(dest) {
  const db = new DatabaseSync(join(dest, 'sanas.db'), { readOnly: true })
  try {
    return db
      .prepare('SELECT id, started_at, ended_at FROM meetings')
      .all()
      .map((r) => ({ ...r }))
  } finally {
    db.close()
  }
}

function measure(dest, names, chosen) {
  const records = names.flatMap((n) => parseLatencyLines(readFileSync(join(dest, n), 'utf8')))
  const ids = new Set(chosen.map((m) => m.id))
  const summary = summarizeMeeting(records.filter((r) => ids.has(r.meetingId)))
  const baseline = baselineFrom(records.filter((r) => r.meetingId === BASELINE_MEETING_ID))
  const result = verdict(summary, baseline)
  return { meetings: chosen, summary, baseline, result, installUtc }
}

try {
  if (flag('--dry-run')) {
    const dest = copyDb()
    const names = copyLogs()
    const meetings = readMeetings(dest)
    const records = names.flatMap((n) => parseLatencyLines(readFileSync(join(dest, n), 'utf8')))
    const base = baselineFrom(records.filter((r) => r.meetingId === BASELINE_MEETING_ID))
    log(
      `Dry run: copied profile to ${dest} (${names.length} log file(s)); ${meetings.length} meetings; ${records.length} latency records.`,
    )
    log(
      `Ended meetings after ${installUtc} UTC: ${
        endedSince(meetings, installUtc)
          .map((m) => m.id)
          .join(', ') || 'none yet'
      }.`,
    )
    log(
      `Meeting ${BASELINE_MEETING_ID} baseline: n=${base.n}, median=${base.median} ms, p90=${base.p90} ms (reported ${base.reportedMs} ms).`,
    )
    log('Dry run wrote nothing outside .tmp and launched nothing; the scratch copy is deleted.')
  } else {
    const deadline = Date.now() + waitMinutes * 60_000
    let outcome = null
    for (;;) {
      const dest = copyDb()
      const chosen = pickMeetings(readMeetings(dest), installUtc, flag('--pool'))
      if (chosen.length) {
        outcome = measure(dest, copyLogs(), chosen)
        break
      }
      if (!waitMinutes || Date.now() >= deadline) break
      log('No ended meeting after the install yet; polling again in 30 s.')
      await new Promise((r) => setTimeout(r, 30_000))
    }
    if (!outcome) {
      log(
        `FAILED: no ended meeting started after ${installUtc} UTC${waitMinutes ? ` within ${waitMinutes} min` : ''}.`,
      )
      process.exitCode = 1
    } else {
      const report = renderReport(outcome)
      const file = join(root, '.tmp', 'answer-speed', 'answer-speed-installed.md')
      writeFileSync(file, report)
      log(`Report: ${resolve(file)}`)
      log(`VERDICT: ${outcome.result.result} (${outcome.result.reason})`)
      if (outcome.result.result === 'FAIL') process.exitCode = 2
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
