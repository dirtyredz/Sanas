import { createHash } from 'crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'fs'
import { dirname, join } from 'path'
import { DatabaseSync } from 'node:sqlite'
import { RUBRIC } from './rubric'

// The frozen replay dataset: one VACUUMed copy of a COPY of the Sanas database (the source is
// copied first and never opened), then the stored requests, transcript and grounding of the
// chosen meetings read from it. Evaluation tooling, not product code: its read-only SQL lives
// here because no product repository reads these joins.

export type RequestKind =
  'automatic' | 'answer-now' | 'typed' | 'capture' | 'audience' | 'detail' | 'next-point'

export interface Segment {
  id: number
  tStartMs: number
  tEndMs: number
  speaker: number
  isUser: boolean
  text: string
}

/** What a stored prompt says the request was anchored on (recovered, never resent). */
export interface Anchor {
  /** Speaker label as the prompt showed it ("S3", "Me", a name). */
  speaker: string
  text: string
  /** Automatic: questions carried before the newest one. */
  earlier?: { speaker: string; text: string }[]
  /** Automatic: the "answer every question" reference wording was used. */
  reference?: boolean
  /** Answer now: the question was still being spoken. */
  open?: boolean
}

export interface StoredRequest {
  id: number
  meetingId: number
  tMs: number
  clock: string
  kind: RequestKind
  trigger: 'ambient' | 'hotkey'
  purpose: 'answer' | 'next-point'
  requestText: string | null
  sourceSuggestionId: number | null
  contextRevision: number | null
  groundingContextId: number | null
  storedPrompt: string
  storedAnswer: string
  anchor: Anchor | null
  /** First line of the stored current exchange (or the coach background's last line). */
  exchangeFirstLine: string | null
  exchangeAfterLine: string | null
  /** Next point only. */
  coach?: { excerpt: string; reason: 'long' | 'pause'; bounded: boolean }
  /** The rubric's frozen context: transcript in its time bound plus the request text. */
  rubricContext: string
}

export interface MeetingData {
  id: number
  jobId: number
  startedAt: string
  segments: Segment[]
  storedSystem: Record<number, string>
  requests: StoredRequest[]
}

export interface Dataset {
  frozenDb: string
  frozenDbSha256: string
  meetings: MeetingData[]
}

export function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex')
}

/** Freezes `source` (+ its -wal/-shm) once into `frozenPath`. The source is only copied. */
export function freezeDatabase(source: string, frozenPath: string): void {
  if (existsSync(frozenPath)) return
  const tmp = join(dirname(frozenPath), 'freeze-tmp')
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp, { recursive: true })
  const copy = join(tmp, 'source.db')
  copyFileSync(source, copy)
  for (const ext of ['-wal', '-shm'])
    if (existsSync(source + ext)) copyFileSync(source + ext, copy + ext)
  const db = new DatabaseSync(copy)
  db.exec(`VACUUM INTO '${frozenPath.replace(/'/g, "''")}'`)
  db.close()
  const frozen = new DatabaseSync(frozenPath)
  frozen.exec('PRAGMA journal_mode = DELETE')
  frozen.close()
  rmSync(tmp, { recursive: true, force: true })
}

const CAPTURE_MARKER = '[Screen capture]'
const CURRENT =
  "Current exchange (the question being answered and Me's reply so far; answer this):\n"
const BACKGROUND_PREFIX = 'Earlier conversation (background only'

function kindOf(r: Record<string, any>): RequestKind {
  if (r.purpose === 'next-point') return 'next-point'
  if (r.manual_kind === 'typed')
    return String(r.request_text ?? '').startsWith(CAPTURE_MARKER) ? 'capture' : 'typed'
  if (r.manual_kind === 'audience') return 'audience'
  if (r.manual_kind === 'detail') return 'detail'
  return r.trigger === 'ambient' ? 'automatic' : 'answer-now'
}

const line = /^(.+?): ([\s\S]*)$/

/** The anchor a stored automatic / Answer now prompt was built on. */
export function parseAnchor(prompt: string, kind: RequestKind): Anchor | null {
  if (kind === 'answer-now') {
    const m =
      /The most recent question \(Me asked for an answer to it now\):\n([\s\S]*?)\nAnswer THAT question\. /.exec(
        prompt,
      )
    const l = m && line.exec(m[1])
    return l
      ? { speaker: l[1], text: l[2], open: prompt.includes('It may still be cut off') }
      : null
  }
  if (kind === 'automatic') {
    const reference = prompt.includes('It was put to another participant.')
    const single = /Respond to this completed turn:\n([\s\S]*?)\nAnswer THAT turn, /.exec(prompt)
    const l = single && line.exec(single[1])
    if (l) return { speaker: l[1], text: l[2], reference }
    const multi =
      /Questions to answer \(oldest first; the last is the newest\):\n([\s\S]*?)\nThese were asked back to back/.exec(
        prompt,
      )
    if (!multi) return null
    const qs = multi[1]
      .split(/\n(?=\d+\. )/)
      .map((q) => line.exec(q.replace(/^\d+\. /, '')))
      .filter((q): q is RegExpExecArray => q !== null)
      .map((q) => ({ speaker: q[1], text: q[2] }))
    const last = qs.pop()
    return last ? { ...last, earlier: qs, reference } : null
  }
  if (kind === 'next-point') {
    const m = /Question Me is answering:\n([\s\S]*?)\n\nCurrent explanation by Me/.exec(prompt)
    const l = m && line.exec(m[1])
    return l ? { speaker: l[1], text: l[2] } : null
  }
  return null
}

