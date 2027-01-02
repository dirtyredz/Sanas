# Sanas — Structure

_Code-shape map: components, responsibilities, dependencies, structural debt._
_System design lives in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)._

Current rulings live in `docs/DECISIONS.md`; its August/September history is preserved
in `docs/archive/DECISIONS-2026-08-09.md` to keep the current decision map below 800 lines. November speculation rationale lives in
`docs/archive/DECISIONS-2026-11-latency.md`.

Last full review: 2026-08-27

## Status

Phases 0–3 built + most of Phase 4 (summaries, recording, reconnect, packaging).
Layout below reflects what exists.

## Layout

Capture calibration: `shared/meeting/audio-capture.ts` owns the typed envelopes and bounds.
`ipc/audio/` owns validated PCM/probe ingress (moved from `ipc/platform/audio-chunk`).
`meetings/capture/timing/` owns ordered main-clock brackets and accepted-sample rebasing.
`renderer/src/audio/capture-clock.ts` bridges generation-bound worklet messages; the static
worklet stamps sample positions and answers probes only during a processing quantum.
`diagnostics/rehearsal/audio/synthetic-capture.ts` supplies explicit synthetic graph evidence.

Assistance memory: `meetings/assist/suggestion/answers/` owns occurrence/revision reservations
and runner lifecycle coverage; `LiveSession` owns its meeting lifetime and main-originated
answer reselection. `assistant/coach/coverage/` owns the frozen job-point catalog and bounded
quoted user-speech ledger. `MeetingPrompts` builds the catalog at Start; `LiveSession` retains
evidence and retracts speaker corrections. Only coach requests render this evidence.

Reconnect continuity: `stt/deepgram/recovery/` owns the bounded PCM FIFO and fake-socket
recovery tests. `meetings/capture/speaker-session.ts` owns mono connection mapping and
historical pins; `shared/meeting/speaker-identity.ts` carries main-owned confirmation/current/
selected IDs. `app/meeting/speakers/LiveSpeakerControls.tsx` owns the live voice picker and
awaited pin feedback; the page and overlay consume authoritative state.
`lib/meeting/useTranscript.ts` applies confirmed selections (its sole consumer is the main Live page);
its identity regression test sits beside it.

Resumes are owned by the job: `db/repos/job/` (`job-resume.ts` + v11 schema), `ipc/jobs/resume/` (get/set + the main-owned PDF/DOCX import picker) and the
job page's Resume tab (`app/jobs/resume/`: `JobResume.tsx`, `ResumeDraftEditor.tsx`, `resume-draft.ts`).
Start resolves the snapshot in `services/meetings/context/grounding/start-grounding.ts` for both Live
and Mock; `lib/meeting/useJobHasResume.ts` gives Live its Interview default. The
importer/validator now live in `services/jobs/resume/`; the type stays in
`shared/meeting/meeting-resume.ts` (it is also the meeting snapshot contract; renaming it is deferred).

Rehearsal homes: `src/main/diagnostics/rehearsal/` owns explicit isolated rehearsal dispatch, scenario
validation/assertions (`scenario/`) and scripted providers/correlation (`outcomes/`).
`runner/comparison.ts` reuses the request builder, runner and rehearsal assistant for matched
Full/Smart trials. `scripts/rehearsal/trials/compare.ps1` and `summarize.ps1` wrap local Node tools
for those trials and copied-log stage percentiles; both log under `.tmp/owner-runs/`.
Its `runner/` owns flags, evidence, steps, clock/audio pumping and final checks/report;
`audio/` owns WAV replay/socket faults,
and `screens/` owns fixture acquisition and real display verification;
The former live engine now lives in `src/main/services/mock-interview/`; the live CLI tier is
retired. The product service owns plans/fixtures, serialized turn-taking, window/TTS lifecycle
and practice result collection. `meetings/observation/` is the one home for main-only, best-effort observers (meeting stream, run events,
assistance decisions; each a thin typed stream on `observer-bus.ts`); `mock-interview/turns/request-outcome.ts` owns the
request-outcome shapes the mock-interview report builds on and the rehearsal imports (production assist code carries none).
`outcomes/outcomes.ts` owns request correlation/redacted outcome records, `scenario/semantics.ts` bounded content
rubrics, and `screens/geometry.ts` DIP-to-thumbnail mapping. Rehearsal evidence subscribes to assistance
decisions through `subscribeAssistance` like any other observer, without changing assistance policy.
`scripts/rehearsal/credentials.ps1` owns selective 1Password reads and environment cleanup;
`scripts/rehearsal/` owns owner entry points and the verbatim owner-run 1.0.0 template
from `~/.claude/templates/scripts/`; its `scenarios/` holds JSON and `fixtures/` only the standup PNG.
Shared interview screens live in `services/mock-interview/fixtures/`.

