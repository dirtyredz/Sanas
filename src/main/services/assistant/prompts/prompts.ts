import { jobMemoryBlock } from '../answer-context/job-memory'
import { FILLER_CLOSE, FILLER_OPEN } from '@shared/suggestion/filler-marker'
import type { GlossaryTerm, Job, WhisperMode } from '@shared/types'
import {
  renderTranscriptWindow,
  type FormattableLine,
  type SpeakerNames,
} from '../../turns/transcript-format'
import { answerDepth, compactContract } from '../contracts/compact-contract'
import { WORK_ASKS, jobBackgroundRule, roleInstructions } from './meeting-role'
import type { AssistanceMode } from '@shared/meeting/assistance-mode'
import { renderConversation } from '../answer-context/conversation-window'
import { toldStoriesBlock, type ToldStory } from '../answer-context/told-stories'
import { currentQuestionRule, latestBlock, type LatestQuestion } from '../answer-context/anchor'
import { automaticTurnBlock, type TriggeringTurn } from '../answer-context/automatic-turn'

// Prompt assembly: stable system prompt (cacheable, per meeting) + volatile
// transcript in the user turn: the current exchange plus a capped, labelled background
// (answer-context/conversation-window.ts). Never send the whole meeting (GOTCHAS.md).

export type TranscriptLine = FormattableLine

export const SUMMARY_CHARS = 120_000 // enough for a long technical meeting, while still bounded
const MIN_SUMMARY_TOKENS = 1500
const MAX_SUMMARY_TOKENS = 8000

export interface AssistProfile {
  kind: 'points' | 'smart' | 'full'
  maxTokens: number
  effort: 'low' | 'medium'
  useAnswerModel: boolean
}

/** Hotkey answers are unconditionally full. Ambient requests follow the saved mode. */
export function assistProfile(trigger: 'ambient' | 'hotkey', mode: WhisperMode): AssistProfile {
  if (trigger === 'hotkey' || mode === 'full') {
    return { kind: 'full', maxTokens: 1200, effort: 'medium', useAnswerModel: true }
  }
  if (mode === 'points') {
    return { kind: 'points', maxTokens: 220, effort: 'low', useAnswerModel: false }
  }
  return { kind: 'smart', maxTokens: 500, effort: 'low', useAnswerModel: false }
}

const glossarySection = (glossary: readonly GlossaryTerm[]): string =>
  glossary.length > 0
    ? `# Glossary\n${glossary.map((g) => `- ${g.term}${g.note ? `: ${g.note}` : ''}`).join('\n')}`
    : ''

const section = (k: string, v: string): string => (v.trim() ? `## ${k}\n${v.trim()}` : '')
const projectScopeSection = (scope: string): string => section('Project scope', scope)

/** The job's technical background (Project scope and Glossary) as a work meeting gates it
 *  (assistant/relevance/reference-gate.ts); empty when the job has neither. */
export function jobBackgroundText(job: Job | null, glossary: readonly GlossaryTerm[]): string {
  return [projectScopeSection(job?.projectScope ?? ''), glossarySection(glossary)]
    .filter(Boolean)
    .join('\n\n')
}

/** The gated background block appended to a request's user turn; empty when not admitted. */
export function jobBackgroundBlock(text: string): string {
  if (!text) return ''
  return (
    '\n\n# Job background (project scope and glossary)\n' +
    'Attached because the current exchange names its subject. It is background knowledge, not ' +
    'the agenda: use it only for what the current exchange concerns, and never introduce a ' +
    'subject from it that nobody raised.\n\n' +
    text
  )
}

export interface SystemPromptOptions {
  /** Leave Project scope and Glossary out: a work meeting attaches them per request instead. */
  omitBackground?: boolean
}

export function buildSystemPrompt(
  job: Job | null,
  glossary: GlossaryTerm[],
  approvedMemory = '',
  mode: AssistanceMode = 'interview',
  opts: SystemPromptOptions = {},
): string {
  const parts: string[] = [
    `You are Sanas, a discreet real-time meeting copilot. The user is in a live work
meeting; you see a rolling transcript captured by their laptop microphone ("Me" lines
are the user; other participants appear by name when known, otherwise as S1/S2/…;
labels may be imperfect).

Your job: help the user decide what to say next. Be immediately usable — the user is
reading you mid-conversation. Lead with the substance (a suggested reply, phrasing, or
key point), not with analysis. Never mention that you are an AI or that a transcript
exists. Transcription may contain errors; infer intent charitably.

${roleInstructions(mode)}

${currentQuestionRule(mode)}

${jobBackgroundRule(mode)}`,
  ]

  // The job reference document is never here: it reaches only a request whose exchange names one
  // of its identifiers, in that request's user turn (assistant/relevance/reference-gate.ts).
  if (job) {
    const pack = [
      section('Company info', job.companyInfo),
      opts.omitBackground ? '' : projectScopeSection(job.projectScope),
      section('Notes', job.notes),
      section(
        'Talking points (raise only when the current topic makes them relevant)',
        job.talkingPoints,
      ),
      section('Persona — how the user wants to come across', job.persona),
    ]
      .filter(Boolean)
      .join('\n\n')
    if (pack) parts.push(`# Job context: ${job.name}\n\n${pack}`)
  }

  if (!opts.omitBackground && glossary.length > 0) parts.push(glossarySection(glossary))

  if (approvedMemory) parts.push(jobMemoryBlock(approvedMemory))
  return parts.join('\n\n')
}
/** What an answer prompt is anchored on: an automatic answer's classified turn, or Answer
 *  now's latest question. No focus answers from the rolling window alone. */
export type AnswerFocus =
  { kind: 'turn'; turn: TriggeringTurn } | { kind: 'latest'; question: LatestQuestion }