function exchangeLines(prompt: string): { first: string | null; after: string | null } {
  const at = prompt.indexOf(CURRENT)
  const raw = at >= 0 ? prompt.slice(at + CURRENT.length).split('\n')[0] : null
  // Next point: the background ends where the coached question started.
  const bg = prompt.startsWith(BACKGROUND_PREFIX) ? prompt.split('\n\n---\n')[0].split('\n') : []
  return {
    first: raw === '(only the question below so far)' ? '' : raw,
    after: bg.length > 1 ? bg[bg.length - 1] : null,
  }
}

function coachInput(prompt: string): StoredRequest['coach'] {
  const m =
    /Current explanation by Me \((.*?)\):\n([\s\S]*?)\n\nSuggestions already shown/.exec(prompt) ??
    /Current explanation by Me \((.*?)\):\n([\s\S]*?)\n\n/.exec(prompt)
  if (!m) return undefined
  return {
    reason: m[1].includes('for a while') ? 'long' : 'pause',
    excerpt: m[2],
    bounded: m[2].includes(' […] '),
  }
}

/** Reads the chosen meetings from the frozen copy (read-only). */
export function loadDataset(frozenPath: string, meetingIds: readonly number[]): Dataset {
  const db = new DatabaseSync(frozenPath, { readOnly: true })
  try {
    const meetings = meetingIds.map((id): MeetingData => {
      const m = db.prepare('SELECT id, job_id, started_at FROM meetings WHERE id = ?').get(id) as
        Record<string, any> | undefined
      if (!m) throw new Error(`Meeting ${id} is not in the frozen dataset.`)
      const segments = (
        db
          .prepare(
            'SELECT id, t_start_ms, t_end_ms, speaker, is_user, text FROM segments WHERE meeting_id = ? ORDER BY id',
          )
          .all(id) as Record<string, any>[]
      ).map((s) => ({
        id: s.id,
        tStartMs: s.t_start_ms,
        tEndMs: s.t_end_ms,
        speaker: s.speaker,
        isUser: s.is_user === 1,
        text: s.text,
      }))
      const storedSystem: Record<number, string> = {}
      for (const g of db
        .prepare('SELECT id, system FROM suggestion_grounding_contexts WHERE meeting_id = ?')
        .all(id) as Record<string, any>[])
        storedSystem[g.id] = g.system
      const t0 = Date.parse(String(m.started_at).replace(' ', 'T') + 'Z')
      const requests = (
        db
          .prepare(
            `SELECT id, t_ms, trigger, purpose, manual_kind, request_text, source_suggestion_id,
             context_revision, grounding_context_id, prompt_window, text
             FROM suggestions WHERE meeting_id = ? ORDER BY t_ms, id`,
          )
          .all(id) as Record<string, any>[]
      ).map((r): StoredRequest => {
        const kind = kindOf(r)
        const ex = exchangeLines(r.prompt_window)
        const from = r.t_ms + RUBRIC.unprompted.contextFromMs
        const to = r.t_ms + RUBRIC.unprompted.contextToMs
        const context = segments
          .filter((s) => s.tStartMs >= from && s.tStartMs <= to)
          .map((s) => s.text)
          .join(' ')
        return {
          id: r.id,
          meetingId: id,
          tMs: r.t_ms,
          clock: new Date(t0 + r.t_ms).toISOString(),
          kind,
          trigger: r.trigger,
          purpose: r.purpose,
          requestText: r.request_text,
          sourceSuggestionId: r.source_suggestion_id,
          contextRevision: r.context_revision,
          groundingContextId: r.grounding_context_id,
          storedPrompt: r.prompt_window,
          storedAnswer: r.text,
          anchor: parseAnchor(r.prompt_window, kind),
          exchangeFirstLine: ex.first,
          exchangeAfterLine: ex.after,
          ...(kind === 'next-point' ? { coach: coachInput(r.prompt_window) } : {}),
          rubricContext: context + ' ' + (r.request_text ?? ''),
        }
      })
      return { id, jobId: m.job_id, startedAt: m.started_at, segments, storedSystem, requests }
    })
    return { frozenDb: frozenPath, frozenDbSha256: sha256(readFileSync(frozenPath)), meetings }
  } finally {
    db.close()
  }
}
