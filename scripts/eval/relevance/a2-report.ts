import { readFileSync } from 'fs'
import { resolve } from 'path'
import { sha256 } from './dataset'

// A2 source-pull report (docs/plans/relevance-ask-chat-screenshots.md, "A2 validation
// definitions" and "A2 manifest"), scored against the frozen scripts/eval/rubrics/a2-manifest.json:
// reference-doc sections and past-meeting snippets each request INCLUDED (the builder's own
// sourcePull record, never guessed from wording) on meeting 72, and doc-fact coverage of the
// eligible meeting-71 answers. Called by replay.eval.ts when it writes summary.md.

const MANIFEST_PATH = 'scripts/eval/rubrics/a2-manifest.json'

interface SourcePull {
  reference: { index: number; heading: string; matched: string[] }[]
  pastMeetings: string[]
}

/** The replay row fields this report reads. */
export interface A2Row {
  id: number
  meetingId: number
  answer: string | null
  /** null: the tree predates the source-pull record. */
  sourcePull: SourcePull | null
}

interface A2Run {
  sha: string
  ref: string
  run: number
  rows: A2Row[]
}

interface Manifest {
  facts: { id: string; answer: string[] }[]
  meeting72: { writebackStretch: number[]; nonWriteback: number[] }
  meeting71: {
    eligible: { id: number; requiredFacts: string[] }[]
    excluded: { id: number; reason: string }[]
  }
}

const pulls = (p: SourcePull | null): number => (p ? p.reference.length + p.pastMeetings.length : 0)

const describe = (p: SourcePull | null): string =>
  !p
    ? 'not recorded'
    : [
        ...p.reference.map((r) => `doc#${r.index} "${r.heading}" [${r.matched.join(' ')}]`),
        ...p.pastMeetings,
      ].join('; ') || 'none'

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')

function hasFact(answer: string, patterns: string[]): boolean {
  return patterns.every((p) => new RegExp(p, 'i').test(answer))
}

/** Markdown lines for summary.md. */
export function a2Report(runs: A2Run[]): string[] {
  const raw = readFileSync(resolve(MANIFEST_PATH), 'utf8')
  const m = JSON.parse(raw) as Manifest
  const facts = new Map(m.facts.map((f) => [f.id, f.answer]))
  const lines = [
    '',
    '## A2 source pull (reference doc and past meetings)',
    '',
    `Manifest: ${MANIFEST_PATH} sha256 ${sha256(raw)}. Pull counts read the builder's sourcePull record; More detail rows carry their source's record.`,
    '',
    '| SHA | run | membership | 72 non-writeback requests with a pull (target 0) | 72 writeback-stretch requests with a pull | 71 eligible runs with doc pulled | 71 eligible runs with every mapped fact (target >= 90%) |',
    '|---|---|---|---|---|---|---|',
  ]
  const recall = new Map<string, Map<string, { hit: number; of: number }>>()
  for (const r of [...runs].sort((a, b) => a.run - b.run || a.sha.localeCompare(b.sha))) {
    const byId = (meeting: number): Map<number, A2Row> =>
      new Map(r.rows.filter((x) => x.meetingId === meeting).map((x) => [x.id, x]))
    const r72 = byId(72)
    const r71 = byId(71)
    const want72 = [...m.meeting72.writebackStretch, ...m.meeting72.nonWriteback]
    const want71 = [
      ...m.meeting71.eligible.map((e) => e.id),
      ...m.meeting71.excluded.map((e) => e.id),
    ]
    const same = (have: Map<number, A2Row>, want: number[]): boolean =>
      have.size === want.length && want.every((id) => have.has(id))
    const membership = same(r72, want72) && same(r71, want71) ? 'ok' : 'MISMATCH'
    const recorded = r.rows.some((x) => x.sourcePull)
    const pulled = (ids: number[], rows: Map<number, A2Row>): number[] =>
      ids.filter((id) => pulls(rows.get(id)?.sourcePull ?? null) > 0)
    const nonWb = pulled(m.meeting72.nonWriteback, r72)
    const wb = pulled(m.meeting72.writebackStretch, r72)
    const perFact = recall.get(r.sha) ?? new Map<string, { hit: number; of: number }>()
    recall.set(r.sha, perFact)
    let docPulled = 0
    let complete = 0
    for (const e of m.meeting71.eligible) {
      const row = r71.get(e.id)
      if (row?.sourcePull?.reference.length) docPulled++
      let all = true
      for (const f of e.requiredFacts) {
        const ok = !!row?.answer && hasFact(row.answer, facts.get(f) ?? [])
        const t = perFact.get(f) ?? { hit: 0, of: 0 }
        perFact.set(f, { hit: t.hit + (ok ? 1 : 0), of: t.of + 1 })
        all &&= ok
      }
      if (all) complete++
    }
    const n = m.meeting71.eligible.length
    const pct = (x: number): string => `${x}/${n} = ${n ? Math.round((100 * x) / n) : 0}%`
    lines.push(
      `| ${r.sha.slice(0, 12)} | ${r.run} | ${membership} | ${recorded ? `${nonWb.length}/${m.meeting72.nonWriteback.length} ${nonWb.length ? `(${nonWb.join(', ')})` : ''}` : 'not recorded'} | ${recorded ? `${wb.length}/${m.meeting72.writebackStretch.length}` : 'not recorded'} | ${recorded ? pct(docPulled) : 'not recorded'} | ${pct(complete)} |`,
    )
  }
  lines.push('', '### Per-fact recall (eligible meeting-71 request-runs, all runs)', '')
  lines.push('| SHA | ' + m.facts.map((f) => f.id).join(' | ') + ' |')
  lines.push('|---|' + m.facts.map(() => '---|').join(''))
  for (const [sha, perFact] of recall)
    lines.push(
      `| ${sha.slice(0, 12)} | ` +
        m.facts
          .map((f) => {
            const t = perFact.get(f.id)
            return t ? `${t.hit}/${t.of}` : '-'
          })
          .join(' | ') +
        ' |',
    )
  lines.push(
    '',
    '### Excluded meeting-71 requests (not in the denominator)',
    '',
    ...m.meeting71.excluded.map((e) => `- 71:${e.id}: ${e.reason}`),
    '',
    '### Per request (first run per SHA)',
    '',
    '| SHA | id | class | pulled |',
    '|---|---|---|---|',
  )
  const cls = new Map<string, string>([
    ...m.meeting72.writebackStretch.map((id): [string, string] => [
      `72:${id}`,
      'writeback stretch',
    ]),
    ...m.meeting72.nonWriteback.map((id): [string, string] => [`72:${id}`, 'non-writeback']),
    ...m.meeting71.eligible.map((e): [string, string] => [
      `71:${e.id}`,
      `eligible (${e.requiredFacts.join(', ')})`,
    ]),
    ...m.meeting71.excluded.map((e): [string, string] => [`71:${e.id}`, 'excluded']),
  ])
  const seen = new Set<string>()
  for (const r of [...runs].sort((a, b) => a.run - b.run)) {
    if (seen.has(r.sha)) continue
    seen.add(r.sha)
    for (const row of r.rows) {
      const key = `${row.meetingId}:${row.id}`
      lines.push(
        `| ${r.sha.slice(0, 12)} | ${key} | ${cls.get(key) ?? 'not in manifest'} | ${cell(describe(row.sourcePull))} |`,
      )
    }
  }
  return lines
}
