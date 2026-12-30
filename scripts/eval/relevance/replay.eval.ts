import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs'
import { join, resolve } from 'path'
import { pathToFileURL } from 'url'
import { DatabaseSync } from 'node:sqlite'
import { it } from 'vitest'
import {
  freezeDatabase,
  loadDataset,
  sha256,
  type Dataset,
  type MeetingData,
  type StoredRequest,
} from './dataset'
import { a2Report, type A2Row } from './a2-report'
import {
  pastEvidence,
  retrievesAllLanes,
  type PastEvidenceModules,
  type PastRetrieval,
} from './past-evidence'
import { RUBRIC, scoreAnswer, summarize, type RateSummary, type RowScore } from './rubric'

// Work-meeting relevance replay (docs/plans/relevance-ask-chat-screenshots.md, Validation).
// Rebuilds every stored request of the frozen meetings through the PRODUCTION builders of one
// source tree (EVAL_REPLAY_TREE, extracted at a git SHA by work-meeting.ps1), runs it through
// that tree's AssistantProvider, and scores the answers with the frozen rubric. Old prompts are
// never resent: stored prompts only supply what the live state machine decided (which turn or
// question a request was anchored on), which the database does not keep otherwise.
//   EVAL_REPLAY_MODE      run | summary
//   EVAL_REPLAY_TREE/SHA/REF/RUN   the tree to replay and its identity
//   EVAL_REPLAY_OUT       output folder;  EVAL_REPLAY_DATA  dataset folder (frozen.db)
//   EVAL_REPLAY_SOURCE    database copy to freeze from (copied, never opened)
//   EVAL_REPLAY_MEETINGS  comma list, first is the target (default 72,71: 71 is the AS9 control)
//   EVAL_REPLAY_ANSWERS   JSON {"<suggestion id>": "<answer>"} scored instead of provider calls
//   EVAL_DRY=1            no provider calls: stored historical answers stand in (fidelity run)
//   EVAL_PM_DIAG          JSONL path: each row's past-meeting retrieval (own text, exchange, search, hits)
//   EVAL_ANSWER_MODEL / EVAL_NUDGE_MODEL / EVAL_WHISPER_MODE; ANTHROPIC_API_KEY (+ WORKSPACE_ID)

const env = process.env
const mode = env.EVAL_REPLAY_MODE ?? 'run'
const out = resolve(env.EVAL_REPLAY_OUT ?? '.tmp/eval/relevance/adhoc')
const dataDir = resolve(env.EVAL_REPLAY_DATA ?? '.tmp/eval/relevance/dataset')
const meetingIds = (env.EVAL_REPLAY_MEETINGS ?? '72,71').split(',').map(Number)
const ABLATED = new Set([871, 873, 902])
const WINDOW_LINES = 200 // live-session.ts WINDOW_LINES
/** A final reaches the live window about this long after its end (fitted on meeting 72's
 *  stored prompts: 750 ms reproduces the most windows). */
const FINAL_LAG_MS = 750
/** An answer enters the told/recent ledgers when it completes, not when it was requested. */
const SHOWN_LAG_MS = 8000

const settings = {
  anthropicApiKey: env.ANTHROPIC_API_KEY ?? '',
  anthropicWorkspaceId: env.ANTHROPIC_WORKSPACE_ID ?? '',
  nudgeModel: env.EVAL_NUDGE_MODEL || 'claude-sonnet-5-5',
  answerModel: env.EVAL_ANSWER_MODEL || 'claude-opus-5-5',
  classifierModel: 'claude-haiku-5-5',
  whisperMode: (env.EVAL_WHISPER_MODE || 'full') as 'full' | 'smart' | 'points',
  nudgeCooldownSec: 5,
  coachWhileTalking: true,
}
const publicSettings = { ...settings, anthropicApiKey: undefined, anthropicWorkspaceId: undefined }