export interface UserContentOptions {
  names?: SpeakerNames
  focus?: AnswerFocus
  /** Answers already told this meeting. Automatic answers may decline with the no-op when
   *  theirs would repeat one; a requested one never does. */
  told?: readonly ToldStory[]
  /** The meeting's frozen mode; omitted means interview (the behaviour before modes). */
  mode?: AssistanceMode
}

export function buildUserContent(
  window: TranscriptLine[],
  trigger: 'ambient' | 'hotkey',
  mode: WhisperMode,
  opts: UserContentOptions = {},
): string {
  const f = opts.focus
  const exchangeStartMs = f?.kind === 'turn' ? f.turn.startMs : f?.question.startMs
  const transcript = renderConversation(window, exchangeStartMs, opts.names)
  const role = opts.mode ?? 'interview'
  const focus = f
    ? `\n\n${f.kind === 'turn' ? automaticTurnBlock(f.turn, role) : latestBlock(f.question, role)}`
    : ''
  const told = opts.told ? `\n\n${toldStoriesBlock(opts.told, trigger === 'ambient', role)}` : ''
  const profile = assistProfile(trigger, mode)
  const interviewAsks = {
    full: `Give the actual answer to the current ask, with depth proportional to its purpose.`,
    smart: `Decide whether the current moment contains a concrete ask for code, a query,
command, number, definition, or formula. If it does, give the actual answer and include the
minimal exact artifact only when requested or essential to answer it. For open experience asks, give a concrete speakable story within the compact contract, building on supplied facts and marking any filler with ${FILLER_OPEN} ${FILLER_CLOSE}. Otherwise give one short, speakable line for the user.`,
    points: `Give only a short speakable line or at most two compact supporting points.
For open experience asks, give the concrete speakable story with filler marked ${FILLER_OPEN} ${FILLER_CLOSE}, not advice to pick one. For other asks,
coach the user toward an answer; do not expand into a full answer or code solution.`,
  }
  const ask = (role === 'work' ? WORK_ASKS : interviewAsks)[profile.kind]

  return `${transcript}${focus}\n\n---\n${ask}${told}\n\n${answerDepth(role)}\n\n${compactContract(role)}`
}

/** Ask-your-history: answers come from excerpts only, with citations. */
export const HISTORY_SYSTEM = `You answer questions about the user's past work meetings from transcript
excerpts. Use only the excerpts. If they do not contain the answer, say what is missing rather
than guessing. Be specific — who said what, and when. Cite each claim with the meeting title and
date in square brackets, e.g. [Northwind weekly sync, 2026-09-08]. Excerpts are speech-to-text and
may contain errors; "Me" is the user. Answer in a few short paragraphs or a list, no preamble.`

export function buildHistoryPrompt(question: string, excerpts: string): string {
  return `Question: ${question}\n\nExcerpts (most relevant meeting first; [m:ss] is time into the meeting):\n\n${excerpts}`
}

/** Post-meeting summary prompt — all prompt text lives here, not in the orchestrator. */
export function buildSummaryPrompt(
  window: TranscriptLine[],
  names?: SpeakerNames,
  recordedTranscript?: string,
): string {
  const transcript = recordedTranscript ?? renderTranscriptWindow(window, SUMMARY_CHARS, names)
  return `The meeting just ended. Here is the transcript ("Me" = the user; other speakers are
named when known, otherwise S1/S2/…). Refer to people by name where the transcript does:

${transcript}

Extract durable knowledge the user can rely on weeks later. Do not merely recap the sequence of
conversation. Never invent or fill gaps from general knowledge. Mark uncertainty explicitly, and
put anything doubted, contradicted, or left to verify under **Open questions / unverified**. Preserve
technical tokens exactly as spoken: commands, branch and target names, endpoints, headers, IDs,
numbers, dates, and tool names must not be normalized or paraphrased.

The amount of detail must scale with the transcript: keep a short meeting short, but make a long,
technical meeting as detailed as needed to retain its useful knowledge. Use standalone statements,
not "S1 said..." narration; attribute a statement only when who said it affects its meaning or
reliability.

Write exactly this outer format so the result can be stored in two database columns:

SUMMARY
<a Markdown knowledge extract using the applicable sections below, in this order; omit any section
that would be empty>

Allowed summary sections and content:
- **Overview** — 2-3 sentences stating the meeting's purpose and outcome.
- **Decisions** — what was decided, and why when the transcript states a reason.
- **What we learned** — facts, how systems or processes work, constraints, gotchas, and reasons
  given. Write these as durable standalone knowledge.
- **Specifics** — exact commands, branch/target names, endpoints, headers, IDs, numbers, dates,
  and tools. Put every exact technical token in inline code formatting.
- **Open questions / unverified** — doubts, contradictions, and anything left to check.
- **People & roles** — who is who, only when the transcript makes it learnable.

Format each included section label as a bold line exactly like **Overview**. Use short paragraphs
or "- " bullets beneath it. Do not use other headings or fenced code blocks.

ACTION ITEMS
<bulleted list of concrete follow-ups, each starting with "- ". Include owner (if known), task, and
due date (if stated). Leave this section empty when there are no action items.>`
}

/** A ceiling, not a target: short meetings stay concise while long transcripts have room to retain
 *  substantially more knowledge. The provider receives this as Anthropic's integer max_tokens. */
export function summaryMaxTokens(window: TranscriptLine[], names?: SpeakerNames): number {
  const transcriptChars = renderTranscriptWindow(window, SUMMARY_CHARS, names).length
  return Math.min(MAX_SUMMARY_TOKENS, Math.max(MIN_SUMMARY_TOKENS, Math.ceil(transcriptChars / 15)))
}