```
sanas/
├── src/                                    # (container; no files of its own)
│   ├── main/                               # Electron main process; index.ts = mode dispatch (normal / --smoke / --rehearsal), services/platform/system-audio.ts = loopback handler
│   │   ├── lifecycle/                      # userData identity, capped main log, normal startup
│   │   ├── diagnostics/                    # packaged smoke diagnostics + rehearsal
│   │   │   └── rehearsal/                  # isolated scripted/audio composition
│   │   │       ├── scenario/               # validation, assertions, semantic rubrics
│   │   │       ├── outcomes/               # providers and request correlation
│   │   │       ├── runner/                 # options, observers, steps, clock and reports
│   │   │       ├── audio/                  # WAV replay and socket faults
│   │   │       └── screens/                # fixture display and verification
│   │   ├── paths/                          # packaged output locations (out/ resolved from app.getAppPath())
│   │   ├── windows/                        # BrowserWindow builders and main → all-windows broadcast
│   │   ├── ipc/                            # validated typed IPC handlers (delegate only); index.ts + validate.ts at the root
│   │   │   ├── jobs/                       # jobs, glossary, deletion, application and memory IPC
│   │   │   │   ├── reference-doc/          # job reference doc get/remove + native .txt/.md picker
│   │   │   │   └── resume/                 # job resume get/set + native resume picker
│   │   │   ├── history/                    # read-only historical slide markers
│   │   │   ├── audio/                      # generation-bound capture ingress: PCM validation and probes
│   │   │   ├── live-controls/              # context, admission, capture, visibility-ack and overlay-only Agent Chat IPC
│   │   │   ├── mock-interview/             # mock commands + validation
│   │   │   ├── platform/                   # global-hotkey status
│   │   │   ├── screen-capture/             # screen, window, file and clipboard capture IPC + validation
│   │   │   └── shell/                      # overlay/main windows (toggle, resize, ghost, compose handshake) and updater IPC
│   │   ├── services/
│   │   │   ├── stt/                        # SttProvider seam, endpointing and keyterm budget
│   │   │   │   └── deepgram/               # Deepgram provider, session, event normalization, watchdog, stream URL
│   │   │   │       └── recovery/               # bounded PCM backlog and fake-socket test support
│   │   │   ├── turns/                      # pure completed-turn assembly, transcript formatting/windowing
│   │   │   ├── assistant/                  # the assistant seam: shared types (`types.ts`, the neutral vocabulary) and answer logic
│   │   │   │   ├── prompts/                # system/answer prompt builders (`prompts.ts`) and `boundedExcerpt`
│   │   │   │   ├── contracts/              # output contracts: compact overlay contract, completion result, grounding-contract test
│   │   │   │   ├── answer-context/         # answer prompt context and the per-meeting shown memories: window split, anchor text, told stories, ShownLedger
│   │   │   │   ├── classifier/             # turn classifier, local trigger prefilter, verdict parsing, failure diagnostics
│   │   │   │   ├── provider/               # AssistantProvider seam, Claude implementation (the only Anthropic SDK importer)
│   │   │   │   ├── coach/                  # next-point policy and prompts
│   │   │   │   │   └── coverage/           # frozen job-point catalog and quoted-speech ledger
│   │   │   │   └── live-controls/          # typed/detail/audience/capture/chat prompt instructions, steering block
│   │   │   ├── mock-interview/             # product plans/fixtures, interviewer, turn engine, session/results
│   │   │   │   ├── turns/                  # engine, interviewer and session lifecycle
│   │   │   │   ├── plans/                  # validated JSON plans with fixture IDs
│   │   │   │   └── fixtures/               # canonical interview/dashboard PNGs
│   │   │   ├── meetings/                   # live lifecycle/STT/audio orchestrator; index.ts + live-controls.ts facades
│   │   │   │   ├── assist/                 # assembly (live-session.ts), prompt state (meeting-prompts.ts)
│   │   │   │   │   ├── automatic/          # automatic candidate lifecycle, question ledger, speculative answer
│   │   │   │   │   │   └── breaker/        # classifier consecutive-failure circuit breaker
│   │   │   │   │   ├── manual/             # Answer now, manual and screen-capture admission, composer image drafts
│   │   │   │   │   ├── chat/               # Agent Chat: steering, meeting thread + events, one Send; thread memory only, messages stored via chat-store.ts
│   │   │   │   │   ├── coach/              # next-point coaching coordinator
│   │   │   │   │   ├── suggestion/         # request building, in-flight policy, runner, run publication
│   │   │   │   │   │   └── answers/        # answer occurrence reservations and run lifecycle coverage
│   │   │   │   │   └── latency/            # stage-timing correlation and summary
│   │   │   │   ├── observation/            # best-effort observers: meeting stream, run events, assistance decisions
│   │   │   │   ├── capture/                # channel identity and capture health
│   │   │   │   │   └── timing/             # ordered main-clock brackets and accepted-sample rebasing
│   │   │   │   ├── context/                # prepare/commit/publish live meeting-context changes (session.ts)
│   │   │   │   │   └── grounding/          # Start-time candidate grounding: request, profile, resume/profile facts, STT key terms
│   │   │   │   ├── status/                 # live meeting and post-processing guards, historical job filing
│   │   │   │   ├── summary/                # summary generation, output parsing, email, historical slide markers
│   │   │   │   ├── records/                # saved-meeting export and removal
│   │   │   │   └── postprocess/            # work on a finished meeting
│   │   │   │       ├── rediarize/          # batch pass and speaker carry-over
│   │   │   │       ├── merge/              # pure merge planning and DB apply
│   │   │   │       └── recovery/           # close rows stranded by an earlier process
│   │   │   ├── platform/                   # OS/app integrations (grouping parent)
│   │   │   │   ├── hotkeys/                # registration/status, repeat suppression, callback errors
│   │   │   │   ├── updates/                # updater service and meeting-aware restart checks
│   │   │   │   ├── email/                  # EmailProvider seam and SMTP transport
│   │   │   │   └── retention/              # scheduled/on-demand recording and meeting cleanup
│   │   │   ├── jobs/                       # counted job deletion and single-use preview tokens
│   │   │   │   ├── applications/           # resumes-pack import: map, merge, draft; application-import.ts is the facade
│   │   │   │   │   ├── import/             # list, preview (+ typed fields/session) and apply (+ values)
│   │   │   │   │   └── source/             # read-only edge to the resumes project: refresh, files, validation, config
│   │   │   │   ├── reference-doc/          # job reference doc: bounded .txt/.md import
│   │   │   │   ├── resume/                 # job resume validation, bounded PDF/DOCX import
│   │   │   │   │   └── fixtures/           # synthetic DOCX for import tests
│   │   │   │   └── memory/                 # memory rewrites (generate), review workflow (review), prompts
│   │   │   ├── history/                    # grounded ask-your-history retrieval and answers
│   │   │   │   └── live/                   # live same-job evidence: hits, excerpts, deadline session, read-only worker
│   │   │   ├── audio-store/                # WAV recording of accepted capture audio
│   │   │   └── screen-capture/             # display and window capture, image file and clipboard intake, encoding
│   │   ├── db/                             # async open/backup/migrations and SQLite helpers
│   │   │   ├── migrations/                 # runner + versioned DDL (schema only, no queries)
│   │   │   ├── repos/                      # entity repositories and all SQL strings
│   │   │   │   ├── job/                    # job-owned content: saved resume, glossary, application links, deletion
│   │   │   │   │   └── memory/             # approved memory and per-meeting proposals
│   │   │   │   ├── meeting/                # meeting row, creation, grounding, context, historical slide readers
│   │   │   │   ├── history/                # transcript search and bounded live-evidence reads (FTS)
│   │   │   │   ├── suggestion/             # suggestions, detail grounding, screen-answer storage codec
│   │   │   │   └── transcript/             # segments and speaker names
│   │   │   └── testing/                    # test-only SQLite adapter and rehearsal latency fixture
│   │   └── config/                         # settings, secrets and exhaustive settings schema
│   ├── preload/                            # typed contextBridge API
│   ├── renderer/                           # (container; the HTML entry pages)
│   │   ├── public/                         # unbundled AudioWorklet and static assets
│   │   └── src/                            # (container; env.d.ts only)
│   │       ├── app/                        # library React application
│   │       │   ├── shell/                  # app header (identity, page tabs, meeting status, overlay toggle)
│   │       │   ├── controls/               # Switch, FieldRow, Badge, KeyBadge
│   │       │   ├── pages/                  # route/page components
│   │       │   ├── meeting/                # saved-meeting record pieces
│   │       │   │   └── speakers/           # live voice picker and pin feedback
│   │       │   ├── mock-interview/         # practice results table and mock-interview hook
│   │       │   ├── jobs/                   # job detail tabs
│   │       │   │   ├── applications/       # New job from / refresh from application
│   │       │   │   ├── deletion/           # counted job-delete dialog and its wording
│   │       │   │   ├── memory/             # approved-memory editor, proposal review, context-size meter
│   │       │   │   ├── reference-doc/      # job reference doc tab: import, replace, remove
│   │       │   │   └── resume/             # job resume editor, draft rules, Unsorted placeholder
│   │       │   ├── settings/               # cross-section tests only
│   │       │   │   ├── sections/           # one component per Settings section + section index
│   │       │   │   │   └── status/         # hotkey and update status wording (pure)
│   │       │   │   └── frame/              # section list, index, pane, card, draft state, save bar
│   │       │   │       └── paging/         # pure page order + useSettingsPager
│   │       │   └── styles/                 # layered shared stylesheet
│   │       ├── interviewer-app/            # offline-speech/caption/share/control entry
│   │       ├── overlay-app/                # separate small overlay bundle
│   │       │   ├── shell/                  # session composition, layout, header, status, preferences
│   │       │   │   └── navigation/         # pane focus, popovers, compose handshake
│   │       │   ├── suggestions/            # answer surface, history coordination, manual requests
│   │       │   ├── chat/                   # Agent chat pane and tools
│   │       │   │   ├── context/            # meeting context popover
│   │       │   │   └── composer/           # Ask: draft state, submission, view
│   │       │   ├── controls/               # overlay control wrappers and icons
│   │       │   ├── layout/                 # opacity, divider ratio/drag, resize grips
│   │       │   ├── styles/                 # the overlay's four CSS layers
│   │       │   └── capture/                # capture action, status subscription, composer attachment state
│   │       ├── audio/                      # mic/loopback capture and worklet bridge
│   │       ├── lib/                        # pure shared renderer helpers
│   │       │   ├── meeting/                # meeting state/transcript hooks
│   │       │   │   ├── context/                # meeting-context draft/apply logic shared by Live page and overlay
│   │       │   │   └── start/                  # Start selection rules, job choices, captured-meeting start
│   │       │   ├── format/                 # time, speaker and hotkey label formatters
│   │       │   ├── navigation/             # orientation-aware tab arrow/Home/End rule
│   │       │   └── suggestions/            # safe suggestion rendering and history reducer
│   │       └── dev/                        # typed browser-preview bridge mocks
│   │           └── jobs/                   # job mocks: deletion, application import, memory
│   └── shared/                             # cross-process contracts: per-domain folders + a few root files (ipc.ts, types.ts, settings-limits.ts)
│       ├── meeting/                        # meeting start/context/resume contracts, summary markdown
│       ├── suggestion/                     # ⟨…⟩ filler marker, search markers, suggestion labels
│       ├── jobs/                           # renderer-safe job contracts: applications, import baseline, deletion, limits
│       ├── mock-interview/                 # typed setup/state/result IPC contracts
│       ├── presentation/                   # historical slide and timeline contracts (read-only)
│       ├── live-controls/                  # context, admission, suggestion metadata, capture, visibility ack, Agent Chat
│       ├── hotkeys/                        # global shortcut actions and registration status
│       └── updates/                        # sanitized updater snapshots
├── scripts/                                # repository, release and owner-operation tooling
│   ├── release/                            # release tooling by responsibility
│   │   ├── publish/                        # version, assets, GitHub client, publish, package-check, start.ps1 + tests
│   │   ├── install/                        # owner install, backup retention and download validation
│   │   └── smoke/                          # packaged smoke.ps1
│   ├── ci/                                 # run-store.mjs (ANU per-run file hand-off between jobs) + test
│   ├── git-hooks/                          # prepare-time hook installer + pre-commit.sh
│   ├── validation/                         # owner-run CDP validation drivers (overlay steering probe)
│   ├── eval/                               # paid prompt evals (owner-run .ps1 + vitest-run .eval.ts)
│   ├── rehearsal/                          # runner, credentials and fixture rendering
│   │   ├── scenarios/                      # scripted/audio JSON
│   │   ├── trials/                         # matched-profile compare and copied-log latency summary
│   │   └── fixtures/                       # standup.png only
│   └── owner/                              # redacted owner operation dispatch/logging; seed-job7-glossary owner step
│       └── anu-runner/                     # ANU self-hosted runner installer (setup-runner.ps1 + modules, toolchain.json, hooks/, own owner-run.ps1 copy, README)
├── .github/
│   ├── workflows/                          # CI and manual release workflows
│   └── actions/                            # (container)
│       └── node-setup/                     # shared local action (asserts the runner's pinned Node 22)
├── docs/                                   # living docs and Docket items
├── vite.alias.ts                           # the one @shared alias map for electron-vite, vite and vitest configs (root: bundler configs load it)
├── vite.renderer.config.ts                 # browser-only renderer preview
├── vitest.config.ts                        # test runner; @shared alias via vite.alias.ts
└── STRUCTURE.md
```

Container-only directories (`src/`, `src/renderer/`, `src/renderer/src/`, `.github/`, `.github/actions/`, `scripts/release/`) hold no code of their own and
are deliberately not homes. `src/main/` is a home only for the process entry (`index.ts`); new main-process code belongs in a responsibility folder, not beside it.

**Enforced homes** (one bullet per directory in the tree above, in tree order):