/** Inputs the replay cannot recover exactly, stated rather than invented. */
const GLOBAL_LIMITS = [
  'Turn assembly and classifier verdicts are not replayed: each automatic / Answer now / next-point anchor (turn text, speaker, carried questions, exchange start) is recovered from the stored prompt of that request.',
  'Transcript window: the last 200 stored finals with t_end_ms + 750 ms <= the request time (live: finals received by then; the lag is fitted, not stored).',
  'Same-job evidence is recomputed synchronously with the production query; live retrieval had a 10/25 ms freeze budget and could have sent none.',
  'Trees with the past-meeting gate (liveRetrieval) also retrieve for typed and Next point requests, as production does; older trees retrieve for automatic and Answer now only.',
  "Told/recent ledgers hold this replay's own earlier answers from 8 s after their request (live: on completion; the lag is assumed).",
  'Meeting 71 (control) retrieval can see meeting 72, which was held later; its stored transcript differs from what its live prompts showed (segments rewritten after the meeting), so exchange starts fall back to the newest line.',
  'Screenshots were never stored: rows 871, 873, 902 are a text-only ablation of the production capture request (image removed).',
]

type Mod = Record<string, any>
interface Tree {
  root: string
  load(rel: string): Promise<Mod>
}

function tree(root: string): Tree {
  return { root, load: (rel) => import(pathToFileURL(join(root, rel)).href) }
}

/** The better-sqlite3 surface the repositories use, over node:sqlite (as the repo tests do). */
function openWorkingDb(path: string): { db: any; close(): void } {
  const sqlite = new DatabaseSync(path)
  sqlite.exec('PRAGMA foreign_keys = ON')
  const db = {
    name: path,
    prepare: (sql: string) => sqlite.prepare(sql),
    exec: (sql: string) => sqlite.exec(sql),
    pragma: (sql: string, opts?: { simple: boolean }) => {
      if (opts?.simple) return Object.values(sqlite.prepare(`PRAGMA ${sql}`).get()!)[0]
      return sqlite.prepare(`PRAGMA ${sql}`).all()
    },
    transaction:
      (fn: (...a: unknown[]) => unknown) =>
      (...a: unknown[]) => {
        sqlite.exec('BEGIN')
        try {
          const result = fn(...a)
          sqlite.exec('COMMIT')
          return result
        } catch (e) {
          sqlite.exec('ROLLBACK')
          throw e
        }
      },
  }
  return { db, close: () => sqlite.close() }
}

interface ReplayRow {
  id: number
  meetingId: number
  clock: string
  kind: StoredRequest['kind']
  ablation: string | null
  requestText: string | null
  model: string | null
  promptChars: number
  promptSha256: string | null
  /** The rebuilt user content equals the stored one (with / without the evidence block). */
  promptMatchesStored: boolean
  promptMatchesStoredExceptEvidence: boolean
  unavailable: string[]
  /** The meeting's frozen assistance mode in this tree (null: the tree predates modes). */
  assistanceMode: string | null
  /** A2: what the builder included from the reference doc and past meetings (detail: its source's). */
  sourcePull: A2Row['sourcePull']
  /** A2: the text of the reference sections that record names (null: not recorded). */
  pulledText: A2Row['pulledText']
  /** Past-meeting passages that reached the prompt (null: this row did not retrieve). */
  pastHits: A2Row['pastHits']
  answer: string | null
  error: string | null
  score: RowScore | null
  storedAnswer: string
  storedScore: RowScore
}

const EVIDENCE = '\n\nHistorical same-job evidence'
const withoutEvidence = (p: string): string =>
  p.includes(EVIDENCE) ? p.slice(0, p.indexOf(EVIDENCE)) : p

