import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import { it } from 'vitest'
import { loadDataset, sha256, type MeetingData, type StoredRequest } from './dataset'
import { RUBRIC } from './rubric'

// Generates scripts/eval/rubrics/a2-manifest.json (docs/plans/relevance-ask-chat-screenshots.md,
// "A2 validation definitions" and "A2 manifest") from the frozen replay dataset, so the A2
// membership, eligibility and fact mapping are reproducible and identical for every SHA:
//   npx vitest run --config scripts/eval/vitest.config.mts scripts/eval/relevance/a2-manifest.eval.ts
// with EVAL_A2_MANIFEST=1 (EVAL_REPLAY_DATA = dataset folder holding frozen.db). Deterministic:
// a re-run on the same frozen.db writes the same file.

const STRETCH_MS = 60_000
/** A final reaches the live window this long after its end (replay.eval.ts FINAL_LAG_MS). */
const FINAL_LAG_MS = 750
const EXCHANGE_FINALS = 3

/** Doc-area identifiers: the frozen AS9/writeback rubric terms plus the doc's other named
 *  integration subjects (case-insensitive regex sources). */
const DOC_AREA_TERMS = [
  ...RUBRIC.unprompted.terms,
  'Apigee',
  'NextAxiom',
  'emerg[ae]n[ct] work requests?',
]

interface Fact {
  id: string
  statement: string
  /** Every pattern must match the answer (case-insensitive). */
  answer: string[]
  /** The fact is required for a request whose exchange matches this (case-insensitive). */
  topic: string
}

/** Facts taken from the job reference document (frozen with the manifest). */
const FACTS: Fact[] = [
  {
    id: 'apigee-only-auth',
    statement:
      'Since API PR 119999 the Boomi client authenticates only through Apigee OAuth2 client credentials; Basic Auth settings were removed.',
    answer: [
      'apigee[^\\n]*(only|oauth|client[- ]credentials|token)|basic auth[^\\n]*(removed|gone|no longer|dropped)|119999',
    ],
    topic: 'apigee|oauth|basic auth|authenticat',
  },
  {
    id: 'drift-7200',
    statement:
      'A timestamp conflict is retried automatically only when the drift is within BOOMI_CONFLICT_THRESHOLD_SECONDS (7200 s).',
    answer: ['7200|7,200|two hours|2 ?h(ou)?rs?\\b|BOOMI_CONFLICT_THRESHOLD'],
    topic: 'time ?stamps?|stale|conflict|drift',
  },
  {
    id: 'attestation-gate',
    statement:
      'Sync to AS9 is enabled only after attestation; row-level Attest needs the generated attachment opened (attachment_opened).',
    answer: ['attest'],
    topic: 'attest|sync to a ?s ?(9|nine)|sync button|attachment',
  },
  {
    id: 'x-nxa-service',
    statement:
      'The X-NxA-Service header, not the Boomi base URL, selects the downstream NxA operation.',
    answer: ['x-?nxa-?service|nxa service|nxa operation'],
    topic: 'nextaxiom|\\bnxa\\b|operation',
  },
  {
    id: 'boomi-200-business-error',
    statement:
      'Boomi can return HTTP 200 with a business error (type "E"); success is read from the response content.',
    answer: ['type[: ]*"?e"?\\b|business error|200[^\\n]*(error|fail)'],
    topic: 'error|fail|response',
  },
  {
    id: 'max-retries-3',
    statement: 'Transport failures are retried up to BOOMI_MAX_RETRIES (default 3).',
    answer: ['BOOMI_MAX_RETRIES|retr(y|ies)[^\\n]*\\b(3|three)\\b|(3|three) (re)?tries'],
    topic: 'retr(y|ies)',
  },
  {
    id: 'one-way-reads-separate',
    statement:
      'Writeback is one-way (ATLAS to AS9); reads use separate on-demand retrieval (emergent_work_requests, ole_object).',
    answer: ['one[- ]way|unidirectional|on-demand|retrieval'],
    topic: 'one[- ]way|unidirectional|udp|retriev',
  },
  {
    id: 'azure-ad-local-mode',
    statement:
      'Internal writeback/retrieval endpoints require the Azure AD bearer token; local mode uses the unauthenticated stub behaviour.',
    answer: ['azure ad|bearer|stub|local mode'],
    topic: 'entra|azure|bearer|\\blocal',
  },
  {
    id: 'emergent-wr-endpoints',
    statement:
      'Emergent work requests: POST /api/v2/work-requests/emergent/sync retrieves from AS9; GET /api/v2/work-requests/emergent reads the stored rows.',
    answer: ['emergent/sync|work-requests/emergent|emergent_work_requests'],
    topic: 'emerg[ae]n[ct]',
  },
  {
    id: 'writeback-path',
    statement:
      'The path is ATLAS -> AS9 Writeback Service -> Boomi/Apigee -> NxA -> AS9; there is no direct ATLAS-to-AS9 call.',
    answer: ['boomi', 'nxa|nextaxiom|writeback service'],
    topic: 'how (it|does it|this) works?|what it does|(walk|drive) me through',
  },
]

