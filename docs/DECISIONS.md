# Sanas — Decisions

_Design/architecture decisions, newest first. Why we chose what we chose, and what we rejected._

## 2026-12-22 — Keep three complete install backups

Full profile copies include recordings and can fill the drive. After verifying both the new copy
and installed version, keep the newest three complete pairs plus the current copy and cutoff ties.
The writer hashes the new copy. Retention checks older manifests for SHA-256 format and exact file
membership without rereading every recording.

## 2026-12-15 — Agent Chat messages are kept with the meeting (text only)

Owner ruling 2026-12-15 ("yeah lets save those chat/notes"; Docket dk-60890dc0): a note left in the
chat during a meeting was lost at Stop. **Supersedes the "memory only; no DB" decision of
2026-12-14 for the messages.**

- **The owner's messages and the agent's settled replies are stored with the meeting** in
  `meeting_chat_messages` (migration v18, additive: `CREATE TABLE IF NOT EXISTS` plus an index, no
  existing row touched). Text only; an attachment is stored as source and label, never image
  bytes. A reply is stored once its turn settles (a reply still streaming at Stop is kept as
  `partial`); streaming partials are never written.
- **Pins and steering stay memory only.** The thread still resets at Stop; only the stored rows
  outlive it. Rows are not in search or history, and never in `suggestions.request_text` or the
  stored prompt (`privateInput` is unchanged): the chat store is separate from suggestions.
- **Bounded:** owner message 4,000 characters (the send cap), reply 20,000, attachment label 200,
  400 rows per meeting. Rows cascade with the meeting and follow a merge.
- **Shown in the Markdown export** as an `## Agent Chat` section. No renderer reading yet.
- Rejected: an opt-in per-meeting setting (the owner chose always-on; the note that prompted
  this was not predicted).

## 2026-12-15 — Initial live answers run at low effort

Owner decision (2026-12-15, ~10:42 AM CT): "Build B (low effort on live answers, measured
quality tradeoff is OK)". Supersedes the 2026-11-09 "medium effort" for live answers only:
Full automatic answers, Answer now, typed asks and Agent Chat text messages now send
`effort: low` on the same configured answer model and budgets (1,200; chat 2,400). More
detail and image answers (screen capture, attachments, chat with an image) keep the Full
profile's medium; Smart, Points, next points, audience and the classifier were already low.
Saved settings, the Full profile's model and budget, and the 600 ms endpoint are unchanged.
The rule lives in one place, `answerBase` (suggestion-requests.ts); no toggle.

Why: meeting 83 (v0.1.28, Full/Opus) measured a 6.7 s median request-to-readable, with
about 5 s before the first text at medium. Low effort is not disabled thinking: the
model-specific thinking policy in `claude.ts` is untouched. Condition: the validator checks
answer quality and Enter-to-first-readable on the installed app against meeting 83
(docs/plans/overlay-answer-speed.md); a request kind whose quality degrades goes back to
medium on the owner's call.

## 2026-12-14 — Chat image attachments: main-owned, one call, never kept

Plan `docs/plans/overlay-chat-unified.md` increment 2 (S6a/S7a).

- **One draft per meeting, in main memory, named by a token.** The renderer never sends a path,
  desktop source ID or image bytes: files come from main's picker, the clipboard is read by main
  on an explicit paste, windows are named by 60 s tokens that a new list replaces. Rejected:
  renderer-supplied paths or data URLs (an untrusted renderer could read any file).
- **The image rides exactly one provider call** with the message (`maxRetries: 0`) and is never
  persisted; later turns carry only its label. The draft is consumed only when the send is
  accepted, and a stale token refuses the send rather than degrading to text only.
- **An image sent with no text does not steer.** It asks `ATTACHMENT_DEFAULT_REQUEST` under the
  current steering and leaves the instruction and revision unchanged; a generic "what matters
  here" question would otherwise skew the next 120 s of suggestions.

## 2026-12-14 — Agent Chat: ephemeral, timer-expired steering, one call per message

Context: the overlay gains an Agent Chat (plan `docs/plans/overlay-chat-unified.md`). Choices:

- **(Messages superseded 2026-12-15: now stored as text.) Chat, pins and steering are meeting memory only; no DB.** Stop, a failed Start or a new
  meeting drops them. No schema change, no migration, nothing in exports or history. Rejected:
  persisting the thread (private owner text would outlive the meeting and enter search).
- **Steering expires on a 120 s timer** unless replaced or cleared, bounded to 600 characters.
  Rejected: "next N answers" (unpredictable in a fast meeting) and "until cleared" (a forgotten
  instruction would quietly skew the rest of the meeting). The revision advances on every
  change, expiry included, and never resets, even across meetings, so a stale card or buffered
  next point is always distinguishable.
- **One provider call returns both the suggestion and the reply,** split at a reserved separator.
  Rejected: two calls (double cost and latency, and the two could disagree).
- **A chat request's steering block holds the pins only;** the message itself is the lead, so it
  is not repeated as the "active instruction".
- **A chat card is stored as `manual_kind = 'typed'` with no request text** and the neutral,
  replayable `CHAT_INSTRUCTION` as its prompt. More detail replays from that prompt without the
  private message; the card cannot recover what the owner asked, by design.
- **Chat IPC answers the overlay window only,** and chat events go to the overlay alone.

## 2026-12-14 — Keep Suggestions and Agent chat visible together

The owner chose variant 01, Suggestion first, superseding the November 1 rail.
The owner reads the transcript in the main Live page. The overlay subscribes to meeting
state and keeps its two panes visible while the owner types, browses suggestions or uses Grab.
Meeting context and preferences open inside the protected window.

## 2026-12-10 — CI and release run on the ANU self-hosted runner (dk-fd1e51a5)