async function replayTree(
  t: Tree,
  data: Dataset,
  answers: Record<string, string> | null,
): Promise<object> {
  const L = async (rel: string, name: string): Promise<any> => {
    const m = await t.load(rel)
    if (!(name in m)) throw new Error(`${rel} has no export ${name} in this tree`)
    return m[name]
  }
  const runMigrations = await L('src/main/db/migrations/index.ts', 'runMigrations')
  const MeetingPrompts = await L(
    'src/main/services/meetings/assist/meeting-prompts.ts',
    'MeetingPrompts',
  )
  const getMeetingContext = await L(
    'src/main/db/repos/meeting/meeting-context.ts',
    'getMeetingContext',
  )
  const speakerNameMap = await L('src/main/db/repos/transcript/speakers.ts', 'speakerNameMap')
  const listGlossary = await L('src/main/db/repos/job/glossary.ts', 'listGlossary')
  const getJob = await L('src/main/db/repos/job/jobs.ts', 'getJob')
  const getMeeting = await L('src/main/db/repos/meeting/meetings.ts', 'getMeeting')
  const isUnsortedJob = await L('src/shared/jobs/unsorted.ts', 'isUnsortedJob')
  const gatePath = 'src/main/services/assistant/relevance/past-meeting-gate.ts'
  const past: PastEvidenceModules = {
    policy: await t.load('src/main/services/history/live/policy.ts'),
    hits: await t.load('src/main/services/history/live/hits.ts'),
    excerpts: await t.load('src/main/services/history/live/excerpts.ts'),
    gate: existsSync(join(t.root, gatePath)) ? await t.load(gatePath) : null,
  }
  const CoverageLedger = await L(
    'src/main/services/assistant/coach/coverage/ledger.ts',
    'CoverageLedger',
  )
  const ShownLedger = await L(
    'src/main/services/assistant/answer-context/shown-ledger.ts',
    'ShownLedger',
  )
  const requests = await t.load(
    'src/main/services/meetings/assist/suggestion/suggestion-requests.ts',
  )
  const manualRequest = await L(
    'src/main/services/meetings/assist/manual/manual-requests.ts',
    'manualRequest',
  )
  const detailSource = await L(
    'src/main/db/repos/suggestion/suggestion-grounding.ts',
    'detailSource',
  )
  const speakerLabel = await L('src/main/services/turns/transcript-format.ts', 'speakerLabel')
  const provider = await L('src/main/services/assistant/provider/claude.ts', 'claudeProvider')
  // trees that predate private input have no composer: they sent userContent as built
  const runInput = 'src/main/services/meetings/assist/suggestion/run-input.ts'
  const providerUserContent = existsSync(join(t.root, runInput))
    ? await L(runInput, 'providerUserContent')
    : (built: { userContent: string }) => built.userContent

  const meetings: object[] = []
  const rows: ReplayRow[] = []
  const g = globalThis as { __sanasReplayDb?: unknown }
  for (const meeting of data.meetings) {
    // Each meeting gets a fresh working copy migrated by THIS tree, so no state leaks.
    const workPath = join(
      out,
      'work',
      `${env.EVAL_REPLAY_SHA}-r${env.EVAL_REPLAY_RUN}-m${meeting.id}.db`,
    )
    mkdirSync(join(out, 'work'), { recursive: true })
    copyFileSync(data.frozenDb, workPath)
    const work = openWorkingDb(workPath)
    g.__sanasReplayDb = work.db
    try {
      runMigrations(work.db)
      meetings.push(
        await replayMeeting(meeting, work.db, answers, rows, {
          MeetingPrompts,
          getMeetingContext,
          speakerNameMap,
          listGlossary,
          getJob,
          getMeeting,
          isUnsortedJob,
          past,
          CoverageLedger,
          ShownLedger,
          requests,
          manualRequest,
          detailSource,
          speakerLabel,
          provider,
          providerUserContent,
        }),
      )
    } finally {
      work.close()
      g.__sanasReplayDb = undefined
      rmSync(workPath, { force: true })
    }
  }
  const assistanceModes = await checkAssistanceModes(t, rows)
  return { meetings, rows, assistanceModes }
}

/** A1 (docs/plans/relevance-ask-chat-screenshots.md): the mode each request ran under, read from
 *  THIS tree's production resolver and frozen meeting row, never hardcoded. Meeting 72 (no
 *  resume, no profile, not Mock, no explicit toggle) must be work; a resume-carrying Start must
 *  be interview. A tree without modes reports null and is not checked. */