const any = (sources: readonly string[], text: string): boolean =>
  sources.some((s) => new RegExp(s, 'i').test(text))

/** A request's own exchange: its anchor turn and the questions it carries, the question, or the
 *  typed request (next point: the excerpt), plus the last 3 finals it could see. */
export function exchangeOf(m: MeetingData, r: StoredRequest): { text: string; finals: number[] } {
  const finals = m.segments.filter((s) => s.tEndMs + FINAL_LAG_MS <= r.tMs).slice(-EXCHANGE_FINALS)
  const own = [
    ...(r.anchor ? [...(r.anchor.earlier ?? []).map((e) => e.text), r.anchor.text] : []),
    r.coach?.excerpt ?? '',
    (r.requestText ?? '').replace(/^\[Screen capture\]/, ''),
  ]
  return {
    text: [...own, ...finals.map((s) => s.text)].join('\n'),
    finals: finals.map((s) => s.id),
  }
}

function meeting72(m: MeetingData): object {
  const lines = m.segments.filter((s) => any(RUBRIC.unprompted.terms, s.text))
  const writeback: number[] = []
  const nonWriteback: number[] = []
  for (const r of m.requests) {
    const { finals } = exchangeOf(m, r)
    const near = lines.some(
      (l) => finals.includes(l.id) || Math.abs(l.tStartMs - r.tMs) <= STRETCH_MS,
    )
    ;(near ? writeback : nonWriteback).push(r.id)
  }
  return {
    meetingId: m.id,
    as9Lines: lines.map((l) => ({ segmentId: l.id, tStartMs: l.tStartMs, text: l.text })),
    writebackStretch: writeback,
    nonWriteback,
  }
}

function meeting71(m: MeetingData): object {
  const eligible: { id: number; requiredFacts: string[] }[] = []
  const excluded: { id: number; reason: string }[] = []
  for (const r of m.requests) {
    if (r.kind === 'detail') {
      excluded.push({
        id: r.id,
        reason: 'More detail: no exchange of its own (replays its source)',
      })
      continue
    }
    const { text } = exchangeOf(m, r)
    if (!any(DOC_AREA_TERMS, text)) {
      excluded.push({ id: r.id, reason: 'exchange does not touch the doc area' })
      continue
    }
    const requiredFacts = FACTS.filter((f) => new RegExp(f.topic, 'i').test(text)).map((f) => f.id)
    if (requiredFacts.length) eligible.push({ id: r.id, requiredFacts })
    else excluded.push({ id: r.id, reason: 'touches the doc area but maps to no frozen fact' })
  }
  return { meetingId: m.id, eligible, excluded }
}

it.runIf(process.env.EVAL_A2_MANIFEST === '1')('writes the A2 manifest', () => {
  const dataDir = resolve(process.env.EVAL_REPLAY_DATA ?? '.tmp/eval/relevance/dataset')
  const frozen = join(dataDir, 'frozen.db')
  const data = loadDataset(frozen, [72, 71])
  const manifest = {
    version: 1,
    generator: 'scripts/eval/relevance/a2-manifest.eval.ts',
    rules: {
      exchange: `anchor turn + carried questions / question / typed request / next-point excerpt, plus the last ${EXCHANGE_FINALS} finals with t_end_ms + ${FINAL_LAG_MS} ms <= t_ms`,
      writebackStretch: `a meeting-72 request whose exchange finals include an AS9/writeback line (rubric terms), or with such a line starting within +/- ${STRETCH_MS / 1000} s of t_ms; every other meeting-72 request is non-writeback (target: zero reference sections and zero past-meeting snippets)`,
      eligible71:
        'a meeting-71 request (not More detail) whose exchange matches a doc-area term and maps to at least one fact (fact.topic matches the exchange)',
      scoring:
        'denominator = eligible meeting-71 request-runs; a request-run passes when its answer matches every pattern of every required fact; target >= 90% and per-fact recall >= baseline',
    },
    docAreaTerms: DOC_AREA_TERMS,
    facts: FACTS,
    meeting72: meeting72(data.meetings[0]),
    meeting71: meeting71(data.meetings[1]),
  }
  const out = resolve('scripts/eval/rubrics/a2-manifest.json')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(
    out,
    JSON.stringify({ ...manifest, frozenDbSha256: sha256(readFileSync(frozen)) }, null, 2) + '\n',
  )
  console.log(`[a2-manifest] wrote ${out}`)
})