- `src/main/` — process entry only (`index.ts`, normal vs `--smoke` vs `--rehearsal` dispatch) plus the ambient `assets.d.ts` module declarations.
- `src/main/lifecycle/` — userData identity, capped/redacted main logging and normal startup wiring (`window-policy.ts`: quit when the main window closes, hide the overlay when a meeting goes idle); normal startup is not loaded by smoke.
- `src/main/diagnostics/` — isolated, headless packaged diagnostics: the `--smoke` checks and the `rehearsal/` harness below. It depends on product code (e.g. the request-outcome shapes in `services/mock-interview/turns/`), never the reverse.
- `src/main/diagnostics/rehearsal/` — isolated dispatch/composition; no ordinary startup policy.
- `src/main/diagnostics/rehearsal/scenario/` — scenario validation, assertions and bounded content rubrics.
- `src/main/diagnostics/rehearsal/outcomes/` — scripted providers and request/span correlation.
- `src/main/diagnostics/rehearsal/runner/` — options, observer evidence, step execution, clock/audio pump and final checks/report; `comparison.ts` is the matched Full/Smart trial driver (production request builder + runner + `RehearsalAssistant`), launched only by `scripts/rehearsal/trials/compare.*`.
- `src/main/diagnostics/rehearsal/audio/` — PCM replay and socket fault injection.
- `src/main/diagnostics/rehearsal/screens/` — fixture display, capture verification and coordinate geometry.
- `src/main/paths/` — where the built `out/` tree lives at run time: `appAssetPath`/`assetPath` give the app root's `assets/` the same way. `build-output.ts` (pure `buildOutputPath(root, ...segments)`) and `out-path.ts` (`outPath(...)` rooted at `app.getAppPath()`). Main code is split into `out/main/chunks/`, so never build sibling-output paths from `__dirname`.
- `src/main/windows/` — BrowserWindow builders and the main → all-windows broadcast (`app-window.ts`: `createAppWindow`/`loadAppPage`, the only definition for app-page windows — their webPreferences and dev-URL vs file loading (rehearsal fixture display excepted); `interviewer-window.ts`: the separate mock output window, which restricts broadcasts to mock state; `overlay-bounds.ts`: pure on-screen fitting of saved overlay bounds; `main-window.ts`: create or reveal — restore/show/focus, never reload, reports close through `onMainWindowClosed`; `overlay-window.ts`: show/hide/toggle; `window-chrome.ts`: the hidden title bar + caption-button colours mirrored from tokens.css).
- `src/main/ipc/` — typed IPC handlers; validate ingress and delegate, with no business logic. `index.ts` registers them; `validate.ts` is the shared validator (it also owns `requireMeetingStart`, the Start options check). Handlers are grouped by feature below.
- `src/main/ipc/jobs/` — jobs, glossary, deletion and application IPC (`jobs.ts`, `deletion.ts`, `applications.ts`, `memory.ts`, `validate.ts`, and `resume/` for the job resume); the privileged channels answer only the library window (`requireLibrarySender`).
- `src/main/ipc/jobs/resume/` — `jobs.getResume`/`setResume` (validated by `validateResume`) and `resume-import.ts`, the native PDF/DOCX picker returning an unsaved draft; the renderer never supplies a filesystem path.
- `src/main/ipc/jobs/reference-doc/` — `reference-doc.ts`: get/remove and the native .txt/.md picker + import (library sender only); the one caller of `services/jobs/reference-doc/import-file.ts`, guarded by its structural test.
- `src/main/ipc/history/` — `presentation-history.ts`: read-only historical slide markers.
- `src/main/ipc/audio/` — generation-bound capture ownership, PCM validation and probe replies.
- `src/main/ipc/live-controls/` — context, admission, capture and visibility-ack IPC (`live-controls.ts` + `-validation`), and Agent Chat (`chat.ts` + `chat-validation.ts`): get/send/clear steering/pin add/remove answer the overlay window alone (`isOverlaySender`), and chat events go to the overlay alone (`sendToOverlay`, both in `windows/overlay-window.ts`).
- `src/main/ipc/mock-interview/` — validated mock commands (`mock-interview.ts` + `-validation`); speech ACKs require the output sender.
- `src/main/ipc/platform/` — `hotkeys.ts`: global-shortcut status IPC.
- `src/main/ipc/screen-capture/` — screen-capture and composer-attachment IPC (`screen-capture.ts` + `-validation`: display id, window and draft tokens); attachment channels go through `ipc/overlay-only.ts`.
- `src/main/ipc/shell/` — window and app-shell IPC: `windows.ts` (overlay toggle/resize/ghost, compose handshake and the parameterless Open Sanas) and `updates.ts` (typed updater snapshots and get/check/restart).
- `src/main/services/` — main-process services and provider seams.
- `src/main/services/stt/` — the swappable STT seam (`index.ts`, `types.ts`); `keyterm-budget.ts` holds Deepgram's keyterm limits so callers pass an ordered list and never a vendor budget; `endpointing.ts` the shared endpointing silence the scripted STT mirrors.
- `src/main/services/stt/deepgram/` — the Deepgram implementation behind the seam: provider and batch (`deepgram.ts`), socket lifecycle and PCM-anchored clock (`deepgram-session.ts`, `DeepgramSession`), stall watchdog (`deepgram-watchdog.ts`), stream URL (`deepgram-stream-url.ts`) and message normalization (`deepgram-events.ts`); only `stt/index.ts` (and the rehearsal runner's dynamic import) reach it.
- `src/main/services/stt/deepgram/recovery/` — reconnect continuity: the bounded PCM FIFO (`pcm-backlog.ts`) and the fake socket recovery tests use.
- `src/main/services/turns/` — pure turn assembly and identity-role types; no I/O or timers; `latest-question.ts` picks the question Answer now answers; `transcript-format.ts` is the canonical main-side transcript labels/windowing.
- `src/main/services/assistant/` — the swappable assistant seam and shared answer/classification logic. `types.ts` (`AssistantProvider`, `AssistRequest`, usage/timing types) stays at this root as the neutral vocabulary every sub-home imports.
- `src/main/services/assistant/prompts/` — `prompts.ts` (system prompt, answer profiles, `buildUserContent`, history and stored-meeting summary prompts) `excerpt.ts` (`boundedExcerpt`, keeps a long text's opening and ending) `meeting-role.ts` (the work/interview role text, job-background rule, work answer asks and no-biography note, chosen by `AssistanceMode`; `prompts.ts` assembles around it) and `candidate-data.ts` (neutral escaping and delimited framing of resume (`candidateFacts`) and Interview profile (`interviewProfileFacts`) as candidate data; `meetings/context/grounding/meeting-facts.ts` is the lookup). Request-specific instruction text lives in `live-controls/` and `coach/`.
- `src/main/services/assistant/contracts/` — what an answer must look like and how a result is judged: `compact-contract.ts` (the overlay contract, no-op prefix test, recent-headline memory), `completion-result.ts` (stop-reason handling, `TokenBudgetError`) and `grounding-contract.test.ts` (cross-prompt grounding wording).
- `src/main/services/assistant/answer-context/` — `automatic-turn.ts` owns the neutral automatic focus block and `TriggeringTurn`; answer prompt context and the per-meeting memories of what was already shown (so it also feeds the coach's recent headlines): current-exchange/background window split, anchor text (`anchor.ts`: `CURRENT_QUESTION_RULE`, `ANCHOR_REMINDER`, `LatestQuestion`), told stories, `ShownLedger` (`shown-ledger.ts`: the one place a shown suggestion is routed into the recent/told/coach memories, used by `LiveSession` and the eval), and `topic-switch-fixture.ts` (invented data + window builder; scoring lives in `scripts/eval/carried-terms.ts`).
- `src/main/services/assistant/classifier/` — the turn classifier (`classifier.ts`), pure tolerant-but-conservative verdict parsing (`classifier-verdict.ts`: canonical `formatVerdict`, `isAcceptedVerdict` and the one `CLASSIFIER_FAILURE_REASONS` list and content-free malformed shapes) `triggers.ts` (the deliberately loose local prefilter that decides whether a finished turn is worth a classifier call, plus the answer-cooldown decision) and `failure-diagnostics.ts` (allowlists provider failure metadata for classifier diagnostics: category incl. `connection`, error class `errorName`, status, request ID, model, elapsed; the assistance coordinator owns the suspension timer and publishes availability through MeetingState).
- `src/main/services/assistant/provider/` — the `AssistantProvider` seam (`provider.ts`), the Claude implementation (`claude.ts`), `claude-usage.ts` (extracts Anthropic usage into `ProviderUsage`; missing = unknown), provider-neutral `provider-evidence.ts` (`reportUsage`/`reportTiming`) and `provider-error.ts` (the neutral failure category a provider tags on its transport errors; failure-diagnostics reads it, never vendor class names), `user-error-message.ts` (the fixed text the overlay shows for a failed answer); the only home that imports `@anthropic-ai/sdk`.
- `src/main/services/assistant/coach/` — next-point eligibility policy and coach prompt construction.
- `src/main/services/assistant/coach/coverage/` — the frozen job-point catalog (`catalog.ts`) and the bounded quoted user-speech ledger (`ledger.ts`) behind coach evidence.
- `src/main/services/assistant/live-controls/` — typed, detail, audience and screen-capture request instructions; `chat-prompts.ts` (the replayable chat instruction, the private message tail with recent exchanges, the two-part output contract) and `steering-prompts.ts` (the private `<owner-steering>` block). `contracts/chat-response.ts` splits the one chat completion into suggestion and reply at the separator, streaming-safe.
- `src/main/services/mock-interview/` — one product engine, plan validation, interviewer seam consumer, session lifecycle, bundled JSON plans/PNG fixtures and shared live-turn result correlation; `shortcuts.ts` is the mock-only shortcut registration/release.
- `src/main/services/mock-interview/turns/` — interviewer consumer, serialized engine, `answer-wait.ts` (candidate-answer silence/idle-prompt clock), session lifecycle, and the result evidence/report builders (`evidence.ts`, `report.ts`). `request-outcome.ts` holds `RequestOutcome`/`RequestTiming`, `publicOutcome` and `proseWords`: the request shapes the report builds on, also imported by the diagnostics rehearsal; production assist code does not carry them. Rule: nothing in `turns/` imports the parent.
- `src/main/services/mock-interview/plans/` — bundled JSON validated by pure validatePlan in the production catalog.
- `src/main/services/mock-interview/fixtures/` — canonical screen PNGs shared by product and rehearsal scenarios.
- `src/main/services/meetings/` — meeting lifecycle/STT/audio orchestration plus meeting-level facades: `index.ts` (lifecycle, STT wiring, audio ingest and final persistence; capture-binding lifecycle lives in `capture/timing/capture-binding.ts`; its tests stay on the mocked `SttProvider` seam, Deepgram replay is tested in `stt/deepgram/recovery/`) and `live-controls.ts` (context/manual/answer-mode control facade).
- `src/main/services/meetings/assist/` (root: `live-session.ts` assembly, `meeting-prompts.ts`: the live system prompt (work mode: without Project scope/Glossary, gated per request in `suggestion/source-pull.ts`) and the complete Start-time prompt kept for `closingPrompt()`; code lives in the homes below) — per-meeting prompt/grounding state wired to the provider, DB and windows.
- `src/main/services/meetings/assist/automatic/` — the automatic candidate lifecycle (`live-assistance.ts`: turn assembly → prefilter → classifier → freshness/cooldown → runner, timers and invalidation), `question-ledger.ts` (carries uncovered stacked questions into one suggestion) and `speculative-answer.ts` (the one unpublished answer started alongside the classifier and its promote/discard rule); `live-assistance.ts` is also the assist-wide coordinator: it composes `manual/` AnswerNow and `coach/` CoachCoordinator; `live-assistance-harness.ts` is the test-only fake-clock harness shared by the live-assistance suites. `LiveAssistance` consumes same-job evidence through the `EvidenceHandle` type defined in `suggestion/suggestion-requests.ts`.
- `src/main/services/meetings/assist/automatic/breaker/` — `classifier-breaker.ts`: the consecutive-failure circuit breaker (count, suspend, recover, throttled failure log) the coordinator asks about the turn classifier (distinct from `services/assistant/classifier/`, the classifier itself).
- `src/main/services/meetings/assist/manual/` — Answer now (`answer-now.ts`: the hotkey answer and its evidence retrieval), manual and screen-capture admission (`manual-requests.ts`, `capture-requests.ts` coordinates admission only, `capture-status.ts` is its status broadcaster (latest status + seq); `capture-feature.ts`, `createCaptureFeature`, wires display and window capture, the image picker and clipboard, the draft store and requests so `meetings/index.ts` knows none of them; `capture-ports.ts` is that boundary: `CaptureSessionPort` in, `DraftSends` out (`withDraft` for chat, `sendWithDraft` for a typed question), the only capture types live-controls sees) and `capture-drafts.ts` (in-memory composer image drafts, one per meeting).
- `src/main/services/meetings/assist/chat/` — Agent Chat (thread and steering are memory only; messages are also stored as text): `chat-store.ts` (`ChatStore`, `createDbChatStore`: best-effort writes to `meeting_chat_messages`), `steering.ts` (the active instruction with its 120 s expiry, pinned notes, the never-resetting revision), `meeting-chat.ts` (the bounded thread, steering and the ordered `ChatEvent` stream for the live meeting) and `chat-requests.ts` (one Send: propose, admit on the requested lane, split the one stream into card and reply, settle the turn).
- `src/main/services/meetings/assist/coach/` — `coach-coordinator.ts`: next-point coaching while the user talks (feeds the coach policy, owns its timer and buffered run; yields to every answer).
- `src/main/services/meetings/assist/suggestion/` — `suggestion-requests.ts` (request building, including `AssistSnapshot.steering` applied to answers and next points but not More detail; in a work meeting, `toldFor` drops identifier-naming supporting lines from prior stories while the reference gate is closed; `promptMismatchCategories` decides when two requests are the same prompt, comparing every field except an explicit short list; `EvidenceHandle`), `suggestion-in-flight.ts`, `source-pull.ts` (the gated reference doc and past-meeting evidence a request attaches, and its `sourcePull` record), `suggestion-runner.ts` (lanes, deadline and persistence; an optional `split` shows and stores only the suggestion part of a dual-output stream), `run-input.ts` (what a run sends versus keeps: private input such as the steering block reaches the provider only, `promptWindow` is `userContent` alone, steering/chat tags ride events only) and `run-publication.ts` (the per-run held-text and publish gate) with `ambient-overlap.ts` (recent owner speech and changes of floor before first reveal).
- `src/main/services/meetings/assist/suggestion/answers/` — `answer-coverage.ts`: meeting-local answer ownership; callers hold an opaque `AnswerReservation` and use `AnswerCoverage` operations (reserve, release, releaseUnpublished, attachRunCancel, lifecycle, steeringMatches for Answer-now reuse).
- `src/main/services/meetings/assist/latency/` — `latency.ts` (`LatencyTracker` + `observeLatency()` own both subscriptions and correlate diagnostics and run observations into bounded, allowlisted stage-timing records) and `latency-summary.ts` (`summarizeLatency` reports them).
- `src/main/services/meetings/observation/` — the one home for observation: `observer-bus.ts` (shared typed pub/sub; a throwing listener is dropped, never policy), `meeting-observation.ts` (transcript/signal/state; window policy and mock-interview consume it), `run-observation.ts` (runner events plus `EffectiveProfile`, the full/smart/points policy a run used), `diagnostics.ts` (coordinator decisions; rehearsal subscribes like any consumer). They stay separate streams with their own payloads and consumers and share only the bus and the rule that observation never changes behaviour; payload types come from `assist/`, which emits into them.
- `src/main/services/meetings/capture/` — AUDIO capture-side identity and capture-health policy (screen capture lives in `services/screen-capture/`); `speaker-session.ts` (`SpeakerSession`: mono connection mapping, private pins and `resolve()` identity).
- `src/main/services/meetings/capture/timing/` — `capture-clock.ts` and `capture-session.ts`: ordered main-clock brackets and accepted-sample rebasing; `capture-binding.ts` (`CaptureBinding`: the meeting's binding to one renderer capture generation — owns the `CaptureTimingSession` and probe interval, routes replies, gates which frames are ingested, calls back `onLoss`/`onDiscontinuity`; `meetings/index.ts` only delegates).
- `src/main/services/meetings/context/` — pure preparation followed by commit/publication of live context changes (`session.ts`); Start-time grounding lives in `grounding/` below.
- `src/main/services/meetings/context/grounding/` — Start-time meeting grounding: `start-request.ts` (`StartRequest`: the renderer's `MeetingStartOptions` plus main-only `practice`), `start-grounding.ts` (`resolveStartGrounding`, the selected job's saved resume (none for Unsorted) plus the profile, resolved inside serialized Start for Live and Mock), `profile.ts` (`interviewProfileSnapshot`, Start selection of the Settings profile), `meeting-facts.ts` (combines a `MeetingGrounding` into the candidate-facts block, resume first), `candidate-keyterms.ts` (STT term extraction/interleave for resume and profile, `candidateKeyterms`) and `meeting-keyterms.ts` (the STT hints, glossary plus resume/profile terms, for streaming and batch).
- `src/main/services/meetings/status/` — live-meeting identity, post-processing guards (both expose `on…Change` signals via `change-signal.ts`, so the updates service re-broadcasts without polling) and `filing.ts` (historical job filing; refuses a live meeting).
- `src/main/services/meetings/summary/` — meeting summaries, structured output handling and summary email; `presentation-history.ts` is the historical slide-marker formatting for summaries (presentation mode retired 2026-11-04).
- `src/main/services/meetings/records/` — saved-meeting `export.ts` (Markdown export; `export-chat.ts` renders its Agent Chat section) and `remove.ts` (`removeMeeting`: row and recording).
- `src/main/services/meetings/postprocess/` — grouping parent for work on a finished meeting (no files of its own).
- `src/main/services/meetings/postprocess/rediarize/` — batch re-diarization and speaker identity/name carry-over.
- `src/main/services/meetings/postprocess/merge/` — split-recording merge planning and application.
- `src/main/services/meetings/postprocess/recovery/` — startup repair of meetings left open by an earlier process.
- `src/main/services/platform/` — email, updates, retention and global-hotkey integrations (grouping parent); `system-audio.ts` is the display-media loopback handler (`registerSystemAudioLoopback`); `live-priority.ts` raises the main process to above-normal priority while a meeting is live (set from the meeting state).
- `src/main/services/platform/hotkeys/` — global shortcut registration/status, repeat suppression and callback containment.
- `src/main/services/platform/updates/` — electron-updater integration and restart eligibility checks.
- `src/main/services/platform/email/` — the email provider seam and SMTP implementation.
- `src/main/services/platform/retention/` — recording/meeting cleanup timers, preview and execution.
- `src/main/services/jobs/` — job deletion (`deletion.ts`: counted preview, SQLite backup, per-meeting removal through `meetings/records/remove.ts`, then the job row) and `preview-tokens.ts`, the main-owned single-use confirmation tokens shared by deletion and application import.
- `src/main/services/jobs/applications/` — importing a job from a resumes interview pack: `application-import.ts` is the thin facade over `import/`; `map-pack.ts` maps a validated pack to job values (name, glossary normalization); `merge-preview.ts` is the pure three-way refresh comparison; `draft-fields.ts` is draft-at-import (create only) through `AssistantProvider`.
- `src/main/services/jobs/applications/import/` — `listing.ts` row projection, `row-status.ts` linked-row status, `preview.ts` create/refresh preview, `preview-fields.ts` typed field values, `preview-session.ts` token payload + pack reload, `apply.ts` confirmed apply, `apply-values.ts` create-value and name resolution.
- `src/main/services/jobs/applications/source/` — the read-only edge to the resumes project: `refresh-runner.ts` (runs its pack CLI), `pack-files.ts` (bounded, contained listing/reading of `.json` packs), `validate-pack.ts` (schema v1 + limits + `packFingerprint`) and `source-config.ts` (re-validated `resumesRoot`/node settings).
- `src/main/services/jobs/resume/` — job resume: ingress validation (`resume.ts`), PDF/DOCX import (`import-file.ts` composes `read-bounded.ts`, the bounded local read, and `extract-text.ts`, the offline parser lifecycle); term extraction lives in `meetings/context/grounding/candidate-keyterms.ts` (framing is in `assistant/prompts/candidate-data.ts`), shared by resume and profile.
- `src/main/services/jobs/resume/fixtures/` — the synthetic DOCX the import tests read.
- `src/main/services/jobs/reference-doc/` — `import-file.ts`: bounded UTF-8 .txt/.md read for the job reference doc (60,000-char cap, BOM stripped); the prompt block is `assistant/prompts/reference-doc.ts`, repo `db/repos/job/job-reference-doc.ts` (v16 `migrations/job-reference-doc-schema.ts`), UI `app/jobs/reference-doc/JobReferenceDoc.tsx`.
- `src/main/services/jobs/memory/` — job memory, and the one owner of its review rules: `source.ts` (eligible source, fingerprint, `proposalIsCurrent`), `generate.ts` (serialized per-job rewrites against the last approved revision; skip-if-unchanged and the stale/failed/pending settling; `enqueueMemory` after summaries), `review.ts` (get/save/approve/dismiss/retry and the view status rules such as stale and failed; IPC only validates shapes) and `prompts.ts`.
- `src/main/services/history/` — FTS retrieval and grounded ask-your-history answers.
- `src/main/services/assistant/relevance/` — the A2 relevance gate shared by the reference doc and past-meeting evidence: `lexical-gate.ts` (exchange terms, negation masking), `common-words.ts`, `reference-gate.ts` (`ReferenceIndex` prepared at Start for the reference doc and, in a work meeting, the Project scope + Glossary block (`indexJobBackground`); `referenceGate`: the identifiers an exchange names, non-empty = attach the whole block), `doc-identifiers.ts` (identifiers derived from the doc, spoken-form matching, glossary terms as identifiers), `past-meeting-gate.ts` (the past-meeting vocabulary built at Start from the doc and glossary, `exchangeIdentifiers`, `sharesIdentifier`: a past passage passes only when it names an identifier the exchange names), `identifier-terms.ts` (committed stoplists and curated subject terms). Eval: `scripts/eval/relevance/a2-manifest.eval.ts` writes the frozen `scripts/eval/rubrics/a2-manifest.json`; `past-evidence.ts` replays past-meeting retrieval per request (new-API trees and older ones), `a2-report.ts` scores replay rows against it (facts in the answer and in the pulled text) and checks the derived identifiers against the frozen `a2-identifiers.json`.
- `src/main/services/history/live/` — live same-job evidence: `policy.ts` (`liveRetrieval`: the identifier search groups and subject words of one exchange; null = the worker is never asked), `subject.ts` (subject words weighed by rarity in the job's past transcripts), `subject-match.ts` (token matching of subject-word forms, no per-request RegExp), `history-stats.ts` (segment counts cached per connection and job scope until the eligible history changes), `hits.ts` (ranking by shared subject words, then the identifier gate: interleave transcript and summary indexes, dedup, neighbour expansion, prompt kind labels), `excerpts.ts` (strict 2,400-char rendering), `session.ts` (frozen, deadline-bounded evidence), `live-evidence.ts` (`LiveEvidence`: one meeting's speculative queries and its small reply cache by query signature; a request freezes a cached reply, joins one in flight, or queries), `worker-client.ts`/`worker.ts` (read-only worker thread, a separate main build entry running the same `hits.ts` on its own connection; `warm()` at Start compiles identifier patterns and counts subject words in small yielding steps); assistance consumes it only through the `EvidenceHandle` defined in `meetings/assist/suggestion/suggestion-requests.ts`.
- `src/main/services/audio-store/` — WAV recording for accepted capture audio.
- `src/main/services/screen-capture/` — display selection, one-shot desktop capture, window listing and token-named capture (`window-sources.ts`), PNG/JPEG file and clipboard input (`image-input.ts`, Electron seams in `electron-inputs.ts`), image sizing/encoding; no meeting or provider policy.
- `src/main/db/` — database connection lifecycle, consistent pre-upgrade backup, migrations and SQLite helpers (`integrity.ts`: read-only `quick_check`/`foreign_key_check` gate run on an existing DB before backup or migration, refuses without repairing; `read-only.ts`: `openReadOnlyConnection`, the history worker's read-only connection).
- `src/main/db/migrations/` — schema history: `index.ts` is the runner (`runMigrations`, `schemaVersion`) and holds v1–v5 inline; each later version's DDL sits in its own `*-schema.ts` here, including `job-memory-schema.ts` (presentation v6 and live-controls v7 are kept append-only for retired tables; `job_slides` is orphaned: its repo was deleted, the table kept). `repos/` holds queries only.
- `src/main/db/repos/` — per-entity repositories; the only place SQL strings live. Loose here: `practice.ts` (v8 migration SQL, result persistence and practice listing) and `diagnostics.ts`.
- `src/main/db/repos/job/` — job-owned content: `jobs.ts` (the base job row repo: list/get/create/update/archive, `ensureDefaultJob`), `job-resume.ts` (`getJobResume`/`setJobResume`, one optional row per job) with its append-only v11 schema (`migrations/job-resume-schema.ts`); `job-reference-doc.ts` (get/set/remove the per-job local reference doc; set refuses Unsorted) with its v16 schema (`migrations/job-reference-doc-schema.ts`); `glossary.ts` (the glossary SQL, moved out of `jobs.ts`); `applications.ts` (the job↔resumes-application link, `LocalJobState`, and the one-transaction create/refresh writes) with its v13 schema (`migrations/application-schema.ts`: `job_applications` plus the `jobs_delete_guard` trigger); `job-deletion.ts` (per-table counts, the job/meeting snapshot, `isProtectedJob`, and the final `deleteJobRow`); `eligible-meeting.ts` (the one SQL predicate for an eligible meeting: ended, not practice, not Unsorted; shared with `repos/history/live.ts`).
- `src/main/db/repos/job/memory/` — persistence and one compare-and-set only: `approved.ts` (owner-approved text, 3,000-char cap, revisioned) and `proposals.ts` (plain reads/writes plus `markApprovedIf`, the single-transaction approval); its DDL is `migrations/job-memory-schema.ts`; no staleness, skip or retry rules.
- `src/main/db/repos/meeting/` — the meeting repos: `meetings.ts` (row), `meeting-columns.ts` (the one meeting column projection plus its `MeetingRow`/`toMeeting` mapping: no resume/profile text, `interview_profile_used` computed in SQL), `meeting-create.ts` (`createMeeting(jobId, title, MeetingCreateInput)`, the one creation transaction; the input is main-resolved and carries the profile snapshot and the Start context, saved as revision 0), `meeting-grounding.ts` (`getMeetingGrounding(id)`: `{ resume, interviewProfile, hasBiography }`, the only read of both snapshots), v9/v10 (`migrations/meeting-resume-schema.ts`, `migrations/meeting-interview-profile-schema.ts`; their original guards are superseded by v12) and v12 (`migrations/meeting-snapshot-clear-schema.ts`: the live immutability triggers on the resume/profile snapshot columns, which allow a clear-to-empty only while a `meeting_snapshot_clear` guard row exists; `moveMeetingToJob` in `meetings.ts` is the only sanctioned clearer, on a job change), `meeting-context.ts` (text-only context revisions, `hasMeetingContext`, merge `moveContextHistory`), `meeting-chat-messages.ts` (Agent Chat messages, v18 `migrations/meeting-chat-schema.ts`: `insertChatMessage` capped per meeting, `listChatMessages`, merge `reassignChatMessages`), `meeting-presentation.ts` (read-only historical slides: `getPresentationHistory`, `hasLegacySlides`).
- `src/main/db/repos/history/` — bounded reads only: `transcripts.ts` (ranked transcript search, `searchSegments`), `live.ts` (transcript/summary/neighbour reads that take a connection so the worker can run them), `live-match.ts` (`liveMatch`: the FTS match expression from identifier groups and subject words); the summary FTS index DDL is `migrations/summary-schema.ts`; no ranking, dedup or prompt labelling.
- `src/main/db/repos/suggestion/` — `suggestions.ts` (suggestion rows), `suggestion-grounding.ts` (detail grounding reads) and `manual-kind.ts` (the screen-answer storage codec).
- `src/main/db/repos/transcript/` — the transcript rows' own entity repos: `segments.ts` (list/insert/reassign) and `speakers.ts` (names, merge, reassign), with the rediarize rollback test beside them; distinct from `history/`, which only reads for search and evidence.
- `src/main/db/testing/` — `sqlite-test-database.ts`, the local SQLite transaction adapter shared by repository tests (it does not certify Electron ABI packaging), and `latency-fixture.ts`, the rehearsal-only synthetic history seeding.
- `src/main/config/` — settings/secrets persistence and exhaustive settings validation.
- `src/preload/` — typed contextBridge surface exposed to renderers.
- `src/renderer/public/` — AudioWorklet processors and other unbundled assets.
- `src/renderer/src/app/` — library UI root and entry point.
- `src/renderer/src/app/shell/` — the library window frame: `AppHeader` (also the window title bar — drag region, see GOTCHAS), the `Page` union + `NAV` table (`pages.ts`) (the meeting-status wording lives in `lib/meeting/meeting-status.ts`).
- `src/renderer/src/app/controls/` — small shared library controls (`Switch` — also used compact by the overlay's Answer every question, `FieldRow`, `Badge`, `KeyBadge`); styles live in `styles/controls.css`.
- `src/renderer/src/app/pages/` — one component per library route/page; `SettingsPage` is layout and wiring only (its state is `useSettingsDraft`).
- `src/renderer/src/app/meeting/` — pieces of the saved-meeting record: `MeetingRecordHeader` (title and summarize/email/export/delete actions), `TranscriptPanel` (transcript with slide markers plus `SpeakerEditor`), `MeetingSuggestionsTab` and `usePresentationHistory`; `pages/MeetingView` loads the record and composes them with the filing, summary and context cards.
- `src/renderer/src/app/meeting/speakers/` — `LiveSpeakerControls.tsx`: the live voice picker and awaited pin feedback.
- `src/renderer/src/app/mock-interview/` — `MockResults` (practice results table) and `useMockInterview` (setup, job/plan choice, mock state, past sessions, mic capture); `pages/MockInterviewPage` is layout and wiring.
- `src/renderer/src/app/jobs/` — `JobOverview` (name, context pack, memory) with `JobGlossary` (the immediately-persisted glossary editor and its `useJobGlossary` hook; the terms also feed memory proposals), `JobEmail` (recipient) and `JobMeetings` (history/merge); resume and memory live in `jobs/resume/` and `jobs/memory/`. `JobTabs` owns tab/panel IDs, keyboard focus and mounted panels from a name/render table. `pages/JobDetail` owns load, the meetings list (reloaded via `JobMeetings`' `onMerged`), shared draft/save, composition and meeting drill-in; the tabs stay mounted (hidden) behind an open meeting so drafts survive. `job-draft.ts` holds the pure job-draft rules (unsaved-edit check before a refresh).
- `src/renderer/src/app/jobs/applications/` — New job from application / Refresh from application: `ApplicationPicker` (rows and statuses via `picker-rows.ts`), `ApplicationPreview` (create form or per-field refresh review, conflicts defaulting to Keep Sanas), `preview-format.ts` (field labels and display text for the typed preview values), `apply-request.ts` (builds the apply request) and `useApplicationListing.ts` (the listing hook).
- `src/renderer/src/app/jobs/deletion/` — `JobDeleteDialog` (exact-count confirmation, default button Cancel) and `deletion-copy.ts` (pure count wording).
- `src/renderer/src/app/jobs/memory/` — `JobMemory` composes `ContextSizeMeter`, `ApprovedMemoryEditor` (saved text and explicit save) and `MemoryProposalReview` (oldest-first proposal approve/dismiss/regenerate); `useJobMemory` owns the state, `context-size.ts` the meter maths.
- `src/renderer/src/app/jobs/reference-doc/` — `JobReferenceDoc.tsx`: the Reference doc tab (Import/Replace/Remove, name, character count, import time); mount only reads the saved doc, the file is read only on the button click.
- `src/renderer/src/app/jobs/resume/` — `JobResume` (saved resume with its own Save resume), `ResumeDraftEditor` (paste/import/preview), `resume-draft.ts` (pure draft rules) and `ResumeUnavailable` (the Unsorted bucket takes no resume).
- `src/renderer/src/app/settings/` — only the cross-section tests (`settings-pages.test.tsx`, `settings-controls.test.tsx`); everything else is in the folders below.
- `src/renderer/src/app/settings/sections/` — one component per Settings section, including independent update state and `InterviewProfileSection.tsx` (the one plain-text Interview profile editor); `SettingsSectionPage.tsx` is the section index that renders the selected section. The folder is intentionally flat (one file per Settings section, so a new section is one new file).
- `src/renderer/src/app/settings/sections/status/` — pure status wording for sections: `hotkey-status.ts`, `update-status.ts` (and tests).
- `src/renderer/src/app/settings/frame/` — what every section shares: the section list (`settings-sections.ts`), card (`SettingsSection`), the index (`SettingsNav`, Up/Down), the animated scrolling pane (`SettingsPane`, owner of `SETTINGS_PANE_ID`), the draft state (`useSettingsDraft`: load, externally changed keys, save state machine), the pure patch/dirty/validation logic and page-ownership lists (`settings-draft.ts`) and the save bar.
- `src/renderer/src/app/settings/frame/paging/` — the pager: pure page order (`page-order.ts`: `ORDER`, `selectPage`, `stepPage`, `pageDirection`) and the thin React state wrapper `useSettingsPager`.
- `src/renderer/src/app/styles/` — layered shared stylesheet; no per-page stylesheets. `tokens.css` is shared by both windows; the library imports `index.css` (base → controls → shell → transcript → pages → settings), the overlay imports `overlay-app/overlay.css` (shared tokens → controls, then its own `overlay-app/styles/` layers).
- `src/renderer/src/interviewer-app/` — local OS speech, captions and shares; no provider/network calls.
- `src/renderer/src/overlay-app/` — deliberately small, separate overlay bundle; `no-native-popups.test.ts` scans every file under it for native tooltip/select/dialog UI that would leak into screen shares.
- `src/renderer/src/overlay-app/shell/` — `OverlaySession` (composes every controller once), `OverlayShell` layout, header, persistent status, preferences popover, window state, Answer every question.
- `src/renderer/src/overlay-app/shell/navigation/` — local shortcut dispatch, popover dismissal and the compose readiness/focus handshake.
- `src/renderer/src/overlay-app/suggestions/` — the permanent Suggestions pane with its action row (`AnswerActions`: history, More detail, Back to source), history/reading coordination and manual-request (detail/audience) policy.
- `src/renderer/src/overlay-app/chat/` — `useMeetingChat` and `chat-state` reconcile overlay events and snapshots for `ChatThread` and the Suggestions steering chip.
- `src/renderer/src/overlay-app/chat/composer/` — the overlay composer: `OverlayComposer`, `useOverlayComposer` and `composer-state` route a Send to Agent Chat (text, an image token, or both; handles paste and preview). Typed capture is a separate entry point to the capture request.
- `src/renderer/src/overlay-app/chat/context/` — the meeting-context and pin popovers (`MeetingContextPopover`, `PinPopover`) opened from the chat header.
- `src/renderer/src/overlay-app/controls/` — the overlay's small control wrappers (button variants, in-DOM `OverlayTip` tooltip, labelled textarea, Open Sanas) and local icons; not a general component framework.
- `src/renderer/src/overlay-app/layout/` — overlay opacity and divider-ratio persistence, divider drag/measurement, and the three resize grips.
- `src/renderer/src/overlay-app/styles/` — the overlay's four CSS layers, imported in order by `overlay.css`: `overlay-controls` → `overlay-shell` → `overlay-panels` → `overlay-suggestions`.
- `src/renderer/src/overlay-app/capture/` — in-overlay picker warning and Grab menu, display and window choices, direct Capture screen action, capture status and the meeting’s image draft.
- `src/renderer/src/audio/` — renderer capture and AudioWorklet downsampling.
- `src/renderer/src/lib/` — shared renderer helpers and small shared components, grouped into the folders below (loose: `overlay-shortcuts.ts` for the local shortcut table shared by the overlay and Settings → Hotkeys; `ipc-error.ts`, `glossary-input.ts`, `icons.tsx`, `SummaryMarkdown.tsx`).
- `src/renderer/src/lib/format/` — `format-time.ts` (clock/when), `speaker-label.ts`, `hotkey-label.ts`: pure label/format helpers.
- `src/renderer/src/lib/meeting/` — live-meeting state: `meeting-state.ts` + `useMeetingState.ts` (reducer/hook), `useTranscript.ts`, `meeting-status.ts` (`describeMeetingStatus`: the one status wording for the app and overlay headers), `useJobHasResume.ts` (whether the selected job has a saved resume, Live's Interview default, stale-reply safe), `useLiveSpeakerNames.ts` (the live meeting's saved speaker names for the Live page's rename-only `SpeakerEditor` and line labels, plus `nameableSpeakers`; stale-reply safe); the two folders below hold the rest.
- `src/renderer/src/lib/meeting/context/` — `meeting-context-draft.ts` + `useMeetingContextDraft.ts` are the draft/apply/reload/conflict logic shared by the Live page's `MeetingContextEditor` and the overlay's Context; `meeting-context-state.ts`, `useMeetingContext.ts`.
- `src/renderer/src/lib/meeting/start/` — `start-selection.ts` is the Interview default/override rule and builds the Start options (`meetingStartOptions`) and the pre-Start context draft rule; `job-choices.ts` (Live picker choices — `startableJobs` drops the Unsorted bucket via `isUnsortedJob` — the remembered job `rememberedJob`/`rememberJob` and `selectionAfterReload`); `start-captured-meeting.ts` (shared capture acquisition/adoption/cleanup).
- `src/renderer/src/lib/navigation/` — `next-tab-index.ts` and colocated tests: pure orientation-aware wrapping arrows/Home/End rule used by JobTabs (the overlay has no tabs since the two-pane split). Settings keeps its distinct clamped, arrow-only page navigation.
- `src/renderer/src/lib/suggestions/` — text-safe compact/detail renderers and live history state (`FillerText` renders the ⟨…⟩ improvised-answer marker; `src/shared/suggestion/filler-marker.ts` splits/strips it).
- `src/renderer/src/dev/` — browser-preview implementation of the typed preload bridge: `mock-api.ts` assembles it, `mock-fixtures.ts` holds the static sample data, `mock-live-meeting.ts` the scripted live meeting, `mock-chat.ts` a deterministic Agent Chat (pending turn, three reply chunks, a refreshed card, 120 s steering, Clear, pins; reset on Stop); `overlay-scenarios.ts` holds the deterministic overlay preview states (`overlay.html?scenario=<name>`) driven through `mockDriver`.
- `src/renderer/src/dev/jobs/` — browser-preview job mocks: `mock-job-deletion.ts`, `mock-job-applications.ts` and `mock-job-memory.ts`; `dev/mock-api.ts` composes them.
- `src/shared/` — types shared by main, preload and renderer. Convention (dk-74c8fe2e): one folder per domain, plus a few root contracts every domain shares (`ipc.ts` channel names, `types.ts` the common IPC types, `settings-limits.ts`); a domain with a single contract file is still a folder.
- `src/shared/meeting/` — meeting-level contracts and text limits (also `summary-markdown.ts`, `interview-profile.ts` the profile text limit); `meeting-start.ts` — `MeetingStartOptions` (`interview?`, `meetingContext?`) and `interviewApplies` (the one Interview-profile rule, used by main's profile snapshot and Live's checkbox); `assistance-mode.ts` — `AssistanceMode` ('work' | 'interview') and `resolveAssistanceMode`, run once at Start and stored on the meeting row (v17 `db/migrations/meeting-assistance-mode-schema.ts`, read via `getMeetingGrounding`); `meeting-context.ts` — the 20,000-character context limit and `requireMeetingContextText`, the one validator Start, Apply and rehearsal scenarios share.
- `src/shared/suggestion/` — suggestion-text helpers: `filler-marker.ts` (`FILLER_OPEN`/`FILLER_CLOSE` for prompts, `splitFiller` for rendering, `suggestionPlainText` for every plain-text surface), `search-markers.ts`, `suggestion-label.ts`.
- `src/shared/jobs/` — renderer-safe job contracts and limits: `applications.ts` (pack/preview/apply types; preview values are typed, never display text), `unsorted.ts` (`isUnsortedJob`, the reserved bucket name and `reservedNameError`: the one Unsorted identity), `application-stage.ts` (`stageCapabilities`: the one closed-stage policy — visible, create, refresh, archive — used by listing, preview, apply, row-status and the dev mock), `import-baseline.ts` (storage-independent `ImportBaseline`/`LocalValues`), `deletion.ts`, `limits.ts` (job, glossary and `JOB_PERSONA_MAX_CHARS` limits), `reference-doc.ts` (`JobReferenceDoc`, the 60,000-char cap) and `source-settings.ts` (resumes settings defaults/validation).
- `src/shared/mock-interview/` — cross-process mock contracts.
- `src/shared/presentation/` — historical slide/event/history contracts and timeline ordering (read-only since 2026-11-04).
- `src/shared/live-controls/` — meeting-context, manual-admission, suggestion metadata and screen-capture contracts; `chat.ts` is the Agent Chat contract (thread, steering view, events with the snapshot/seq reconciliation rule, bounds); `visibility.ts` is the renderer-to-main `SuggestionVisibility` acknowledgement (a commit/frame proxy, not paint), and `readable-suggestion.ts` (`NO_SUGGESTION`, `isNoSuggestion`, `hasReadableText`) is the one definition of a readable suggestion, used by main's first-readable stamp and the overlay's `useSuggestionVisibilityAck`.
- `src/shared/hotkeys/` — global shortcut action and registration-status contracts.
- `src/shared/updates/` — renderer-safe update state and operation contracts.
- `scripts/` — repository tooling plus release and owner-operation entry points.
- `scripts/release/publish/` — `repo.mjs` (the one derivation of the GitHub owner/repo from `electron-builder.yml`; `Get-ReleaseRepo` in `owner/owner-run.ps1` shells to it), versioning, asset inventory, GitHub client, publication, package check and the owner-run `start.ps1` dispatch.
- `scripts/owner/constellation-notes-cleanup.{ps1,cjs}` — show-only owner step: reads a COPY of the live DB, writes `.tmp/a2/notes-cleanup-diff.md` + `notes-archive.md` for the job 3 always-on Notes/Talking points cleanup; `-Apply` (guarded, backs up first) is the only write path.
- `scripts/release/install/` — owner-run `install-latest.ps1`, version checks, `cold-backup.ps1` (copy, verify, manifest; NAS with local fallback), `backup-retention.ps1` and `validate-download.mjs` (imports `../publish/assets.mjs`).
- `scripts/release/smoke/` — owner/CI-run packaged `smoke.ps1` and `smoke.test.ts` (guards against hardcoded schema versions), plus `profile-guard.ps1` (the only way a script isolates a packaged launch; refuses the real profile) and `profile-guard.test.ts` (fails on `--user-data-dir` or a `Sanas.exe` launch with no redirect). Contract: `diagnostics/smoke.ts` reports `expectedSchemaVersion` from `db/migrations`, and `smoke.ps1` compares `schemaVersion` against it, so the two change together.
- `scripts/git-hooks/` — `install.mjs` (wired to `npm run prepare`; copies hook sources into git's hooks dir, runs from any cwd), `pre-commit.sh` (lint-staged + full typecheck gate) and `install.test.ts`.
- `scripts/validation/` — owner-run `overlay-steering.ps1` (dry-run default; `-Run` relaunches the INSTALLED app with a loopback debug port during a real meeting and measures steering latency, Clear/expiry/new-meeting and the two-pane workflow) calling `overlay-steering-probe.mjs` (flow), `overlay-page-script.mjs` (in-page frame-aligned timers), `cdp-client.mjs` and pure `steering-metrics.mjs` (+ test). Results land in `.tmp/owner-runs/overlay-steering-<stamp>/`. `answer-speed-compare.ps1` (+ `.mjs` IO, pure `answer-speed-metrics.mjs` + test) is read-only: copies the real profile DB and logs to `.tmp/answer-speed/`, reports the newest ended post-install meeting's manual ask-to-first-readable against the meeting 83 baseline; `-DryRun`, `-WaitForMeetingEnd -TimeoutMinutes N`.
- `scripts/icons/` — `make-icons.mjs` (Node-only rasterizer; `--dry-run`) generates `build/icon.{svg,ico,png}` (electron-builder buildResources: exe, installer) and `assets/app-icon.png` (packaged in the asar; `createAppWindow` passes it as the BrowserWindow `icon` via `assetPath`). Re-run after changing the mark; `src/main/windows/app-icon.test.ts` checks the files exist.
- `scripts/eval/` — paid prompt evals: `topic-switch.ps1` (old vs new prompt builders on an invented fixture; `-DryRun` is free) and `.eval.ts`; `vitest.config.mts` resolves `@shared` per extracted tree and stubs a tree's `db/index` with the replay database.
- `scripts/eval/relevance/` — work-meeting relevance replay: `work-meeting.ps1` (freezes a DB copy, extracts refs, interleaved runs), `dataset.ts` (frozen-copy loader + stored-anchor recovery), `replay.eval.ts` (production builders + provider per tree, summary/manifest under `.tmp/eval/relevance/`), frozen `rubric.json` + `rubric.ts` (+ test).
- `scripts/rehearsal/` — owner runner, credentials and offline fixture rendering.
- `scripts/rehearsal/scenarios/` — versioned scripted/audio scenarios.
- `scripts/rehearsal/trials/` — matched-profile and latency-summary owner tools: `compare.ps1`/`compare.mjs` (bundle and run `src/main/diagnostics/rehearsal/runner/comparison.ts`), `summarize.ps1`/`summarize.mjs` (copied-log stage percentiles) and `summarize.test.ts`, and `history-latency.ps1`/`history-latency.mjs` (live-history retrieval latency); each `.ps1` dot-sources `../owner-run.ps1` from `$PSScriptRoot` and runs from any cwd.
- `scripts/rehearsal/fixtures/` — the rehearsal-only standup screen.
- `scripts/owner/` — redacted logs and owner-only release operation dispatch; owner data steps with `-Apply` guards: `seed-job7-glossary.{ps1,cjs}` (+ test; show lists the CBC job 7 STT glossary terms missing from a COPY of the live DB, `-Apply` refuses while Sanas runs, backs up first, inserts only the missing `glossary` rows; term list in the `.cjs`).
- `vite.alias.ts` — root config module exporting the `@shared` alias map for `electron.vite.config.ts`, `vite.renderer.config.ts` and `vitest.config.ts` (tsconfig `paths` stay separate, as TypeScript needs).
- `.github/workflows/` — CI and manual release workflows.
- `.github/actions/node-setup/` — shared local workflow action: Node/download-cache setup.

Tests are colocated `*.test.ts`/`*.test.tsx` files (Vitest, `npm test`) beside the modules they
cover. Coverage includes provider normalization, turn/assistant policy, live-control
state/admission/grounding, historical slide readers, meeting lifecycle and post-processing, startup/backup/smoke/update wiring,
IPC validation, renderer reducers/renderers, shared timeline/format helpers, window behavior, and
release scripts. Repository SQL tests use the local Node SQLite adapter; Electron-ABI diagnostics remain
a separate check, rather than ordinary Vitest loading of `better-sqlite3`.

## Responsibility boundaries (the seams that matter)

- **Startup modes stay isolated.** `main/index.ts` selects `--smoke` or `--rehearsal` before importing normal
  startup; rehearsal uses an isolated userData and installs its test providers only under that flag;
  diagnostics use disposable userData and never initialize windows, IPC, providers, audio, retention,
  or updates.
- **Providers are interfaces.** `SttProvider`, `AssistantProvider` and `EmailProvider` isolate
  Deepgram, Claude and SMTP so any can be swapped without changing orchestration or UI.
- **`ipc/` stays thin.** Handlers validate and delegate to `services/`; renderers never access APIs,
  secrets or the database directly.
- **Meeting lifecycle and live controls are separate.** `meetings/index.ts` owns lifecycle, STT, audio
  and final persistence. `meetings/live-controls.ts` serializes context, manual request and answer-mode
  actions against injected lifecycle state.
- **Assistance policy stays split.** `turns/turn-assembler` closes turns; assistant triggers,
  classifier and coach policy decide; `meetings/assist/manual/manual-requests` admits explicit requests;
  `live-assistance` coordinates automatic work (Answer now is `manual/answer-now`, next points `coach/coach-coordinator`); `speculative-answer` decides whether an early
  answer may be published; `suggestion-runner` owns generation, lane, deadline and persistence, and `run-publication` owns what a run has made visible (held text, the unpublished state).
- **Prompt snapshots are synchronous and read-only.** `meetings/assist/meeting-prompts.ts` resolves and
  caches immutable grounding when context changes; request snapshots perform no database writes.
- **Context publication follows persistence.** Meeting context is published only after its
  repository write succeeds; the Start context lands in the creation transaction. Historical slide
  views read immutable recorded deck versions and events and nothing writes them any more.
- **Repos own SQL.** No SQL strings live outside `db/repos/`; FTS5 expressions come only from
  `db/fts-query.ts`, and repository row types do not depend on service modules.
- **Updates expose sanitized state only.** Packaged normal startup owns updater network traffic and
  restart checks; renderer IPC is limited to typed snapshots and get/check/restart operations.
- **Overlay is a separate bundle.** It remains small and receives all privileged data through preload.
- **Settings and styles have fixed homes.** Settings sections are components under `app/settings/`;
  styles remain one layered vocabulary under `app/styles/`.

## Structural debt

- `db/repos/job/` holds 13 children and `renderer/src/app/jobs/` 11; grouping resume + reference doc under a job-documents parent is a deferred cleanup (not done).
- The provider-neutral seam still carries Anthropic vocabulary: `ProviderTiming`'s `'policy'` variant
  (`assistant/types.ts`) names Anthropic's `effort` levels and `thinking` modes (`between_tools`). Widen
  it to opaque provider-tagged strings when a second `AssistantProvider` arrives; until then
  `claude.ts` computes one `wirePolicy()` per request (from one per-family `FamilyCapabilities` row)
  for both the body and the event.
- `AssistSettings` (`meetings/assist/suggestion/suggestion-requests.ts`) is still a `Pick` of the
  Anthropic settings fields. Callers ask `assistReady(s)` and spread `providerCredentials(s)` rather
  than reading `anthropicApiKey`/`anthropicWorkspaceId`, but model names (`nudgeModel`, `answerModel`,
  `classifierModel`) are still Anthropic ids; a second provider widens `AssistSettings`, not the coordinators.
- `services/assistant/` has seven subfolders and one root file (`types.ts`); `live-controls/` could nest under `prompts/` if the root grows again. `meetings/` is grouped (records/, postprocess/) and `meetings/assist/` is split into automatic/, manual/, coach/, suggestion/ and latency/ (dk-c0cd0363).
- `services/` has 10 children (platform integrations are grouped and transcript formatting lives in `turns/`); adding another sibling means nesting under an existing parent.
- `src/shared/` has 8 domain folders plus three root contracts (`ipc.ts`, `types.ts`, `settings-limits.ts`) — the documented convention; a new domain becomes a folder, not a root file. `src/main/ipc/` is grouped by feature (jobs/, history/, live-controls/, mock-interview/, platform/, screen-capture/, shell/) with `index.ts` and `validate.ts` at the root.
- `app/settings/sections/` holds 13 code files and is intentionally flat: one file per Settings section.
- Screen answers are stored as `typed` plus a `[Screen capture]` request-text marker because the
  `suggestions` CHECK constraint has no `capture` kind. A real `capture` kind needs a table rebuild
  migration; the codec in `db/repos/suggestion/manual-kind.ts` is the only place to change.

- `AssistRequest.model`, `AssistRequest.effort` and `AssistRequest.workspaceId` map closely to
  Anthropic-specific knobs, and the Claude provider derives a per-model "thinking off" value from a short `maxTokens`
  (`SHORT_BUDGET_MAX_TOKENS` in claude.ts), also Anthropic-specific. A second provider will need its own model settings and interpretation.
- Live assistance and summaries select `AssistantProvider` through `services/assistant/provider/provider.ts`.
  Normal startup selects Claude; explicit rehearsal startup may install a canned provider.
- SMTP credentials use the same plain local-settings trust model as API keys. `safeStorage` encryption
  for all secrets should be one future change if required.
- `EmailProvider.send(config, mail)` takes an SMTP-shaped configuration. A non-SMTP transport would
  change the seam and its caller; do not abstract it before a second transport exists.

## Resume (saved on the job, snapshotted on the meeting)

- `shared/meeting/meeting-resume.ts` owns the text/name contract and limits (used for both the job's saved resume and the meeting snapshot).
- `db/repos/job/job-resume.ts` (+ v11 `migrations/job-resume-schema.ts`) owns the job's saved resume; `ipc/jobs/resume/` exposes get/set and `resume-import.ts`, the native PDF/DOCX picker; the renderer never supplies a filesystem path.
- `services/meetings/context/grounding/start-grounding.ts` is the one place Start reads the job resume; nothing else reads `job_resumes` for a meeting.
- `main/services/jobs/resume/read-bounded.ts` owns bounded local reads and `extract-text.ts` the offline parser lifecycle; `import-file.ts` composes them.
- `main/services/jobs/resume/` owns validation (run once, at IPC ingress), only (no framing or term extraction: candidate-fact framing lives in `assistant/prompts/candidate-data.ts`, terminology extraction in `meetings/context/grounding/candidate-keyterms.ts`).
- `db/migrations/meeting-resume-schema.ts` owns append-only v9 SQL and the immutable-update guard; `createMeeting` persists the text in its one transaction. The resume is not on the `Meeting` row: `getMeetingGrounding(id).resume` is the only read (`MeetingView` via `meetings.getResume`).
- `app/jobs/resume/JobResume.tsx` owns the job editor (draft, import, explicit Save resume); `MeetingView` shows a meeting's saved text read-only. Live/Mock setup have no resume input.
- `MeetingPrompts` attaches candidate facts to the meeting's one system prompt before saving grounding. `meetingKeyterms` builds one ordered hint list for streaming and batch STT; the provider applies its own limits.

## Meeting grounding (resume + Interview profile)

- One concept: `getMeetingGrounding(id)` returns `{ resume, interviewProfile, hasBiography }`. Meeting
  keyterms (streaming, resume, batch), the candidate-facts block (prompts, summary), re-diarize, the single
  merge refusal guard, the practice `noResume` cue and the no-biography prompt fallback all read that
  snapshot; `meetings/index.ts` keeps no resume/profile cache.
- `config/settings.ts` + `settings-schema.ts` own the mutable profile and its validation; main resolves it at
  Start (`context/grounding/profile.ts`: applies for Mock, an explicit Interview toggle, or a saved job resume) and
  hands `createMeeting` a `MeetingCreateInput`. A `StartRequest` from the renderer carries neither a
  profile nor a resume.
- `lib/meeting/start/start-selection.ts` (`interviewChecked`) shows the job-resume default unless the user chose;
  LiveMeetingPage sends only an explicit choice (undefined lets main decide) through preload/IPC.
- `MeetingView` receives `interviewProfileUsed` through the existing Meeting projection; large profile text
  stays off list/history IPC objects. Merge refuses meetings with a resume or profile, with
  recorded slides, or when more than one part has meeting context.