async function checkAssistanceModes(t: Tree, rows: ReplayRow[]): Promise<object | null> {
  if (!existsSync(join(t.root, 'src/shared/meeting/assistance-mode.ts'))) return null
  const { resolveAssistanceMode } = await t.load('src/shared/meeting/assistance-mode.ts')
  const result = {
    perRequest: rows.map((r) => `${r.meetingId}:${r.id} ${r.kind} => ${r.assistanceMode}`),
    meeting72Inputs: resolveAssistanceMode(undefined, false, false),
    resumeContrast: resolveAssistanceMode(undefined, true, false),
  }
  for (const line of result.perRequest) console.log(`[replay] mode ${line}`)
  console.log(
    `[replay] mode resolver: meeting-72 inputs => ${result.meeting72Inputs}; resume-carrying Start => ${result.resumeContrast}`,
  )
  const wrong72 = rows.filter((r) => r.meetingId === 72 && r.assistanceMode !== 'work')
  if (wrong72.length || result.meeting72Inputs !== 'work' || result.resumeContrast !== 'interview')
    throw new Error(
      `assistance mode check failed: ${wrong72.length} meeting-72 rows not work; resolver gave ${result.meeting72Inputs} / ${result.resumeContrast}`,
    )
  return result
}

async function replayMeeting(
  meeting: MeetingData,
  db: unknown,
  answers: Record<string, string> | null,
  rows: ReplayRow[],
  p: Record<string, any>,
): Promise<object> {
  const prompts = new p.MeetingPrompts()
  const context = p.getMeetingContext(meeting.id)
  prompts.begin(meeting.jobId, context)
  const frozen = prompts.snapshot()
  // whole-doc trees freeze reference.text and record named identifiers; 47632f5-era trees
  // froze ranked sections; trees before gate (c) froze `referenceSections`
  const referenceSections: { text: string }[] =
    frozen.reference?.sections ?? frozen.referenceSections ?? []
  const job = p.getJob(meeting.jobId)
  const evidenceOn = !(job && p.isUnsortedJob(job)) && !p.getMeeting(meeting.id)?.practice
  const allLanes = retrievesAllLanes(p.past)
  const terms: string[] = p
    .listGlossary(meeting.jobId)
    .slice(0, 100)
    .map((x: any) => x.term.slice(0, 100))
  const names: ReadonlyMap<number, string> = p.speakerNameMap(meeting.id)
  const shown = new p.ShownLedger()
  const coverage = new p.CoverageLedger(prompts.coverageCatalog)
  const produced = new Map<
    number,
    { userContent: string; answer: string; sourcePull: A2Row['sourcePull'] }
  >()
  const pendingShown: { at: number; text: string; purpose: string; manualKind: string | null }[] =
    []
  const firstRun = env.EVAL_REPLAY_RUN === '1'
  const promptDir = join(out, 'prompts', String(env.EVAL_REPLAY_SHA))
  if (firstRun) {
    mkdirSync(promptDir, { recursive: true })
    writeFileSync(join(promptDir, `system-m${meeting.id}.txt`), frozen.system)
  }
  const storedSystems = Object.values(meeting.storedSystem)
  let windowNow: { text: string }[] = []
  const retrieve = pastEvidence(p.past, {
    db,
    jobId: meeting.jobId,
    meetingId: meeting.id,
    reference: frozen.reference ?? null,
    glossary: terms,
    platform: [job?.name ?? '', job?.companyInfo ?? ''],
    // as live-session.ts sends it (source-pull exchangeText): own text plus the last 3 finals
    exchangeOf: (own) => [own, ...windowNow.slice(-3).map((l) => l.text)].join('\n'),
  })
  let fed = 0

  const label = (s: { speaker: number; isUser: boolean }): string => p.speakerLabel(s, names)
  const speakerOf = (l: string): number => {
    const m = /^S(\d+)$/.exec(l)
    if (m) return Number(m[1]) - 1
    for (const [k, v] of names) if (v === l) return k
    return -1
  }

  for (const req of meeting.requests) {
    const unavailable: string[] = []
    // finals received by the request time, in arrival order
    while (pendingShown.length && pendingShown[0].at <= req.tMs) shown.record(pendingShown.shift())
    while (
      fed < meeting.segments.length &&
      meeting.segments[fed].tEndMs + FINAL_LAG_MS <= req.tMs
    ) {
      const s = meeting.segments[fed++]
      coverage.final({
        channel: 0,
        speaker: s.speaker,
        role: s.isUser ? 'user' : 'other',
        tStartMs: s.tStartMs,
        tEndMs: s.tEndMs,
        text: s.text,
      })
    }
    const window = meeting.segments.slice(Math.max(0, fed - WINDOW_LINES), fed).map((s) => ({
      speaker: s.speaker,
      isUser: s.isUser,
      text: s.text,
      tStartMs: s.tStartMs,
      tEndMs: s.tEndMs,
    }))
    const snap = {
      ...frozen,
      coverage: coverage.snapshot(),
      meetingId: meeting.id,
      atMs: req.tMs,
      window,
      names,
      ...shown.snapshot(),
    }
    const lastStart = window.length ? window[window.length - 1].tStartMs : req.tMs
    const startOf = (rendered: string | null): number | undefined => {
      if (rendered === null) return undefined
      if (rendered === '') return lastStart + 1000 // "(only the question below so far)"
      for (let i = window.length - 1; i >= 0; i--)
        if (`${label(window[i])}: ${window[i].text}` === rendered) return window[i].tStartMs
      unavailable.push('exchange start line not found in the rebuilt window')
      return undefined
    }
    windowNow = window
    let retrieval: PastRetrieval | null = null
    const evidence = (text: string, automatic: boolean): string => {
      if (!evidenceOn) return ''
      const { rendered, record } = retrieve(text, automatic)
      retrieval = record
      return rendered
    }
    const turnOf = (a: { speaker: string; text: string }, startMs: number, i: number): object => ({
      id: req.id * 10 + i,
      channel: 0,
      speaker: speakerOf(a.speaker),
      role: a.speaker === 'Me' ? 'user' : 'other',
      text: a.text,
      startMs,
      endMs: req.tMs,
      words: a.text.split(/\s+/).length,
      fragments: 1,
      completedAt: req.tMs,
      reason: 'endpoint',
    })

    let built: any = null
    try {
      switch (req.kind) {
        case 'automatic': {
          if (!req.anchor) throw new Error('automatic anchor not found in the stored prompt')
          const start = startOf(req.exchangeFirstLine) ?? lastStart
          const turn = turnOf(req.anchor, start, 0)
          const earlier = (req.anchor.earlier ?? []).map((e, i) => turnOf(e, start, i + 1))
          built = p.requests.automaticAnswerRequest(
            snap,
            settings,
            turn,
            [...earlier, turn],
            req.anchor.reference ? 'reference' : 'automatic',
            evidence(req.anchor.text, true),
          )
          break
        }
        case 'answer-now': {
          const start = startOf(req.exchangeFirstLine)
          const q = req.anchor
            ? {
                id: req.id,
                channel: 0,
                speaker: speakerOf(req.anchor.speaker),
                text: req.anchor.text,
                startMs: start ?? lastStart,
                open: !!req.anchor.open,
              }
            : null
          built = p.requests.answerNowRequest(
            snap,
            settings,
            q,
            evidence(
              q?.text ??
                window
                  .slice(-6)
                  .map((l) => l.text)
                  .join(' '),
              false,
            ),
          )
          break
        }
        case 'next-point': {
          if (!req.coach) throw new Error('next-point explanation not found in the stored prompt')
          if (req.coach.bounded)
            unavailable.push('next-point excerpt was bounded in storage (middle omitted)')
          let question = null
          if (req.anchor) {
            const i = window.findIndex((l) => `${label(l)}: ${l.text}` === req.exchangeAfterLine)
            const startMs =
              i >= 0 && i + 1 < window.length ? window[i + 1].tStartMs : (window[0]?.tStartMs ?? 0)
            question = {
              id: req.id,
              channel: 0,
              speaker: speakerOf(req.anchor.speaker),
              text: req.anchor.text,
              startMs,
              open: false,
            }
          }
          const input = { excerpt: req.coach.excerpt, reason: req.coach.reason, question }
          built = p.requests.coachRequest(
            snap,
            settings,
            input,
            () => true,
            allLanes ? evidence(p.requests.coachExchange(input), true) : undefined,
          )
          break
        }
        case 'detail': {
          const source = produced.get(req.sourceSuggestionId ?? -1)
          if (!source) throw new Error(`detail source ${req.sourceSuggestionId} was not replayed`)
          const row = p.detailSource(meeting.id, req.sourceSuggestionId)
          built = p.manualRequest(
            snap,
            settings,
            { meetingId: meeting.id, kind: 'detail', sourceSuggestionId: req.sourceSuggestionId },
            {
              ...row,
              promptWindow: source.userContent,
              text: source.answer,
              system: frozen.system,
              groundingContextId: frozen.groundingContextId,
            },
          )
          break
        }
        case 'capture': {
          const text = (req.requestText ?? '').slice('[Screen capture]'.length).trim()
          built = p.manualRequest(snap, settings, {
            meetingId: meeting.id,
            kind: 'capture',
            ...(text ? { text } : {}),
            image: { mediaType: 'image/png', base64: '' },
          })
          delete built.image
          break
        }
        case 'audience':
          built = p.manualRequest(snap, settings, { meetingId: meeting.id, kind: 'audience' })
          break
        default:
          built = p.manualRequest(
            snap,
            settings,
            { meetingId: meeting.id, kind: 'typed', text: req.requestText ?? '' },
            undefined,
            allLanes ? evidence(req.requestText ?? '', false) : undefined,
          )
      }
    } catch (e) {
      unavailable.push(`request not rebuilt: ${e instanceof Error ? e.message : String(e)}`)
    }

    let answer: string | null = null
    let error: string | null = null
    if (built) {
      if (firstRun) writeFileSync(join(promptDir, `${req.id}.txt`), built.userContent)
      if (env.EVAL_DRY === '1') answer = req.storedAnswer
      else if (answers) answer = answers[String(req.id)] ?? null
      else
        try {
          answer = await p.provider.complete({
            apiKey: built.apiKey,
            workspaceId: built.workspaceId,
            model: built.model,
            system: built.system,
            cacheableContext: built.cacheableContext,
            userContent: p.providerUserContent(built),
            maxTokens: built.maxTokens,
            effort: built.effort,
            timeoutMs: built.timeoutMs,
            maxRetries: built.maxRetries,
          })
        } catch (e) {
          error = e instanceof Error ? e.message : String(e)
        }
      if (answer === null && !error) error = 'no answer supplied'
    }
    const pull: A2Row['sourcePull'] = !built
      ? null
      : (built.sourcePull ??
        (req.kind === 'detail' ? produced.get(req.sourceSuggestionId ?? -1)?.sourcePull : null) ??
        null)
    if (built && answer !== null) {
      produced.set(req.id, { userContent: built.userContent, answer, sourcePull: pull })
      if (!answer.trimStart().startsWith(RUBRIC.suppressed.prefix))
        pendingShown.push({
          at: req.tMs + SHOWN_LAG_MS,
          text: answer,
          purpose: req.purpose,
          manualKind:
            req.kind === 'automatic' || req.kind === 'answer-now' || req.kind === 'next-point'
              ? null
              : req.kind,
        })
    }
    const pastRecord = retrieval as PastRetrieval | null
    if (env.EVAL_PM_DIAG && pastRecord)
      appendFileSync(
        env.EVAL_PM_DIAG,
        JSON.stringify({ id: req.id, m: meeting.id, kind: req.kind, ...pastRecord }) + '\n',
      )
    rows.push({
      id: req.id,
      meetingId: meeting.id,
      clock: req.clock,
      kind: req.kind,
      ablation: ABLATED.has(req.id) ? 'text-only (screenshot not retained)' : null,
      requestText: req.requestText,
      model: built?.model ?? null,
      promptChars: built ? built.userContent.length : 0,
      promptSha256: built ? sha256(built.system + '\u0000' + built.userContent) : null,
      promptMatchesStored: built?.userContent === req.storedPrompt,
      promptMatchesStoredExceptEvidence:
        !!built && withoutEvidence(built.userContent) === withoutEvidence(req.storedPrompt),
      unavailable,
      assistanceMode: frozen.assistanceMode ?? null,
      sourcePull: pull,
      pulledText: pull
        ? typeof pull.reference[0] === 'string'
          ? (frozen.reference?.text ?? '')
          : pull.reference
              .map((r: { index: number }) => referenceSections[r.index]?.text ?? '')
              .join('\n\n')
        : null,
      pastHits: pastRecord?.hits ?? null,
      answer,
      error,
      score: answer !== null ? scoreAnswer(answer, req.rubricContext) : null,
      storedAnswer: req.storedAnswer,
      storedScore: scoreAnswer(req.storedAnswer, req.rubricContext),
    })
  }
  return {
    id: meeting.id,
    systemChars: frozen.system.length,
    systemSha256: sha256(frozen.system),
    systemMatchesStored: storedSystems.includes(frozen.system),
    contextRevision: context.revision,
    evidenceOn,
    assistanceMode: frozen.assistanceMode ?? null,
    referenceIdentifiers:
      frozen.reference?.identifiers.map((i: { term: string }) => i.term) ?? null,
  }
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  return s.length
    ? s.length % 2
      ? s[(s.length - 1) / 2]
      : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
    : 0
}