Owner ruling 2026-11-25: CI runs on ANU, not GitHub-hosted runners. `ci.yml` and `release.yml` use
`runs-on: [self-hosted, Windows, X64, sanas-ci]` with `shell: bash` (Git Bash); the runner is `anu-sanas`
(account `sanas-ci`, tools `C:\Tools\sanas-ci`, work/caches/logs `G:\sanas-ci`), installed by
`scripts/owner/anu-runner/` (dry run by default, `-Apply`, `-Verify`), ported from Family HQ ADR-121. Node 22
is pinned on the runner PATH, so `actions/setup-node` and `actions/cache` are gone and `node-setup` only asserts
the version; the npm and Electron download caches live under `G:\sanas-ci\cache` via the runner `.env`.
The artifact quota is exhausted, and every job is now on one machine, so the release `build` job passes
`release-candidate` to `publish` through `G:\sanas-ci\cache\runs\<run id>-<attempt>\` with
`scripts/ci/run-store.mjs` (3 days / newest 10 retention). The packaged Electron smoke moved out of the workflow
to a local Valhalla step before dispatch (Skippy ruling: not ANU, not hosted). One runner slot means CI and
release queue behind each other. Rejected: keeping hosted runners as a fallback (ruling forbids it), a
second runner slot (not needed for a sole-dev repo).

## 2026-12-01 — Work vs interview assistance mode, resolved at Start and saved on the meeting

Live assistance treated every meeting as an interview (resume stories, marked filler), so a work meeting got
answers that circled back to the job context. `resolveAssistanceMode` (`shared/meeting/assistance-mode.ts`)
now picks `work` or `interview` once at Start and `createMeeting` saves it in `meetings.assistance_mode`
(migration v17). Interview signals: the explicit Interview toggle (defaults on with a saved resume, the same
`interviewApplies` rule as the Interview profile), practice/mock, a saved resume or interview profile. No
signal means work. In a work meeting the resume is owner background only, never biography to speak from.
Old rows are backfilled as interview only if they kept a signal (practice, resume snapshot, profile
snapshot); an explicit Interview choice that left no trace was never stored and cannot be recovered.
Rejected: deriving the mode per request from the row (it cannot tell an explicit Interview with no resume
from a work meeting).

## 2026-11-09 — Mock interviewer idle prompt timing is a global, not plan data

`IDLE_PROMPT_MS` (30 s) and `IDLE_PROMPT_TEXT` in `mock-interview/turns/answer-wait.ts` stay module constants:
every plan wants the same gentle once-per-question nudge, while `silenceMs` really differs per plan. Add optional
`idlePromptMs`/`idlePromptText` to `LivePlan` only when a second plan needs different values.

## 2026-11-09 — Pre-commit typecheck: refuse a dirty TypeScript tree, then check the working tree

The hook must typecheck what is committed (915bd31 landed a broken import masked by an unstaged fix). Rule: when
TypeScript is staged, refuse the commit if any tracked .ts/.tsx has unstaged changes or any .ts/.tsx is untracked,
then run the fast `npm run typecheck` on the working tree, which then equals the commit. Rejected:
`scripts/typecheck-staged.mjs` (export the index to a temp dir and typecheck there), ~60 s on every commit.

## 2026-11-09 — Bounded reconnect replay and explicit voice reconfirmation

Supersedes the November 5 no-replay behavior. Retain up to 30 seconds of unsent PCM in
provider-owned memory and replay by original byte position. Bound socket pressure and pump
work; overflow pauses rather than silently cutting a gap. Already handed-off audio has no
provider acknowledgement and cannot be guaranteed recoverable. Recording/capture count once.

Mono raw speaker indices are connection-local. Allocate meeting-local IDs, retain historical
pins, and reset mapping before replacement transcripts. After a prior pin, request explicit
re-pinning on reconnect/resume. Cancel pending identity-dependent work and suspend automatic
answers/coaching until confirmation; manual Answer now remains available. Rejected: transferring
an index or guessing from voice overlap without validated voice matching. No schema migration;
existing repository relabeling and batch overlap rules remain valid for the new unique IDs.

## 2026-11-09 — Pause/resume hotkey: pause in main, resume through the window

Global `pauseHotkey` (Ctrl+Shift+P). Pause is main's own call (`togglePause`); the window's mic already
stops whenever the meeting leaves `live`. Resume cannot be main-only: capture (getUserMedia and the
loopback) is opened by the renderer, and main refuses a topology the meeting did not start with, so a
paused meeting broadcasts `MeetingResumeRequest` and `LiveMeetingPage` runs the same Resume as its button.
Rejected: main reopening the mic (capture ownership is renderer-side), and a hotkey that only pauses (the
interruption ends and the user would be back at the mouse). Repeat-guarded for 1 s like capture.

## 2026-11-09 — Closing the main window quits Sanas

The main window is the app. The overlay and mock windows are BrowserWindows too, so
`window-all-closed` never fires while one is open; `lifecycle/window-policy.ts` quits when the
main window closes (`before-quit` still ends a running mock first). Rejected: a tray/background
mode, and hiding the main window instead of quitting. A live non-mock meeting at quit is left
for `closeDanglingMeetingsAtStartup`. The same module hides the overlay when a meeting goes
idle (Stop, overlay Stop, end of a mock) by subscribing to meeting state, so
`services/meetings` no longer imports the overlay window.

## 2026-11-09 — Keep Full; retain 600 ms endpoint after continuation fixtures

Owner ruling: Full stays. Do not change saved settings, defaults, Full's Opus model,
1,200-token budget or medium effort. The comparison harness is an explicit experiment,
never a product preference change. Canned measurements establish wiring only.

Retain `ENDPOINTING_MS = 600`. Deterministic boundary fixtures preserve one complete
two-part question through 200/300/450/600 ms pauses at 600; both proposed 300 and 450
split the 600 ms continuation into two answer candidates. At 800 ms even 600 splits,
with all text retained. This is a conservative rejection of the trim, not real-STT
acceptance evidence. Keep 150 ms grace and 1,800 ms fallback unchanged.

Strict request equality stays. Rebuilding identical inputs is stable; adding a completed
told story reproduces a necessary `user-content` mismatch. Historical discarded prompts
were not retained, so the six diagnosed restarts cannot be assigned a field retrospectively.
New logs record category names only; no canonicalization is justified by this evidence.

## 2026-11-06 — Closed applications are hidden unless a job is linked

Owner choice: "closed means we got a notice of a failure", so the New-job picker lists only
`interview`/`offer` applications. A `closed` application appears only while a Sanas job is
linked to it, and then only to archive that job. Closed with no linked job is filtered out in
main's listing (`import/listing.ts`), so the renderer never receives it; the `closed-unlinked`
row status is removed.

- Rejected: showing closed rows greyed out or behind a filter (noise the owner does not want).

## 2026-11-06 — Deleting a job deletes its history (cascade)

Owner choice. Plan: `docs/plans/job-import-and-delete-v2.md`. Deleting a job removes the job and
all its meetings (normal and practice), transcripts, summaries, suggestions, snapshots, practice
results and audio recordings, plus glossary, saved resume, application link and legacy slides.
The confirmation states exact counts and that recordings are not covered by the database backup
and cannot be recovered; the default button is Cancel. A SQLite backup runs first and a failed
backup aborts. Unsorted (ID 1 and the name-resolved row) can never be deleted; a live, paused or
post-processing child meeting blocks deletion.

- **Why:** a job is one engagement; keeping its meetings under a deleted job, or under Unsorted,
  leaves history nobody can place and recordings nobody will clean up. The owner wants delete to
  mean delete, made safe by exact counts, a backup and a default of Cancel.
- Rejected: moving the meetings to Unsorted (silently mixes unrelated history into the catch-all
  and makes deletion unrecoverable in a different way); refusing while any meeting exists (forces
  deleting meetings one at a time first, with no single place that states what will be lost).
- The v13 `jobs_delete_guard` trigger refuses a job row that still has meetings, so no code path
  can cascade meetings away without `services/meetings/records/remove.ts` deleting their WAVs. Deletion
  is not atomic across files and the database: a failed removal keeps the job and reports what
  was already deleted.

## 2026-11-06 — Jobs from resumes interview packs

The resumes project produces one pack per application at interview stage and later; Sanas lists
them and creates or refreshes a linked job. Sanas only reads the packs and never writes the
resumes tree.

- **Source identity:** a job is linked by application ID plus the resumes root it came from. A
  different root is `source-mismatch`; Sanas never silently rebinds a link.
- **Conservative conflicts:** refresh is a three-way comparison (base/local/incoming). The resume
  is one unit and the glossary one collection (local notes count as local changes), never merged
  per term. Conflicts default to Keep Sanas, and the baseline advances to incoming after a
  confirmed review so an unchanged pack never re-challenges a kept value. Refresh never renames
  the job; closed offers an explicit archive, never a delete.
- **Snapshots preserved:** a meeting's resume/profile snapshots never change on refresh; only
  future meetings see new values.
- **Notes vs resume stay separate:** notes are verified master facts; the resume is candidate
  material and is never merged into job context.
- **Draft-at-import:** when a judgement field (talking points, persona, glossary, company info) is
  empty at create, Sanas drafts it once from notes, project scope and company/role/companyInfo,
  never from the resume, so unverified resume claims cannot leak into context. Drafts are labelled
  "Drafted by Sanas", editable before Create, and a provider failure never blocks creation.
  Refresh never drafts. Rejected: drafting from the resume (leaks unverified claims) and drafting
  on every refresh (would overwrite deliberate local values).
- **CLI contract:** `node <root>/_hunt/cli/sanas-packs.js --json`, one file per command; exit 0
  with a JSON summary, or non-zero with one stderr line (shown sanitized, max 160 chars). The
  producer owns generation and also removes packs that dropped below interview.

## 2027-01-02 - Ambient first publication

Reject a repeated headline at three shared content terms and 60% coverage. Card #1099 also
requires matching two of three terms in a labelled opening clause and folding doubled consonants
in -ing forms. The narrower clause check keeps additional detail from masking a repeated opening.
Use finalized speech and the existing candidate thresholds for a change of floor, including a new
question or request from the original speaker (`looksLikeResponseCandidate`). Leave explicit
requests and visible streams alone.

## 2027-01-02 - Opus waits for classification

Only non-Opus models speculate. Meeting 83 discarded 49 of 57 early calls for a modeled
574 ms median saving on six delivered answers. Check the resolved model in either mode.

## 2026-11-05 — Neutral speculation for every accepted verdict (answer latency, round 2)

One neutral prompt serves all six accepted verdicts, allowing promotion without a verdict-only
replacement call; `other` retains its explicit reference-answer prompt. Cost remains at most
one speculation per candidate on a free lane. [Rationale and rejected alternatives](archive/DECISIONS-2026-11-latency.md).

## 2026-11-05 — Tolerant but conservative classifier verdict parsing

Haiku returned "room question" (dk-98a73491) and the strict parser failed the turn closed.
`assistant/classifier/classifier-verdict.ts` now accepts exactly one kind and one addressee as whole words in
either order, any case/punctuation/labels, or `none` alone. It still fails closed on empty or
over-long (>120) replies, competing kinds/addressees, `none` mixed with a positive, incomplete pairs,
substrings/plurals and any hedge/negation/alternative word (not, or, maybe, unclear, ...). Evidence
stores the canonical verdict, and a rejected reply only as a shape (category, length bucket, token
order, punctuation flags), never its text. Prompt, deadline, cancellation and suspension unchanged.

## 2026-11-05 — Reconnect offsets follow the PCM stream; stalled sockets are retired at 9 s

The old "offset = last final's end" rule stamped speech after a reconnect earlier than the WAV.
`stt/deepgram/deepgram-session.ts` now counts every PCM byte handed to `sendAudio` (including chunks dropped
during backoff) and freezes each socket's offset at the cursor where its first transmitted chunk
started; it applies to finals, interims, endpoint, utterance-end and VAD alike. A `ResultWatchdog`
(9 s without any Results while audio flows) retires a silently stalled socket, emits one reset and
reuses the bounded backoff. The unsent-audio no-replay policy here is superseded by the November 9 decision. Rejected:
wall-clock offsets (jitter), offset from socket open (ignores the first chunk's real position).

## 2026-11-04 — Presentation mode retired; meeting context can be entered before Start

Owner decision: drop presentation (slides) mode completely. It supersedes the 2026-10-30
teleprompter/lanes decision and the 2026-11-03 per-meeting deck opt-in. Removed: job decks and
import, the deck checkbox, the overlay Slide workspace and Ctrl+4, Previous/Next IPC and global
hotkeys, deck-scoped Apply, slide position hints and the current-slide coach. Answers, typed,
capture and audience requests get conversation plus meeting context; Next point always uses the
ordinary coach. One system prompt (persona, job context and talking points, glossary, candidate
facts) is frozen per meeting at Start.

**Meeting context before Start.** The Live page's Meeting context box (beside the job picker)
is sent as `{ interview?, meetingContext? }` (one named options object replaces positional
arguments; unknown keys such as `usePresentationDeck` are refused, never ignored) and saved as
context revision 0 in the meeting-creation transaction, before assistance or STT start. The
same text is then editable through the existing Live and overlay editors (text-only revisions).
Rejected: a localStorage draft (meeting text would outlive the app session); a separate
"agenda" field (one context concept is enough).

**Storage, no migration.** All tables stay; nothing is deleted or rewritten. Nothing writes
`job_slides`, `meeting_slides` or `meeting_slide_events` any more. The one exception: every
new meeting still gets its empty version-0 `meeting_deck_versions` row, because context
revisions and saved answer grounding have foreign keys to it. Removing it needs a separately
scoped migration. Historical markers stay readable in history, exports and regenerated
summaries (the only place slide titles still reach a prompt). Saved presentation hotkeys are
dropped by the existing settings normalization (unknown keys are ignored on load and omitted on
the next save) rather than an eager settings rewrite.

**Merge with context (owner ruling, replaces "contextual merges are deferred").** Merging is
allowed when at most one selected meeting has meeting context — nonempty initial text or any
applied revision, a later clear included. That history moves onto the kept (earliest) meeting:
when it belongs to a later part, each revision shifts by +1 (after the kept meeting's empty
revision 0) and by the part's time offset, and that part's suggestions shift their
`context_revision` with it. When the kept meeting has the context, the other parts' suggestions
have their revision reference cleared (they were made without it). Two or more parts with
context stay refused: interleaving independent histories has no honest answer. Meetings with
recorded slides or slide events stay refused (the empty version-0 row does not count).

; earlier talk is background

A real interview review found about a quarter of the technical-section answers dragged an
earlier topic's technology or project story into a new question ("broken record"). Causes: the
newest-6,000-char window was mostly the previous topic and nothing labelled it background;
Answer now carried no focus turn at all; the anti-repeat list was 3 headlines (the stories sat
in body lines) and absent on Answer now. Now every answer request carries the question it
answers (Answer now: the latest substantial other-speaker turn, `turns/latest-question.ts`),
the prompt shows "Earlier conversation (background only)" (2,500 chars) then "Current
exchange" (question onward, 4,000 chars), the system prompt gains a current-question rule, and
told stories (last 6, headline + first prose line) replace the headline list in automatic and
Answer now prompts. Next points follow the same shape and may not introduce a technology,
employer or project Me has not mentioned. Typed, capture, audience and More-detail prompts are
unchanged (an explicit ask outranks dedupe). Rejected: shrinking the window (loses follow-up
context); dropping earlier transcript (follow-ups like "a service like that" need it); deduping
by headline only (already failed). Checked by the paid `scripts/eval/topic-switch.ps1`
(invented fixture, old vs new prompts).

_Follow-up, same day:_ the first eval showed Node-services questions still reaching for the
federation story and factual checks running past 40 words. The system rule now says: when the
asked technology is in several resume roles, pick the best match that is not already told (even
if older; "recently" is not a reason to go back), and if the only match was told, answer at the
level of the technology; a back-reference ("like that") means the immediately preceding
exchange. Factual/inventory checks are capped at 40 words in the system prompt and the
initial-answer-depth rule. The eval scorer counts a bare employer name only in a strict tally;
the corrected tally ignores it and ignores terms from the exchange a question refers back to.

## 2026-11-04 — One slow classifier check must not blank automatic answers

Owner report (v0.1.15): a single 2.5 s Haiku timeout suspended all automatic answers for 30 s and showed the unavailable banner. A failed or slow check now fails closed for its own turn only; suspension (30 s, banner) needs 3 consecutive failures, and any success resets the count. Deadline stays 2.5 s. Rejected: raising the deadline (adds latency to every answer).

## 2026-11-04 — Moving a meeting to another job drops its resume and profile snapshot

Owner ruling after a meeting started under "Ten Mile Square" was filed under "Constellation" and
could no longer be merged with the adjacent Constellation meeting (merge refuses biographies).
The snapshots came from the wrong job, so a real job change clears the meeting's resume
(name + text) and Interview-profile snapshot; transcript, suggestions, summary and audio stay.
Same-job move is a no-op. Live/paused meetings still cannot be filed. Schema v12 reworks the two
immutability triggers to allow clearing to empty text only while `moveMeetingToJob` holds a
`meeting_snapshot_clear` guard row inside its transaction; every other edit still aborts.

## 2026-11-04 — The resume lives on the job (owner reversal)

Owner ruling: one job per interview, so the resume belongs to the job, not to each Start.
Supersedes the ownership part of 2026-11-03 "Immutable per-meeting candidate facts" (a draft
attached at every Start, including Unsorted). Plan: `docs/plans/job-resume.md`.

- **Saved per job.** Schema v11 `job_resumes` (one optional row per job: display name + extracted
  text, never the binary or path). Edited on the job's own **Resume** tab with an explicit
  **Save resume**, like Presentation; the header Save does not cover it. No row = no resume.
- **Snapshotted at Start.** Main reads the selected job's saved resume inside serialized Start
  (`context/grounding/start-grounding.ts`) and copies it onto the meeting through the unchanged v9 columns
  and immutability trigger. Editing or removing the job's resume affects only later meetings;
  live, paused and past meetings keep theirs. Live and Mock share this path; neither Start
  accepts an attachment any more.
- **Unsorted gets none.** Starting with no job resolves the resume to null before the fallback
  bucket job is supplied. (Explicitly choosing a stored job named "Unsorted" is ordinary job
  selection; the Live picker hides that row.)
- **Interview default.** Live's checkbox defaults on when the selected job has a saved resume;
  an explicit choice wins and is sent; an untouched box sends nothing and main decides from what
  is saved at Start. Mock always applies the profile. Precedence (resume, then profile) unchanged.
- **Assumed defaults (plan §7):** no backfill from past meetings into jobs; Mock uses the saved job
  resume with no per-session override.
- Kept from 2026-11-03: immutable meeting snapshots, merge refusal, untrusted-data framing,
  local-only privacy, deterministic STT hints, offline PDF/DOCX import (now a draft on the Resume
  tab).
- Rejected: reading the job's resume live during a meeting (history and grounding would change
  under the user); a reusable resume library (one job per interview makes it unnecessary);
  auto-saving on import (an import is a draft until saved).

## 2026-11-04 — The mock interviewer waits for the candidate's answer

Owner report (v0.1.13): "the mock interview is moving too fast". Silence was measured from the end
of the question, so reading a suggestion or thinking got cut off.

- **Silence counts only after the candidate has spoken** (user-role interim or final text; raw mic
  VAD only extends an answer, never starts one; interviewer speech never counts). Then 4000 ms of
  candidate silence (`silenceMs` in both live plans, was 2500) advances.
- **Safety net:** if the candidate never speaks, one gentle spoken prompt after 30 s ("Take your
  time — whenever you are ready."), not a transcript turn; Skip (Ctrl+Alt+Right) and the plan's
  duration limit still apply.
- Rejected: counting silence from the end of the question with a longer value (still cuts off
  thinkers); repeating the prompt (nagging).

## 2026-11-04 — Speculative answers and a 150 ms turn grace (answer latency)

_Speculation scope superseded 2026-11-05: now neutral for every accepted verdict._

The owner found automatic answers slow. The path was serial: endpoint + 350 ms grace + Haiku
verdict (warm median 697 ms) + Sonnet first token (warm median 1,182 ms). Plan:
`docs/plans/answer-latency-diagnosis.md`.

- **Speculate the answer alongside the classifier.** When classification starts on a free ambient
  lane, the `question me` answer starts too, unpublished, and is promoted only if the verdict's
  ordinary request is the identical prompt; anything else discards it silently and the ordinary
  path runs. Saves min(classifier, answer TTFT): ~0.7 s per accepted question. **Accepted cost:**
  one extra answer call per classified candidate the classifier rejects or retargets (none,
  other, request, room, failures), plus the ordinary call that replaces a mismatch. Counted in
  diagnostics and a Stop log line. Fail-closed visibility is kept: nothing is shown or stored
  before acceptance, and cooldown/ledger are consumed only on promotion.
- **Grace 350 → 150 ms**, endpointing (600 ms) and the 1.8 s fallback unchanged: ~0.2 s on every
  boundary-completed turn. Tradeoff: speech resuming 150–350 ms after a boundary's arrival now
  starts a new turn instead of continuing (a premature answer, then a superseded one). Live,
  Deepgram only endpoints after 600 ms of silence, so short pauses never reach the grace.
- Rejected: speculating every verdict type (silently changes addressee semantics; superseded 2026-11-05 by neutral wording); speculating on
  interims (unstable text, far more spend); a second automatic-answer pipeline; removing classifier
  spacing or cooldown (no measured cost); a shorter classifier prompt or endpointing change in the
  same step (one proven change at a time).
- Expected: first readable text ≈1.9 s after speech end, from ≈2.8 s (nominal; owner measurements were slower, see 2026-11-05 stage timing evidence).

## 2026-11-03 — One meeting-grounding read

Resume and Interview profile are two snapshots of the same idea: what the user can truthfully say about
themselves in this meeting. They are read together by `getMeetingGrounding(id)` (`{ resume, interviewProfile,
hasBiography }`) and every consumer (STT hints, candidate facts, re-diarize, merge guard, status cue, prompt
fallback) uses it, so "no biography" has one definition and the service holds no resume/profile caches.
Escaping/framing live in neutral `assistant/prompts/candidate-data.ts` so the two artifacts do not import each other.
Rejected: keeping per-artifact getters plus caches in `meetings/index.ts` (two sources of truth, drift risk).
A renderer-facing `StartRequest` is separate from the main-resolved `MeetingCreateInput`, so a renderer-supplied
profile is unrepresentable.

## 2026-11-03 — Permanent profile, scoped to interviews

Keep one plain-text Interview profile in the existing local Settings JSON, with the same
Save/Discard workflow as other settings. This is reusable biography, not job context or a
resume replacement; a separate profile database/editor would add needless machinery.
The profile has a 40,000-character limit and guidance for About me, Go-to stories,
Strengths and weaknesses, Why I'm looking, Rate and availability, and Anything else.

Only main's Start path selects the saved text. Mock always applies it. Live's Interview
checkbox defaults off, turns on when a resume is attached, and permits an explicit off
override. Editing an existing attachment preserves that override; a new import enables
it again. Successful Start resets the draft toggle. _(Since 2026-11-04 the default follows
the selected job's saved resume; see that entry.)_ Ordinary work meetings receive no
profile. An omitted service option defaults to resume presence for older Start callers.

Schema v10 stores the selected text with the meeting in the creation transaction and
rejects later changes with an immutability trigger. Settings edits and historical filing
never rewrite it. History exposes a profile-used flag rather than copying biography onto
every renderer meeting object. Profile-bearing merges are refused, as resume merges are,
until provenance-preserving merging exists.

Grounding precedence is per-meeting resume, then general profile stories, then plausible
marked filler. Both prompt bases and saved More detail grounding contain the escaped
snapshot. Profile markup uses the resume's escaping function and is framed as data, never
instructions. Summaries can use it as background, never evidence of speech. Employer/tech
hints use the existing heuristic through meetingKeyterms for streaming, resume and batch;
provider budgets stay behind SttProvider. No new endpoint: selected profile data leaves
only through the configured assistant and derived STT hints, with existing summary/email
behavior. The practice cue is now “No resume or profile” only when both are empty.
Model-backed quality and injection resistance are NOT VERIFIED by deterministic tests.

## 2026-11-03 — Always a usable answer: plausible filler, marked

Owner decision (chat, 2026-11-03), superseding the Nov 2/3 "never invent personal history"
policy and the "No resume attached" limitation notice: "even with no resume, it should still be
fabricating ambiguous answers, even with a resume it might not have the details to answer a
question thoroughly." Sanas always gives a speakable answer. Supplied candidate facts come first
and are never contradicted; with none, or thin ones, the model writes a plausible first-person
answer in general but concrete-sounding terms ("a payments integration where I owned the API
layer"), avoiding hard-to-defend specifics (exact metrics, named employers or clients, dates, team
sizes) and keeping uncertain numbers hedged. No stalling lines, no "Let me check the exact count",
no fill-in [placeholder] templates in live answers; More detail extends the same story the same way.
Only a garbled or cut-off ask still earns a short clarification.

Marker: anything not backed by supplied facts or the transcript is wrapped in `⟨…⟩` (U+27E8/27E9).
Chosen because it is a single pair of characters that never occurs in speech, code or Markdown, so
no escaping or parser change is needed; the safe renderers dim it (italic, reduced opacity) and
every plain-text surface (Markdown export, remembered headlines) strips it, leaving speakable prose.
Stray or unclosed markers (streaming prefixes) degrade safely. The practice-meeting "No resume"
status cue stays. Prompt tests establish instructions and wiring only; paid-model compliance
(marker use, restraint on specifics) is NOT VERIFIED.

(Superseded in part: the earlier entry below.)

## 2026-11-03 — Open experience answers need biography, not a stall

Refine the missing-fact policy: open behavioural asks are not short screening checks.
With supplied candidate facts, name one specific project or employer in the first speakable
sentence, then give problem → action → result in at most two supporting lines within the
80-word compact target. Omit unsupported details and preserve uncertainty in numbers.
Without biography or a resume, show “No resume attached — I can't draw on your experience
for this”, with at most one structure hint. A resume with no relevant facts gets an honest
missing-experience notice instead. Explicit biography in notes or speech still counts;
job descriptions and fictional practice plans do not. Factual verification keeps its short
clarification policy; More detail remains grounded to its saved source.

Mock setup reuses the existing per-meeting attachment and validation. The persistent
“No resume” cue is practice-only and depends on attachment absence, not inferred job intent:
there is no reliable resume-expected flag for ordinary jobs. Ordinary work meetings are not
nagged. The cue is independent of any biography supplied in notes and survives pause/resume.
Prompt tests establish instructions and wiring, not paid-model compliance.

## 2026-11-02 — Mock interview is a product flow with practice records

Owner request: use saved app keys, choose a plan/job and press Start in a Mock interview tab.
Promote the one engine into `services/mock-interview/`, bundle its plans/screens, and retire
the live script launcher. Scripted/audio tiers remain isolated automated harnesses. The app
uses the normal This PC capture helper and meeting service; both capture-owning pages remain
mounted across tabs. No provider keys, network access or suggestions enter the interviewer UI
or interviewer prompt. Keep the existing provider seam and deterministic planned fallback.

Use a schema flag, not a title prefix or isolated database, to distinguish practice. v8 defaults
old rows to normal; normal lists/search/history retrieval exclude practice centrally in repos.
Full records/results remain available in past practice sessions. Refuse practice merges and
skip automatic summary email; explicit single-session actions remain available. Retention and
startup recovery still manage all records, including practice storage.

Choose renderer speechSynthesis with an explicitly local Windows voice. This avoids spawning
PowerShell, supports cancellation/ACK from the visible window and uses default output for real
loopback. Reject unavailable local voices instead of silently using a remote service. A bounded
ACK timeout ends capture on output failure. Offline voice availability, actual Windows playback
and loopback are owner acceptance checks; stubbed tests cannot establish hardware behavior.
Keep first-visible as broadcast evidence and label it; do not claim compositor timing.

## 2026-11-02 — Live rehearsal counterpart uses the existing assistant transport

**Superseded by the product decision above; retained as history.**

Keep the guided interviewer under `rehearsal/live/` as a separate consumer of
`AssistantProvider`, using Claude through the existing main-only SDK implementation.
Its explicit input contains persona, current/next question and finals from both channels;
it never reads the suggestion store, assistant prompt or suggestion stream. Projecting those
fields at the provider boundary prevents accidental extra properties from leaking suggestions.
The engine enforces topic order, follow-up caps and total duration; model output only selects
a permitted follow-up or the next planned topic. Invalid/failed/timed-out generation falls
back to the next planned question. Reuse the transport/key rules rather than adding an SDK
client or allowing the model to control screens or meeting lifecycle.

Use the normal owner-started Live page capture, requiring This PC stereo, rather than an
injected microphone or another renderer audio implementation. Offline Windows speech goes
to the default device and only real loopback STT enters the meeting. The explicit rehearsal
gate remains the sole entry. Shares reuse fixtures but leave real screenshot acquisition
under owner control. Silence means a received owner final followed by no owner activity for
the configured interval, not a wall timer after the interviewer speaks. Skip/end are explicit
rehearsal global controls with fail-fast registration. Live content is reported, never graded
against a scripted rubric. First-visible retains the existing broadcast timing proxy.

## 2026-11-02 — Stacked questions get one combined suggestion

Diagnosis follow-up (owner ruling): keep the existing ledger clearing and fail-closed policy.
Five absent paid answers lack enough retained evidence to identify their suppression paths.
Add correlated outcomes before considering policy changes; canned success is not paid acceptance.
Initial answers must never invent the user's history. Revised November 3: live factual
verification uses a short clarification or "let me check" for missing specifics, never an
affirmation followed by blanks. Labelled fill-in templates are for explicit preparation or
More detail only. Notes hold verified biography even when a deck suppresses talking points.
Detail remains expanded and grounded to its original source.

Owner decision, from the rapid-qa rehearsal: with 8 back-to-back questions the ambient lane
answered only the last few, silently dropping the rest. Now a question overtaken before any
suggestion covered it is carried forward, and the single request for the newest question lists
all uncovered ones (`meetings/assist/automatic/question-ledger.ts`): **at most 3 questions** (the newest
plus two carried), only those asked **within 30 s**. A started request marks its questions
covered, so they are never re-asked; the user answering (>= 3 words), Answer now, and any
invalidation clear the ledger. The prompt asks Claude to address each question briefly, in
order, in one scannable suggestion. Explicit Answer now is untouched. Rejected: latest-only
(drops asks, the bug); one card per question (floods a whisper-quiet overlay, multiplies
cost and cooldown hits).

## 2026-11-02 — Product framing: meetings, Q&A and interviews

Owner decision, superseding the 2026-08-27 "not an interview tool" framing. Sanas is a live
copilot for the user's multi-job/client meetings _and_ for question-driven conversations —
Q&A sessions and interviews. The per-job context packs stay the grounding source; an interview
or Q&A is just another meeting with its own context. Consequences: the CLAUDE.md ground rule
and README framing are rewritten; the rehearsal harness ships mock-interview and rapid Q&A
scenarios as its main question → suggested-answer stress test. Rejected: keeping interviews
as test fixtures only — the owner wants interview use supported as a product purpose.

## 2026-11-01 — Main window without a native title bar; Settings paged, not scrolled

Owner feedback on the v0.1.6 face-lift: the default Windows title bar still sat above the new
header, and Settings "just scrolls to sections".

- **The app header is the title bar** (Command Deck's pattern, dk-2ed6dd39 there). The main
  window uses `titleBarStyle: 'hidden'` + `titleBarOverlay`: Windows still draws the real
  min/max/close buttons (so Snap Layouts on maximize keep working) at the right end of the
  header, in the header's own colour (`--panel`) and at its height (51 px, so the header's 1 px
  bottom border runs under them). `.app-header` is `-webkit-app-region: drag` (double-click
  maximizes, drag-to-edge snaps) and every control in it is `no-drag`; its right padding is
  computed from `env(titlebar-area-x/width)` rather than a measured constant, so it follows the
  real caption-button width at any DPI and gives no reserve in the browser preview.
  Colours/height have one source, `tokens.css`; `main/windows/window-chrome.ts` mirrors them for
  the BrowserWindow and a test fails when they drift. Rejected: `frame: false` with drawn
  buttons (loses Snap Layouts and native hover/accessibility); a separate 32 px strip above the
  header (exactly the extra band the owner objected to). The overlay window is unchanged.
- **Settings shows one section per page.** This supersedes "anchored groups on one page"
  below. The original worry — sub-pages hide unsaved edits in other sections — is answered by
  keeping the one page-wide draft (`useSettingsDraft`) above the pager, so edits survive page
  switches, and by keeping the Save/Discard bar under the pane on every page. The index selects
  a page (Up/Down move between them); each page scrolls on its own. The incoming page slides and
  fades in for 200 ms in the direction of travel (down the index = rises; back = drops; sideways
  in the narrow strip), only the entrance animates, and reduced motion gets a 120 ms cross-fade.
  The scroll-spy (`useSectionSpy`, `activeSectionId`) is gone: one navigation model. Trade-off:
  Ctrl+F no longer finds a setting on another page.

## 2026-11-01 — Shared controls layer, scoped library CSS, and who owns what Save sends

Follow-up to the main-window face-lift, from its structure review.

- **Layering.** `tokens.css` and `controls.css` are imported by both windows; the library-only
  rules in `controls.css` are class-scoped (`.field-row-*`, `.switch`, `.badge`) or `.app`-prefixed
  so they never restyle the overlay (GOTCHAS). The library's small shared components live in
  `app/controls/` (one component each, styled only from `controls.css`); the overlay keeps its own
  `overlay-app/controls/`. Rejected: one shared component package for both windows (the overlay's
  controls are deliberately different and tiny).
- **Save-patch ownership.** Settings is one page-wide draft, but some keys are written elsewhere
  (overlay bounds/split, meeting source) or travel as typed secrets. `settings-draft.ts` declares
  `PAGE_OWNED` and `NOT_PAGE_OWNED`; the types force them to cover `keyof Settings`, so a new setting
  must be classified before it builds, and Save sends only page-owned keys (a stale copy of a
  key another surface wrote can never overwrite it). Keys that change under the page while it is
  open (`overlayOpacity`) are named in `useSettingsDraft` and update draft and baseline together.
- **One set of limits.** The Save gate's checks (model required, cooldown range) read
  `src/shared/settings-limits.ts`, the same constants main's schema uses, so the page cannot
  accept what main would silently drop.

## 2026-11-01 — Library window: a top app bar and a two-pane Settings with one gated Save

The main window looked unfinished next to the redesigned overlay: a sidebar holding the nav,
a loose status line and the overlay hotkey at the bottom-left, and a Settings page that was
one long column of cards with raw checkboxes, unlabelled hotkey rows, a bare "idle" update
status and a Save button that never said whether anything was unsaved.

Benchmarked against VS Code, Linear and Raycast settings: all three keep a section index
always visible beside a scrolling list of rows (label and help left, control right), use
switches for booleans, and make unsaved/saved state obvious. Felt target: any setting one
click from the index, nothing browser-default, and the save state readable at a glance
without scrolling.

- **Top app bar replaces the sidebar** (`app/shell/AppHeader.tsx`): mark + name, page tabs,
  a meeting status pill that opens Live, and the Overlay toggle with its hotkey. It mirrors the
  overlay header and gives every page the full window width. Narrow windows drop tab labels to
  icons first. Rejected: keeping the sidebar and adding a header (two chrome surfaces, and a
  Settings index would be a third column).
- **Settings is anchored groups on one page, not sub-pages.** _(Superseded the same day: paged
  Settings, above.)_ Save is page-wide (one draft
  across all sections), so splitting sections into separate views would hide unsaved edits in
  other sections. A sticky index with scroll-spy gives sub-page navigation without that;
  Ctrl+F still finds any setting.
- **Save is gated, not best-effort.** The bar appears only when there is something to say:
  unsaved changes (with Discard), fields Save would refuse, saving, saved, or a failure. Values
  the main schema would silently drop (empty custom model, cooldown outside 0–60) block Save
  with the field marked, instead of saving the rest and reverting that field.
- **Controls are shared, small and library-scoped** (`app/controls/`: Switch, FieldRow,
  Badge), styled in `controls.css` next to `.btn`. The overlay keeps its own `ov-*`
  vocabulary for now; unifying its switch with `Switch` is follow-up work.
- **Settings layout gets its own layer** (`styles/settings.css`). This refines the 2026-09-09
  "no per-page stylesheets" rule: control vocabulary still lives in one shared place; a page
  whose layout alone is ~300 lines gets a layer rather than pushing `pages.css` past the size
  cap.

## 2026-11-01 — Answer-first overlay: a rail of workspaces, a kept divider, no auto-switching

The overlay had grown into a stack (status, toggle, tabs, transcript, splitter, answer bar,
composer, capture/audience/detail buttons) where the answer sat below everything and controls
rendered with browser defaults. It is now **answer-first**: the selected suggestion is always
visible, and one secondary workspace — **Answer · Ask · Screen · Slide · Transcript · Context** —
is chosen from a compact vertical rail (Ctrl+1–6 while the overlay is focused; Ctrl+, opens
preferences; Esc returns to Answer and releases focus). Opacity and Answer every question moved
into a preferences popover; the system-audio warning, meeting error and capture progress stay
in a persistent status region outside the workspaces.

Owner decisions (plan section 8): keep a **draggable divider** between the answer preview and
the workspace below, its ratio persisted in the existing `overlayWhisperRatio` setting (the
answer's share; Answer mode gives it the whole column). The planner's proposal to remove the
splitter was rejected. **Every meeting opens on Answer**, decks included; no slide, context,
transcript or answer event ever switches the workspace — the navigation reducer has no such
inputs. Requested answers select their card without changing workspace or focus.

Local shortcuts only: no new global registrations (collision risk), the six existing globals
are unchanged. Workspaces stay mounted and inactive ones are `inert`, so drafts, the screen
attachment, history selection and scroll survive switching. Rejected: full-screen task tabs
(the answer disappears while asking), remounting views per tab (lost drafts), and a
deck-opens-on-Slide default (surprising focus change mid-call).

## 2026-10-31 — Screen capture is an explicit, unsaved still sent once

During a client or team meeting the owner can press **Capture screen** (overlay button or
Ctrl+Shift+S) or **Attach screen** in the Ctrl+Shift+K composer. Each is one explicit still, never
continuous capture. The display is the one under the overlay (its bounds, even when hidden), or the
one under the cursor when there is no overlay window yet; identity is the display ID matched to the
capture source's `display_id`, never source order or names. A display that vanished is a retry
message, not a silent capture of another monitor. The image is bounded to a 1,568 px long edge and
1.15 MP, PNG first, JPEG 85/75 and a bounded downscale under 2 MiB, never upscaled, within a 5 s
acquisition deadline. The overlay keeps unconditional content protection.

**Owner scope cut:** images are **not persisted**. The bytes live in main memory for one provider
call (or as the one composer draft per meeting) and are discarded after; only the answer text is
saved. The provider gets one call per explicit action, with automatic retries off. More detail on a
screen answer works from the saved answer text only. Because the `suggestions` CHECK constraint has
no `capture` kind, a screen answer is stored as `typed` with a `[Screen capture]` request-text marker
that the repositories map back; there is no schema change. Admission is the existing requested-lane
check plus one "capture preparing" flag. Rejected for now: saved thumbnails and capture files,
schema v8, lane reservation across the asynchronous capture, image replay for More detail, window
or region pickers, OCR and multiple attachments (`docs/plans/screen-capture.md` §1–7 keep the full
design if they are wanted later).

## 2026-10-31 — Main-process output is kept in a local, redacted log file

The installed app has no console, so a failure left no trace. Normal startup now writes main-process
console output, uncaught exceptions and unhandled rejections to `sanas-main.log` under Electron's
logs directory (`%APPDATA%\sanas\logs`). The file rotates once at 5 MB, so at most two capped files
exist. It stays local like all other Sanas data and is never uploaded. Values with secret-like names,
provider-token-shaped strings and settings payloads are redacted before they are written: API keys
must never reach disk outside the settings store. `--smoke` runs never install the logger. Rejected:
a logging library, which is more dependency than a single-process, single-user app needs.

## 2026-10-30 — Overlay hidden from screen capture

The overlay is always excluded from screen capture because it carries the owner's private presenter
notes and suggestions for their own client work while they share a screen. This applies only to the
overlay window; the main window remains capturable. The trade-off is that the overlay is also blank
in the owner's own screenshots and recordings. There is no toggle, by owner choice. This privacy
boundary was originally noted as not shifting the product toward interview use; see the
2026-11-02 reframing, which now includes interviews.

## 2026-10-29 — A meeting summary is a knowledge extract, not a recap

Post-meeting output is meant to be useful weeks later, so the summary now preserves durable
knowledge in optional Markdown sections: overview, decisions, learned facts and process knowledge,
exact technical specifics, open or unverified questions, and people/roles. Action items remain in
their existing database column and outer model delimiter so existing meeting, export, and email
flows keep their contract. Rejected: a fixed 4–8 sentence recap, because meeting value does not
scale to a fixed paragraph count and long technical meetings lose the constraints and exact tokens
the owner needs later.

The transcript window grows from about 30k to 120k characters and the output ceiling scales from
1,500 to at most 8,000 tokens. This is a bounded ceiling, not a requested length: short meetings can
stay concise while long meetings have room. The meeting view and HTML email render only the small
Markdown subset the prompt requests (bold section labels, lists, emphasis, and inline code), keeping
model output as text rather than accepting arbitrary HTML.

## 2026-10-29 — Answer completed turns, not segments; coach the user's next point on request

Answering each final segment fired mid-sentence and on fragments. Sanas now assembles
**completed turns** (`services/turns/`) and answers those. A turn closes on an acoustic
boundary (Deepgram endpointing / UtteranceEnd) followed by a 350 ms continuation grace, with a
1,800 ms no-speech fallback. Rejected for now: semantic endpointing — an extra model in the
latency path before there is evidence the acoustic grace is not enough.

A loose local prefilter hands candidates to a Haiku **classifier** (question | request |
objection | none). It **fails closed**: on timeout, error or malformed output nothing fires.
Rejected: failing open (an outage or slow call would turn every turn into an answer — cost and
overlay churn at the worst moment). "Answer now" bypasses both, so the user always has a path.

**Next point** coaching, which suggests what the user could say while they are still talking,
is **opt-in** (`coachWhileTalking`, default off): it is unprompted help aimed at the person
speaking, which some will find distracting, and it costs real calls (~$0.11/hour). It shares
the **ambient lane** rather than adding a third, so one automatic thing streams at a time.
Delivery is **buffered**: nothing is published unless the whole result is complete and still
fresh, so a stale or cancelled next point never flashes in. Tradeoff: no token streaming for
next points. Coverage is bounded to recent context (a 2,500-char background transcript, the question being
answered and the current explanation; it was 6,000 chars of transcript before 2026-11-04) so the call stays fast and cheap.

A mic-only reading of a This-PC meeting labels every voice as the user (GOTCHAS.md), so a
**capture-health warning** appears when the loopback channel is digitally silent while the mic
is hearing speech. It is **advisory**. Rejected: auto-relabelling heard voices as others, or
silently switching to mono — either guesses at identity from a signal that ordinary remote
silence can also produce, and would rewrite what the user sees. Coaching continues because
ordinary remote silence can raise the advisory warning during a presentation or rehearsal.

## 2026-10-29 — Whisper modes share one compact, safe display contract

Ambient help now has three useful behaviors: **Smart** (the default) gives the actual answer
for concrete asks such as code, commands, numbers, definitions and formulas, but remains a
short line to say for everything else; **Full** answers every trigger; **Points** keeps ambient
coaching terse. “Answer now” is always Full. Smart preserves the old lightweight ambient
feel while fixing the real-world failure where a direct code request received only coaching.
Full/on-demand requests use the answer model and a larger token budget; Smart/Points ambient
requests keep the nudge model and tight budgets.

Every suggestion is shaped for the 380×460 overlay: one bold headline of roughly 20 words,
optionally one minimal runnable fenced code block capped at 25 lines, then at most two short
lines. A purpose-built renderer recognizes only that subset and inline code; model text is
always rendered as React text, never HTML. Rejected: general Markdown (extra bundle and a
wider parsing/XSS surface) and unrestricted chat prose (not glanceable during a meeting).

## 2026-10-29 — Separate configurable models for nudges and full answers

Ambient nudges optimize for latency and repeat throughout a meeting; requested answers,
summaries and Ask-your-history optimize for depth. They therefore have separate Settings:
nudges default to `claude-sonnet-5-5`, while full answers default to
`claude-opus-5-5`. The three current Opus/Sonnet/Haiku 5.5 IDs are convenient choices,
and a custom ID keeps a new model usable without an app release. The provider receives the
model per request and remains the only Anthropic SDK boundary. It sends effort only for
known Opus/Sonnet 5.x IDs because that parameter is not supported by every model.

The ambient question heuristic remains local and unchanged, but its former fixed 20-second
cost guard is now adjustable from 0–60 seconds and defaults to 5. The trigger reads the
current value for every candidate so a saved change applies without restarting a meeting.
(Superseded in part by “Answer completed turns, not segments”: the heuristic is now a loose
prefilter ahead of a classifier, and the cooldown gates automatic answers to completed turns.)

Earlier platform, capture and storage decisions: [August/September archive](archive/DECISIONS-2026-08-09.md).

## 2026-10-30 ? Presentation teleprompter and independent assistance lanes

A nonempty job deck enables a manual teleprompter for new meetings, beside the owner's presentation app. Snapshot each deck at meeting creation: editing a job must never rewrite an active or historical presentation. Record navigation against captured audio time, including silence and paused revisits.

Owner ruling: answers remain whole-job/whole-deck and survive navigation. Only the Next point coach is slide-scoped and cancellable on a move. Give coaching a separate stable system context without the full deck to prevent cached later-slide leakage. Its evidence is confirmed-user speech from this visit, bounded to whole lines; incomplete evidence cannot prove omission. Scripts are prepared wording, never evidence of delivery.

Reject presentation merges until multi-deck remapping exists. Manual navigation never controls external slides; speech-driven advancement and external-app reconciliation are deferred.

## 2026-10-30 — Live meeting controls and immutable answer grounding

Use versioned meeting decks and explicit Apply so corrections can follow a live presentation without altering the job default or rewriting historical titles. Meeting text lives in the variable user prompt, preserving the stable job cache; deck edits replace only the independently cached deck block. Capture both job prompt variants at meeting start so adding/clearing slides does not reread edited job data.

More detail replays the source's immutable job/deck prompt, original request window and completed answer. The original answer is fallible context, not evidence. Store rendered grounding once per deck/prompt combination, accepting modest duplication with structured slides to make replay deterministic. Keep manual variants on the requested lane and existing answer purpose rather than rebuilding lane/purpose semantics.

Passive overlay reveal uses showInactive. Only explicit Ask activation takes focus, clears ghost mode and delivers a pending composer intent after renderer readiness. Escape blurs the overlay; restoring a particular external application is not promised.

The per-meeting Answer every question switch is initialized from a new setting, default OFF. When enabled, classifier verdicts addressed to another participant may produce reference answers for the owner. This supports group presentations where useful questions are directed to somebody else. It changes only addressee admission: prefilter, classifier, freshness, cooldown and spacing remain intact. Turning it off restores existing behavior and suppresses queued other-addressee generation. A meeting override does not change the saved default.

Contextual merges are deferred: silently dropping or combining incompatible revisions is worse than refusing the merge. Post-meeting follow-up generation and revision browsing remain phase 2.

## 2026-10-31 ? Manual unsigned releases and explicit update installation

A manual main-only workflow allocates the next numeric version from all published canonical
release tags (including releases marked prerelease), starting at 0.1.1. Only the disposable build
checkout is stamped; the tag targets the tested source commit. Verification and Windows packaging
precede a draft, three asset uploads, and stable publication. Failed uploads clean up only this
attempt?s still-unpublished draft; failed cleanup leaves it for owner inspection. Published versions are never reused; failed unpublished allocations may be.
Remote byte readback and ambiguous-publish reconciliation are deliberately out of scope: inspect
GitHub before retrying an uncertain publish response, and remove only an unpublished failed draft.

Use electron-updater with the public dirtyredz/Sanas GitHub provider, without client credentials.
Packaged launches and six-hour checks download stable updates automatically. Ordinary quit never
installs; Restart to update is the sole install action, synchronously checking a downloaded update,
no live/paused meeting, and zero aggregate background meeting writes. Per the owner scope cut,
there is no lifecycle queue guard or admission latch: a queued start or new background operation
can race the deferred restart. This is a conscious limitation, not atomic shutdown admission.

Releases are unsigned; SmartScreen warnings are expected. Hash verification detects altered bytes
but does not establish Authenticode publisher identity. Signature checking is explicitly disabled
in builder configuration; generated updater metadata omits publisherName. Future signing must happen before final blockmap/metadata
generation and validation; secrets do not belong in ordinary CI or the renderer.

Existing data stays in APPDATA/sanas. Before an existing older schema is upgraded, SQLite creates
a consistent unique backup; failure aborts startup. Future schemas are rejected. Migrations remain
transactional per version, so earlier completed migrations survive a later failure. Recovery is
manual from the pre-upgrade backup, never an automatic overwrite of owner data.

## 2026-11-02 ? Explicit rehearsal dispatch and main audio ingress

Choose an isolated main-process rehearsal runner behind `--rehearsal`, alongside `--smoke`,
with guarded composition setters for SttProvider, AssistantProvider and DesktopDeps. Normal
launch never imports scripted providers. Use the real orchestrator and repository APIs;
do not reproduce assistance policy or introduce rehearsal SQL.

Replay 16 kHz linear16 WAV through `sendAudioChunk`, the same ingress used by audio IPC.
This exercises accepted-audio timing, channel identity, health, recording and both Deepgram
passes without unreliable fake getUserMedia devices. It intentionally does not test microphone
drivers, browser permissions, echo cancellation or the AudioWorklet resampler. Offline Windows
speech builds stereo fixtures; clips that overrun their timing fail rather than truncate.

Scripted STT reset/reconnect is deterministic seam simulation. Audio faults close the actual
WebSocket with an abnormal code so production reconnect owns backoff. Real desktop checks
use a fixture window baseline and compare both fixture-content and protected-overlay-region pixels.
Canned image replies establish byte delivery, not vision competence; Claude is owner-selectable.
Profiles/reports remain under the worktree for inspection; provider output is suppressed and
keys are cleared on normal teardown. A hard kill can leave private credentials in that profile.

## 2026-11-03 ? Presentation is a per-meeting opt-in

Owner decision supersedes October 30 automatic activation: Use presentation deck defaults off at every Start, even for a remembered job with slides. Apply can deliberately add slides later. Selected presentation position is relevant only to deck discussion; off-topic coaching declines. Live and paused meetings cannot be filed under another job. Historical filing preserves saved answer grounding. Source-job provenance migration is deferred in dk-b7dedbdd.

## 2026-11-03 - Proportional initial answer depth

Ambient and hotkey initial answers share the screening/experience/rate/availability 15-40-word rule. Code is for requested implementation or essential exact artifacts. This refines the November 2 80-word ceiling; it is not a length target. More detail is unchanged.

## 2026-11-03 ? Immutable per-meeting candidate facts

_Ownership superseded 2026-11-04: the resume is saved on the job and snapshotted at Start;
Unsorted calls get none. The snapshot, privacy, framing and hint rules below still hold._

Resumes belong to individual applications/calls, including Unsorted meetings. Store text and a display name with the meeting, never a binary or source path. Validate a 40,000-character limit in main and reject empty text. Freeze the attachment at creation, with an append-only v9 migration and the existing backup-before-upgrade flow; reject merges containing resumes until a provenance-preserving design exists.

Treat the resume as untrusted candidate data in both prompt variants, escaping delimiter characters and explicitly rejecting embedded instructions. This protects delimiter structure, not a guarantee of LLM injection resistance. Persist rendered grounding so More detail uses the same facts.

Privacy: resume text stays local in SQLite and leaves only through existing assistant prompts and derived STT hints to the configured providers. Summary generation can use it as background; resulting summaries follow existing user-configured summary/email behavior. No resume uploads, OCR service or new outbound endpoint is introduced.

Use deterministic name/technology heuristics, not an LLM extraction call. [Deepgram's keyterm documentation](https://developers.deepgram.com/docs/keyterm) specifies a 500-token budget and up to 100 terms. Alternate resume/glossary terms with case-insensitive deduplication; cap at 100 terms, 100 characters each, and 500 UTF-8 bytes including separators as a deliberately conservative tokenizer-independent budget.

With owner download approval on November 3, pin `unpdf` 2.1.0 and `mammoth` 1.13.0 (latest stable at installation). The selected parsers are [unpdf](https://github.com/unjs/unpdf) (bundled serverless PDF.js, no native canvas needed for text) and [Mammoth](https://github.com/mwilliamson/mammoth.js) (raw DOCX text rather than HTML). Avoid custom PDF/ZIP/XML parsing and renderer-side document processing.

The native picker returns only validated text/name over typed IPC. Both runtime dependencies remain externalized by electron-vite; unpdf loads through native dynamic import to preserve its ESM package and bundled PDF.js assets. Release documents via `loadingTask.destroy()`. No OCR, HTML conversion, remote CMaps or native canvas is needed. unpdf declares Node >=24; synthetic extraction passes on this checkout's Node 22.20.0, but packaged Electron compatibility remains an async-pipeline acceptance check.

## 2026-11-09 ? Reviewed replacement memory and bounded history

Implement the October 29 memory + search decision with a 3,000-character approved-memory
limit. Separate source proposals prevent one unreviewed meeting from replacing another.
Approval is a complete replacement, optionally owner-edited; stale bases require regeneration.
Approved memory activates at the next Start and survives later source deletion. It is
historical job context, not automatically candidate biography or current-meeting evidence.

Keep local history SQL off the main event loop. Automatic evidence gets 10 ms, Answer now
25 ms; missing, overloaded or cold retrieval proceeds without evidence. Never weaken
speculative equality to accommodate late hits. The context meter warns above 12,000 characters
for Notes + approved memory + rendered glossary, with approximate tokens at four characters each.

## 2026-11-09 - Occurrence-scoped answers and quoted coaching evidence

Use exact normalized finalized evidence within a stable assembler occurrence for cross-lane
answer ownership. Prefer reuse of published answers; Answer now supersedes only matching
unpublished automatic work and keeps Full. This avoids guessing semantic equivalence and
lets expanded questions and explicit retries recover. Lifecycle authority stays in the runner;
request equality and answer prompts are unchanged. Context Apply does not regenerate an
already answered question; More detail and typed requests remain explicit independent actions.

For meeting-wide Next point memory, retain bounded quotes associated locally with frozen job
points. No additional inference calls and no asserted semantic completion. Preserve historical
confirmed speech across reconnect/reconfirmation; retract actual corrections. Existing coach
calls interpret negation/conflicts and remain constrained to the current topic. No DB migration.

## 2026-11-09 — Bound capture timing with main-clock probe intervals

Main brackets AudioWorklet frontier observations with send/receipt timestamps; interpolation
and assumed symmetric IPC delays are rejected. Use enclosing anchors only, widen for quantum
and sample uncertainty, expire metadata after 30 s, and reject intervals over 1 s. Pause,
capture loss, reconnect and identity changes invalidate pending evidence. The reference is
the capture graph, not physical sound; no product latency promise or database migration.

## 2026-11-30 — Job reference doc: local-file import only, no network, never automatic

A job can carry one reference document, a local .txt/.md the owner picks with a button
(native picker in main; UTF-8, BOM stripped, rejected over 60,000 characters, never truncated).
It is stored in SQLite (`job_reference_docs`, v16) and read once at Start into the frozen system
prompt as an escaped, untrusted `<job_reference>` block ahead of the job notes, so a re-import
affects the next meeting only. The owner's rule: refresh happens from a click, never on a timer,
watcher, startup or meeting start. Supersedes the M365/OneDrive pull in
docs/plans/m365-context-refresh.md (not built). Folder import, PDF/DOCX and meter changes are out.

## 2026-12-01 — Reference doc and past meetings are gated background, not the system prompt (A2)

Owner: the reference doc gives context on the side of the work "plus the context from previous
meeting. its not meant to drive the conversaton to one area. if that area is mentioned the agent
has the knowledge it needs". So the doc left the system prompt: it is split into sections at
Start and each request attaches only the sections its own exchange (question/anchor plus the last
3 finals) passes a deterministic lexical gate for; past-meeting hits pass the same gate. Every
request records what it included (`sourcePull`) so validation reads inclusion, not wording. No
owner toggle; the per-meeting switch stays a deferred escape hatch. Known gap at threshold 5:
meeting 72 pulls nothing, but 5 of 11 doc-area meeting-71 requests also pull nothing (see plan).

## 2026-12-01 — A2 gate (c): the reference doc opens on its own identifiers, then ranks by BM25

The threshold-5 term gate missed half the doc-area requests, and any looser term gate opened on
the platform words every meeting says. Gate (c) splits the question in two. WHETHER the doc is
attached: only when the exchange names one of the doc's identifiers, derived at Start
(code-shaped tokens, proper nouns the doc never writes in lowercase, 4+ digit non-year numbers)
and curated by committed stoplists (generic tech words; the job's platform: ATLAS, WPC, Work
Package Creator, work standards; the job's name and company) plus curated subject terms with
their spoken forms ("AS nine", "write back", "emergant"). WHICH sections: BM25 over the named
identifiers (weight 2) and the other exchange terms, only sections holding a named identifier,
capped at 20k characters (about 5k tokens) with no section-count cap. Why no count cap: on the
AS9 doc sections run from a few hundred to 5k characters; 3 sections covered 7/11 eligible
meeting-71 requests' facts, 6 sections 9/11, 20k characters 10/11 (91%, target 90%), stable for
identifier weights 1 to 3. The one miss (71:853, drift-7200) asks about the writeback_change
table while the fact lives in "Retries"/"Configuration"; accepted. Meeting 72: 0 of 46 exchanges
name an identifier. Past-meeting hits keep the threshold-5 term gate but read the full exchange
(question/anchor plus the last 3 finals); 0 of 411 candidate hits pass it on 71/72, accepted.

## 2026-12-02 — A2: the identifier gate attaches the WHOLE reference doc (ranking dropped)

Supersedes the WHICH-sections half of gate (c). The A1+A2 validator (`.tmp/rv/a1a2-validator.md`)
found ranking lost a mapped fact the ungated prompt carried: 71:853 got 15 sections and none held
drift-7200, so recall fell 3/3 to 0/3. Now the identifier gate alone decides: when the exchange
names a doc identifier the whole document goes into that request's user turn, otherwise none of
it, so a doc-area request sees exactly what the baseline did. Cost: about 57k characters on the
requests that open (none on meeting 72), uncached in the user turn. `sourcePull.reference` lists
the named identifiers. Section splitting, BM25 ranking and the 20k cap are deleted.

## 2026-12-02 — A2: past-meeting evidence gates on shared identifiers, not a lexical score

The threshold-5 term score let platform vocabulary open the gate (meeting 72 pulled evidence on
words every meeting says) while missing real doc-area requests. Past meetings now follow the
reference doc: a request's exchange must name an identifier (the doc's own, plus name-like
glossary terms, plus any code-shaped token or 4+ digit number it says), and a pulled passage must
name one of the identifiers the exchange named. `past-meeting-gate.ts` owns the vocabulary; the
worker is never asked when no identifier is named. Subject words (the doc's and glossary's own
vocabulary) only rank: each is weighed by how often the exchange says it times how rare it is in
the job's past transcripts (`history/live/subject.ts`), so a word the job says in every meeting
carries no weight. Typed requests and Next point wait for the retrieval (25 ms / 10 ms) and
continue without evidence on timeout. Result on the sweep: the five frozen meeting-71 rows hit,
meeting 72 stays at 0 of 47 on both database copies.

Glossary person-name rule: a capitalised single-word glossary term ("Sam", "Boomi") is an
identifier only when the reference doc writes it, or it is shaped (a digit, separator or internal
capital: "AS9", "NxA"); multi-word and shaped terms are unchanged. Without it a speaker's name in
the glossary opened the gate on "Sam, can you share your screen?" (pulling two passages). Accepted
cost: a job with no reference doc loses bare capitalised glossary product names as identifiers.
A cheap exclusion of stored speaker names was not taken (no existing glossary-side path to them).

## 2026-12-02 — A2: an identifier said only in passing does not open past meetings; retrieval cost

Meeting 72 request 878 ("what happens if that mapping becomes difficult?") pulled AS9 history
because a trailing final ended "...that will be written back to AS nine". When a request's own
text names no identifier, an identifier named only in the trailing finals now opens the gate only
when that final says it within 10 words of one of the request's own subject words
(`history/live/policy.ts` `sameSubject`). "Shares a subject word anywhere in the final" was not
enough: 878's own text keeps "attribute" (outside the 3-word negation reach) and the AS-nine final
says "attribute" ~40 words earlier. 855/856 stay open ("authentication ... Apigee's OAuth", 7
words). Requiring the own text to name the identifier was rejected (loses 855/856). Accepted
cost: a bare follow-up ("say more about that") after a line naming AS9 no longer pulls.

Cost inside the 10/25 ms budget: per-request Unicode RegExp compilation was half of it, so
subject words match by tokens (`subject-match.ts`), statements are prepared once per connection,
segment counts are cached per job scope until the eligible history changes (`history-stats.ts`),
and the worker keeps one compiled copy of each identifier pattern. At Start, LiveSession sends a
warm-up (`HistoryWorker.warm`, resent on every worker restart): one search, then the job's
identifiers compiled and every doc word counted two at a time, yielding between steps (all at once
took ~320 ms and tripped the 250 ms stall recycle). A query made while the worker starts waits for
it. The remaining cost of a broad request (853: ~3 ms FTS + bm25 over its 43 matches, ~1.3 ms
summary snippets) has no missing index; on a loaded machine it can still exceed 10 ms.

## 2026-12-02 — A2: past-meeting evidence runs ahead of requests; a live meeting runs above normal priority

Speculative evidence (`history/live/live-evidence.ts`, one `LiveEvidence` per meeting scope): on
each final, the queries the next requests would make (each open turn, the last question, a next
point's text: `LiveAssistance.retrievalTexts`) run in the worker one at a time, behind any real
request, and their replies are kept by query signature (job, meeting, search groups, subject
forms and counts, identifier patterns). A request whose signature is cached freezes that reply
with no round trip; one in flight is joined; any other runs its own query. A reply depends only
on the full query and the job's history, so it never reaches a different query. Bounds: 16
entries (LRU), 30 s age; emptied on a new meeting or a relabel, and when the worker reports a
changed `historyVersion`. It cannot predict a typed request (the user's text is unknown until
sent) or an own text that changes after the last final; those take the miss path.

The miss path was slow for a non-SQL reason: on Valhalla's hybrid CPU (i5-13420H, Balanced
plan) Windows runs a normal-priority thread that wakes after ~50 ms idle on a slow core, so the
same work takes 3-4x as long (a pure compute loop: 9 ms busy, 32 ms after 200 ms idle; 853's
query 2.5 ms to ~10 ms). The worker idles between requests, so every miss paid it. While a
meeting is live (`status === 'live'`) the main process now runs at above-normal priority
(`platform/live-priority.ts`, restored on pause/stop/error), which keeps woken threads on fast
cores. Production worker driver (deadline.db, positives' first query after a warm start): round
trip p95 41.6 ms to 6.7 ms, timeouts at 10 ms 5/5 to 0/5; new queries on a warm worker p95 20.2
to 4.7 ms. Rejected: a keep-warm tick (even a 2 ms tick with 0.3 ms of work left queries 3-4x slow:
it is utilisation, not wake latency, and the no-op round trip was already 0.3-0.5 ms); a
vocabulary id instead of per-request patterns (compiling and cloning cost 0.02 ms); moving SQL
to main; raising deadlines. Accepted cost: the whole main process (not the renderer, GPU or
audio processes) outranks normal-priority apps while listening; it is idle most of the time.

## 2026-12-15 — F1: live speaker naming and a scripted job-7 glossary seed

Owner asked for "the CBC name glossary + speaker naming now" (overlay-answer-speed plan, F1).
Speaker names were only editable on a saved meeting, so naming never reached the live
suggestions they were meant for. The Live page now shows the existing `SpeakerEditor` in
rename-only mode for heard other speakers; it writes the same `speakers` rows, and main's
suggestion snapshot already reads them on every request, so no IPC or prompt change. Merge stays
saved-meeting only (it rewrites segments under the running transcript). Not built: automatic
identification, voice enrolment, carrying names to the next meeting (diarization indices are
per meeting).

The job-7 glossary is seeded by a checked-in owner script (`scripts/owner/seed-job7-glossary.ps1`),
not an inline DB edit: show by default from a copy, `-Apply` refuses while Sanas runs, backs up
first, adds only missing terms (case-insensitive) and reads back; it refuses unless job 7 is named
CBC and never writes the job row. Colleagues and systems only, no plan-member names or PHI. Notes
are set only for unambiguous acronym expansions because glossary notes reach assistant prompts.
Spellings follow the approved list (Leslie, Shubh) although the job's meeting context also writes
"Leslee" and an email cc "Subh"; the owner can correct either in the Job glossary editor.

## 2026-12-10 — Work meetings: Project scope and Glossary become request-admitted background

The retained pm3 evidence (`docs/plans/as9-unprompted.md`) showed the work-mode system prompt
carrying "AS9 writeback + Work Standards integration" and the full technical glossary on every
request, so answers to exchanges that never named AS9 (72:870, 72:902) still imported its
details. In a work meeting the live system prompt now leaves Project scope and Glossary out
(`buildSystemPrompt(..., { omitBackground: true })`); `MeetingPrompts.begin` freezes them as a
gated block (`indexJobBackground`, `assistant/relevance/reference-gate.ts`) and `pullSources`
appends the **whole** block to a request's user turn only when its own text plus the last three
finals names an identifier from the frozen vocabulary: the block's own derived identifiers, its
name-like glossary terms (`termIdentifier`) and the reference document's identifiers (so every
exchange that opens the reference document opens this too). Platform terms, generic words and
negated mentions never open it; no new model call. Whole-block admission favours recall over
finer relevance and moves those tokens out of the cached system prefix for the requests that admit
them. Interview meetings, the closing summary (`closingPrompt()` keeps the complete Start-time
prompt), stored-meeting summaries, rehearsal and evals keep the default prompt; the grounding row
stores the reduced live system. More detail replays its source's saved prompt window, so it
carries exactly the background its source admitted. This is a step toward the ≤5% unprompted-AS9
target, not proof of it: older transcript material (72:874) and earlier generated answers
(72:912) remain paths, and the live validation is held pending an approved cost estimate. No
separate provenance field yet (deferred until the validator needs one); admission is visible in
the prompt window.

## 2026-12-29 — Work meetings: prior supporting lines follow the reference gate

Earlier answers' first supporting lines reintroduced the reference document's subject into later
prompts through the already-suggested list (dk-2b148f01). In a work meeting's automatic and Answer
now requests, while the reference gate is closed, a story's supporting line that names one of the
frozen reference identifiers is left out (`toldFor`, `suggestion-requests.ts`). Headline, order,
the six-entry limit, other lines and the stored ledger are unchanged; an open gate, interview mode
and jobs without a reference keep complete stories. Tradeoff: with only the headline left,
anti-repetition is weaker for those entries (headline-only was not enough on 2026-11-04).