function rates(rows: ReplayRow[], target: number): Record<string, RateSummary> {
  const t = rows.filter((r) => r.meetingId === target)
  return {
    all: summarize(t),
    imageIndependent: summarize(t.filter((r) => !r.ablation)),
    ablation: summarize(t.filter((r) => r.ablation)),
  }
}

function writeSummary(data: Dataset): void {
  const runsDir = join(out, 'runs')
  const runs = readdirSync(runsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(runsDir, f), 'utf8')))
  const target = meetingIds[0]
  const control = meetingIds.slice(1)
  const historical = data.meetings
    .find((m) => m.id === target)!
    .requests.map((r) => ({
      score: scoreAnswer(r.storedAnswer, r.rubricContext),
      ablation: ABLATED.has(r.id),
    }))
  const bySha = new Map<string, any[]>()
  for (const r of runs) bySha.set(r.sha, [...(bySha.get(r.sha) ?? []), r])
  const lines = [
    `# Work-meeting relevance replay`,
    '',
    `Dataset: meetings ${meetingIds.join(', ')} (target ${target}; control ${control.join(', ') || 'none'}), frozen DB sha256 ${data.frozenDbSha256}.`,
    `Rubric: scripts/eval/relevance/rubric.json v${RUBRIC.version}. Rates are over answered rows; suppressed (<none>) and failed rows are counted separately.`,
    '',
    `Historical stored answers (meeting ${target}): unprompted ${summarize(historical).unprompted}/${summarize(historical).answered} = ${summarize(historical).unpromptedPct}%, agree openings ${summarize(historical).agree}/${summarize(historical).answered} = ${summarize(historical).agreePct}% (diagnosis: 13% / 47%).`,
    '',
    '| SHA | ref | run | mode | rows | answered | suppressed | failed | unprompted % | agree % | image-independent unprompted % | image-independent agree % | prompts = stored | = stored except evidence |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ]
  for (const r of runs.sort((a, b) => a.run - b.run || String(a.sha).localeCompare(b.sha))) {
    const x = rates(r.rows, target)
    const t = r.rows.filter((row: ReplayRow) => row.meetingId === target)
    lines.push(
      `| ${String(r.sha).slice(0, 12)} | ${r.ref} | ${r.run} | ${r.mode} | ${x.all.rows} | ${x.all.answered} | ${x.all.suppressed} | ${x.all.failed} | ${x.all.unpromptedPct} | ${x.all.agreePct} | ${x.imageIndependent.unpromptedPct} | ${x.imageIndependent.agreePct} | ${t.filter((row: ReplayRow) => row.promptMatchesStored).length}/${t.length} | ${t.filter((row: ReplayRow) => row.promptMatchesStoredExceptEvidence).length}/${t.length} |`,
    )
  }
  lines.push(
    '',
    '## Median per SHA (meeting ' + target + ')',
    '',
    '| SHA | runs | median unprompted % | spread | median agree % | spread | control AS9-mention % (median) |',
    '|---|---|---|---|---|---|---|',
  )
  for (const [sha, rs] of bySha) {
    const u = rs.map((r) => rates(r.rows, target).all.unpromptedPct)
    const a = rs.map((r) => rates(r.rows, target).all.agreePct)
    const c = rs.map(
      (r) =>
        summarize(r.rows.filter((row: ReplayRow) => control.includes(row.meetingId))).mentionPct,
    )
    lines.push(
      `| ${sha.slice(0, 12)} | ${rs.length} | ${median(u)} | ${Math.max(...u) - Math.min(...u)} | ${median(a)} | ${Math.max(...a) - Math.min(...a)} | ${median(c)} |`,
    )
  }
  lines.push(
    '',
    '## Per row (first run per SHA)',
    '',
    '| SHA | id | CT | kind | mode | ablation | unprompted | terms | agree opener | answer (first 140 chars) |',
    '|---|---|---|---|---|---|---|---|---|---|',
  )
  for (const [sha, rs] of bySha) {
    const first = rs.sort((a, b) => a.run - b.run)[0]
    for (const row of first.rows as ReplayRow[]) {
      const ct = new Date(Date.parse(row.clock) - 6 * 3600e3).toISOString().slice(11, 19)
      const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
      lines.push(
        `| ${sha.slice(0, 12)} | ${row.meetingId}:${row.id} | ${ct} | ${row.kind} | ${row.assistanceMode ?? 'n/a'} | ${row.ablation ? 'text-only' : ''} | ${row.score?.unprompted ? 'YES' : ''} | ${row.score?.terms.join(', ') ?? ''} | ${row.score?.opener ?? ''} | ${cell((row.answer ?? `[${row.error}]`).slice(0, 140))} |`,
      )
    }
  }
  lines.push(...a2Report(runs))
  writeFileSync(join(out, 'summary.md'), lines.join('\n') + '\n')
  writeFileSync(
    join(out, 'manifest.json'),
    JSON.stringify(
      {
        rubric: {
          path: 'scripts/eval/relevance/rubric.json',
          version: RUBRIC.version,
          sha256: sha256(JSON.stringify(RUBRIC)),
        },
        dataset: {
          frozenDb: data.frozenDb,
          frozenDbSha256: data.frozenDbSha256,
          requestsSha256: sha256(JSON.stringify(data.meetings.map((m) => m.requests))),
          meetings: data.meetings.map((m) => ({
            id: m.id,
            jobId: m.jobId,
            requests: m.requests.map((r) => r.id),
          })),
        },
        runs: runs.map((r) => ({
          sha: r.sha,
          ref: r.ref,
          run: r.run,
          mode: r.mode,
          settings: r.settings,
          meetings: r.meetings,
        })),
        unavailable: [
          ...GLOBAL_LIMITS,
          ...new Set(
            runs.flatMap((r) =>
              r.rows.flatMap((row: ReplayRow) => row.unavailable.map((u) => `${row.id}: ${u}`)),
            ),
          ),
        ],
      },
      null,
      1,
    ),
  )
}

it.skipIf(!env.EVAL_REPLAY_MODE)('work-meeting relevance replay', async () => {
  const frozenPath = join(dataDir, 'frozen.db')
  mkdirSync(dataDir, { recursive: true })
  if (!existsSync(frozenPath)) {
    if (!env.EVAL_REPLAY_SOURCE)
      throw new Error('No frozen dataset and no EVAL_REPLAY_SOURCE to freeze.')
    freezeDatabase(resolve(env.EVAL_REPLAY_SOURCE), frozenPath)
  }
  const data = loadDataset(frozenPath, meetingIds)
  mkdirSync(out, { recursive: true })
  if (mode === 'summary') return writeSummary(data)
  const answers = env.EVAL_REPLAY_ANSWERS
    ? JSON.parse(readFileSync(env.EVAL_REPLAY_ANSWERS, 'utf8'))
    : null
  if (env.EVAL_DRY !== '1' && !answers && !settings.anthropicApiKey)
    throw new Error('ANTHROPIC_API_KEY is not set (or use EVAL_DRY=1 / EVAL_REPLAY_ANSWERS).')
  const result = await replayTree(tree(resolve(env.EVAL_REPLAY_TREE!)), data, answers)
  mkdirSync(join(out, 'runs'), { recursive: true })
  writeFileSync(
    join(out, 'runs', `${env.EVAL_REPLAY_SHA}-r${env.EVAL_REPLAY_RUN}.json`),
    JSON.stringify(
      {
        sha: env.EVAL_REPLAY_SHA,
        ref: env.EVAL_REPLAY_REF,
        run: Number(env.EVAL_REPLAY_RUN),
        mode: env.EVAL_DRY === '1' ? 'dry (stored answers)' : answers ? 'answers file' : 'live',
        settings: publicSettings,
        ...result,
      },
      null,
      1,
    ),
  )
})
