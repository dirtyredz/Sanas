## Chosen scope (lead, 2026-12-01; weighs the Astra draft against the plan-trimmer's cut list; no owner-ask row is cut or narrowed)

Build in this order, each slice shippable alone, one developer per slice, fast gate each:

1. **Baseline + replay driver (small).** Freeze the meeting-72 dataset and ONE replay script under scripts/eval/ that calls the production prompt builders and applies the diag2 rubric (unprompted AS9 %, agree-opening %). KEEP. CUT the diagnostics/relevance module tree. Run the diagnosis-challenger once; it gates only diagnosis-dependent repairs.
2. **A1 work-meeting participant mode (first priority; rows 1, 3).** KEEP. Derived mode frozen at Start into existing meeting/grounding data (CUT the new meeting-assistance table/migration/repo unless the meeting row cannot hold it). Branch interview-only instructions; add position/tradeoff/risk/unraised-question framing, no reflexive agreement, no invented implementation; admission logic unchanged.
3. **A2 background-only, relevance-gated reference + past-meeting context (row 4).** KEEP: background framing, retrieve matching doc sections / past-meeting evidence per exchange instead of always injecting the 57k doc ahead of notes; owner-reviewed Notes/deck-prose cleanup as a data edit. DEFER (Docket, build only if two-sided validation fails): includeReferenceDoc / referenceDocDefaultOn settings + Start checkbox, JobOverview copy. KEEP retrieval-specificity only if the diag2 source split shows past-meeting hits drive the pull.
4. **D + B2-lite chat with steering (rows 2, 5).** KEEP: B1 bounded same-meeting history (newest 20 pairs, 16k chars, from existing suggestion rows), two-way Ask prompt, per-meeting directive list ("stop suggesting X", "focus on Y", "be shorter") returned by the Ask model call, injected into EVERY later request type (auto, Answer now, Detail, screenshot, Ask), visible and removable in the chat. KEEP stale-load/meeting-switch guards; CUT the 'outside context window' hint and extra polish. DEFER 'keep for this job' carry-over (does not narrow row 5: the row says later answers in the meeting).
5. **C screenshots as a sharp colleague reviewing the content in the live meeting context (row 3 + new verbatim ask below).** KEEP: neutral, not code-first; for docs/slides: briefly what it covers ("I see you have A and B"), then gaps/risks/ideas ("have you thought about X?"), or "this looks solid; given what was just discussed, consider adding Y"; grounded in the shared bounded transcript window (manual-context.ts); code help only when the image is code. Preserve capture privacy/token/one-image rules.
6. **Privacy default (small).** SHRUNK: private meetings OUT of live past-meeting search by default via one flag/enum on the meeting row + filter in the live-search query + one setting and one meeting-view toggle. CUT the unknown/work/private tri-state, merge rules, worker-protocol and eligibility-migration machinery unless legacy reuse proves necessary. Default confirmed by Skippy.
7. **Audience 200-token budget:** DEFERRED to Docket (no owner row).
8. **Verification:** fast gate per slice; replay for rows 1, 3, 4, 5 (3 runs/SHA for generated answers, 1 for deterministic checks); ONE packaged after-build smoke on copied owner data for Ask chat UI + real screenshots (CUT the second packaged before-build; the replay driver gives the before). Named post-apply check on the installed app remains the closer.

Added owner ask (row 3 addendum, verbatim, relayed by Skippy): "like i was hoping it would look at that document and say i see you have this and this but have you thought about x, or this doc looks really good maybe we can add this depending on the context of the meeting at the time". Validation: replay the 2:39 PM meeting-72 screenshot ("what feedback could i give here") before/after; the after answer reviews the doc against the meeting talk with no AS9 lifecycle drift. NOTE: the 2:39 image was not stored (screenshots are never persisted), so the replay needs the owner to provide that document again (or a similar one); without it this check is INCONCLUSIVE, not synthetic.

## Owner asks (verbatim)

**Needs owner OK:** reference-document default remains undecided. Both options below use the same switch. **Implementation prerequisite:** the required diagnosis challenge report was not supplied or found; this spec does not establish an UPHELD verdict.

| #   | Owner's words (verbatim, with source)                                                                                                                                                                                                              | Slice                                                          | Real-data acceptance check                                                                                                                                                                                  | Status                         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 1   | “i feel like everything the answer is trying to offer relates back to writeback or as9< review the latest meeting and the answered provided.” — owner via Skippy, brief                                                                            | A: participant framing and relevance                           | Replay meeting 72’s 47 stored requests; measure unprompted AS9/writeback mentions and agreement openings. Use meeting 71 as an appropriate-AS9 control.                                                     | kept                           |
| 2   | “also i want the ask tab in the overlay to be more of a chat with the agent so i can request more information and better conversation inputs” — owner via Skippy, brief                                                                            | B: bounded, persistent Ask conversation                        | Replay the actual “gpt 6?” → “isnt that astra” exchange; confirm antecedent continuity, then verify follow-ups and history recovery in the packaged app using copied owner meeting data.                    | kept                           |
| 3   | “screenshots dont always have to be a code example im trying to solve, like it needs more brains. this conversation was a work meeting and i could have given more input then what was given.” — owner via Skippy, brief                           | A + C: participant contributions and content-aware screenshots | Check actual owner slides, documents, dashboards and chat screenshots for grounded contributions, risks or questions; check actual code separately. Historical images for 871, 873 and 902 are unavailable. | kept                           |
| 4   | “the refrence doc is meant to give context on the side of work i do plus the context from previous meeting. its not meant to drive the conversaton to one area. if that area is mentioned the agent has the knowledge it needs” — owner via Skippy | A: background-only knowledge                                   | Replay meeting 72 (non-writeback stretches show no doc pull) AND a writeback question (e.g. meeting 71) still receives the doc-specific facts.                                                              | kept (amended, see Amendments) |
| 5   | “did you get the part about having a conversation area to get better feedback from the AI / a place i can even give the ai its own feedback, like stop suggestion x” — owner via Skippy                                                            | D: steering feedback                                           | Replay: after “stop suggesting X”, no later answer (auto, Answer now, screenshot, Ask) in the meeting suggests X; “focus on Y” / “be shorter” visibly change later answers.                                 | kept (new slice D)             |

## Goal

Make ordinary work meetings help the owner contribute a grounded position, tradeoff, risk or useful question. Give Ask bounded conversational memory and make screenshot assistance respond to the content and request, while preserving interview behavior and existing capture privacy.

Diagnosis: `C:\Users\dirty\projects\sanas\.tmp\diag2\relevance-report.md`.

Challenge: missing; obtain and read the diagnosis-challenger report before implementing diagnosis-dependent repairs. REFUTED returns to diagnosis; UNPROVEN requires evidence.

## Placement

Paths below are relative to the repository root. New tests live beside their corresponding modules unless noted.

| Slice                     | New or changed files                                                                                                                                                                                                                                                                                                                                                                                                 | Responsibility and placement                                                                                                                                                                                  |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A: role policy            | **New** `src/main/services/assistant/prompts/system-prompt.ts`, `meeting-role.ts`; **change** `prompts.ts`                                                                                                                                                                                                                                                                                                           | Extract system assembly from the file that currently also owns answer, summary and history prompts. Keep work/interview instructions in one role-policy module.                                               |
| A: persisted mode         | **New** `src/shared/meeting/assistance-mode.ts`, `src/main/db/migrations/meeting-assistance-schema.ts`, `src/main/db/repos/meeting/meeting-assistance.ts`; **change** migration registration, `meeting-create.ts`, `context/grounding/start-grounding.ts`, `services/meetings/index.ts`                                                                                                                              | Resolve and freeze work/interview intent at Start. Schema owns DDL; repository owns SQL; lifecycle only wires the resolved value.                                                                             |
| A: prompt consumers       | **Change** `meetings/assist/meeting-prompts.ts`, `live-session.ts`, `suggestion/suggestion-requests.ts`; `assistant/answer-context/{anchor,automatic-turn,told-stories}.ts`; `assistant/contracts/compact-contract.ts`, `assistant/coach/coach-prompts.ts`                                                                                                                                                           | Thread frozen mode through automatic, Answer now, manual and coaching requests. Separate interview depth/filler rules from shared display formatting.                                                         |
| A: reference choice       | **Change** `shared/meeting/meeting-start.ts`, `main/ipc/validate.ts`, meeting-assistance schema/repository, `meeting-prompts.ts`, `assistant/prompts/reference-doc.ts`; settings defaults/schema/contracts; `renderer/src/lib/meeting/start/start-selection.ts`, `app/pages/LiveMeetingPage.tsx`, `app/settings/sections/AssistantSection.tsx`                                                                       | One saved default plus one Start override; persist the effective meeting choice. Existing reference import remains click-only.                                                                                |
| A: context guidance       | **Change** `src/renderer/src/app/jobs/JobOverview.tsx`                                                                                                                                                                                                                                                                                                                                                               | Explain durable job background versus interview facts and meeting-specific materials. Remove universal candidate-biography wording.                                                                           |
| B: saved exchanges        | **New** `src/main/db/repos/suggestion/ask-history.ts`, `src/shared/live-controls/ask-history.ts`                                                                                                                                                                                                                                                                                                                     | Read bounded completed Ask exchanges from existing suggestion rows. No separate chat database or duplicated answer persistence.                                                                               |
| B: request composition    | **New** `src/main/services/assistant/live-controls/ask-prompts.ts`; **change** `meetings/assist/manual/manual-requests.ts`, `live-session.ts`                                                                                                                                                                                                                                                                        | Format bounded prior Q/A, current meeting evidence and the latest question. Main owns history selection.                                                                                                      |
| B: typed access           | **New** `src/main/ipc/live-controls/ask-history.ts`; **change** IPC registration, `src/shared/ipc.ts`, `src/preload/index.ts`                                                                                                                                                                                                                                                                                        | Validated history reads through the existing bridge; no renderer database or provider access.                                                                                                                 |
| B: conversation UI        | **New** `overlay-app/workspaces/composer/{ask-history-state.ts,useAskHistory.ts,AskConversation.tsx}`; **change** `AskWorkspace.tsx`, `useOverlayComposer.ts`, `composer-state.ts`, `shell/OverlaySession.tsx`, `workspaces/OverlayWorkspaces.tsx`, `styles/overlay-panels.css`                                                                                                                                      | Keep state/subscriptions in the session controller and render a scrollable Q/A conversation above the composer.                                                                                               |
| B: rendering and previews | **Change** `renderer/src/lib/suggestions/SuggestionContent.tsx`, relevant `renderer/src/dev/` bridge mocks and overlay scenarios                                                                                                                                                                                                                                                                                     | Preserve full safe-rendered Ask responses in the conversation, answer preview and saved history.                                                                                                              |
| C: screen interpretation  | **Change** `assistant/live-controls/capture-prompts.ts`; **new** `assistant/answer-context/manual-context.ts`; **change** manual request composition and its live-session inputs                                                                                                                                                                                                                                     | Neutral screen instructions and shared bounded manual-request transcript context. Acquisition and image lifecycle remain in the existing capture modules.                                                     |
| Separate retrieval item   | **Change** `services/history/live/{policy,hits}.ts` and relevant live-query contracts                                                                                                                                                                                                                                                                                                                                | Prefer current-topic terms and reject weak evidence without changing general library search semantics.                                                                                                        |
| Separate privacy item     | **New** `shared/meeting/history-eligibility.ts`, `db/migrations/meeting-history-eligibility-schema.ts`, `db/repos/meeting/meeting-history-eligibility.ts`, `ipc/history/meeting-history-eligibility.ts`, `renderer/src/app/meeting/MeetingHistoryEligibility.tsx`; **change** meeting creation/projection/merge, history worker protocol/client/worker, `db/repos/history/live.ts`, settings and meeting-view wiring | Explicit classification and filtering before ranking, including transcript, summary and neighbor retrieval.                                                                                                   |
| Evaluation                | **New** `src/main/diagnostics/relevance/{cases.ts,replay.ts,scoring.ts}` and a thin `scripts/eval/work-meeting.ps1` entry point                                                                                                                                                                                                                                                                                      | Repository-backed case loading, production-builder replay and deterministic scoring. Diagnostics depend on product code, never the reverse. All evaluation SQL belongs in a focused reader under `db/repos/`. |

Allocate migration versions from the implementation branch’s current schema; do not assume the next number.

Keep files below approximately 800 lines. `live-assistance.ts` is already around 725 lines: retain its admission machinery and put new instructions/context policy in the homes above.

## Sequence

1. **essential — Establish evidence and baseline.** Obtain the challenge report. Prepare the independently runnable replay driver and frozen real-data manifest before product implementation dispatch. Record full SHAs, dataset hashes, model settings and missing inputs. Follow the Docket guide before the first item write, claim existing work through `dk`, and leave open-note discussion out of authoritative item bodies until settled.

2. **essential — A1: work-meeting participant mode first. Estimated 1–2 days.**
   - Resolve mode using the existing rule: practice is interview; otherwise explicit Interview choice wins; otherwise a saved resume defaults to interview. An ordinary no-resume meeting defaults to work.
   - Persist the resolved mode. Biography presence is not an intent flag: explicit Interview=false with a resume must work, and a mock interview without biography must remain interview mode.
   - Extract system assembly and branch every interview-specific instruction: missing-biography fallback, smart/points instructions, anchor wording, resume-story selection and initial-answer depth.
   - In work mode, prioritize the explicit request, current exchange and relevant owner context over job background. Offer a supported position with its tradeoff, risk, alternative or unraised question. Do not invent team implementation details, owner commitments or first-person biography.
   - Avoid reflexive agreement. Treat previous assistant suggestions as fallible proposals, not proof of the owner’s position. Change a position when new evidence or the owner’s correction warrants it.
   - Preserve existing classifier admission and **Answer every question**. Other-addressed turns are suppressed by default; the explicit override produces reference help, not speech impersonating the presenter. Open-floor automatic requests may decline. Answer now always returns useful owner-oriented help, including a contribution or clarification when the latest turn is addressed elsewhere.
   - Preserve speculative request equality, occurrence ownership and immutable More detail grounding. No additional classifier call.

3. **essential — A2: reference selection and deck-note separation. Estimated 0.5–1 day of code, plus owner-reviewed context cleanup.**
   - Add `includeReferenceDoc` at Start, resolved from one `referenceDocDefaultOn` setting. Snapshot saved database text once; do not reread files or the job after Start.
   - Both owner alternatives use identical plumbing:

     | Default | Behavior                                            | Cost/tradeoff                                                                                             | Recommendation                           |
     | ------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
     | On      | Document included unless unchecked for this meeting | Retains current coverage and large cached prefix; irrelevant material remains available to bias responses | Supported option; owner decision pending |
     | Off     | Explicit inclusion for relevant meetings            | Smaller irrelevant context; owner must enable it when needed                                              | Recommended                              |

   - This chooses the brief’s permitted per-meeting-toggle approach. Per-request chunk retrieval is unnecessary for this scope.
   - Separate the actual Constellation deck prose from durable Notes/Talking points through a reviewed data edit. Preserve exact removed material in a local owner-controlled archive; use the existing 20,000-character meeting context when those materials apply.
   - Do not auto-classify or rewrite other jobs. Do not append the deck prose to the roughly 56,000-character reference document: the combined material exceeds its 60,000-character limit.
   - Presentation mode was retired on November 4. Do not restore slide tables, navigation or teleprompter behavior.
   - Ship independently of B/C. Compare code behavior on unchanged owner context before attributing gains to the separate data cleanup.

4. **essential — C: content-aware screenshot assistance. Estimated 0.5–1 day.**
   - Start with the owner’s question and visible content. For slides, documents, dashboards and chats, identify the relevant issue and offer a grounded contribution, risk, decision or question—not merely a description.
   - Require code only when visible code/error content and the requested task justify it. An architecture diagram is not automatically a coding exercise.
   - Replace the raw 12,000-character transcript tail with the shared bounded conversation window. Supply a real exchange boundary when available; otherwise label it recent discussion rather than claiming an identified current exchange.
   - Keep standalone Capture and typed-with-screen behavior distinct. Preserve capture tokens, stale-request checks, one explicit image submission, `maxRetries: 0`, and no persisted images.
   - C can ship without B; history is an optional input to its prompt builder once B lands.

5. **essential — B1: bounded conversational requests. Estimated 0.5–1 day.**
   - Read completed same-meeting typed exchanges and typed-with-screen exchanges through the suggestion codec. Exclude standalone Capture, audience, detail, coaching and automatic answers.
   - Load the newest 20 completed pairs in stable `(t_ms, id)` order. Limit model history to 16,000 characters, dropping oldest complete pairs first. Never clip away the current question to retain old history.
   - Include current meeting context and finalized transcript evidence. Prior assistant answers remain fallible context; earlier image pixels are unavailable.
   - Replace the compact speech contract for Ask with concise conversational responses that can explain, compare and expand on request. Retain bounded output, initially the existing capture/detail ceiling.
   - Inject history into plain typed requests and the capture-with-text conversion path. Renderer submits only the new question and optional capture token.
   - Tradeoff: completed exchanges persist; failed/interrupted partial responses remain transient. Existing suggestion retention, deletion, export and merge behavior remains authoritative.

6. **essential — B2: conversation UI. Estimated 1–1.5 days.**
   - Render user questions and assistant responses inside Ask, with pending/error feedback and the composer retained below.
   - Hydrate completed history and merge racing stream events by stored suggestion ID. Keep transient run IDs separate; guard against stale loads and late completion from another meeting.
   - Preserve workspace scroll/drafts, paused requests, keyboard/IME behavior and explicit Ask focus activation. Do not switch workspaces when answers arrive.
   - Use safe full-response rendering; the existing compact renderer otherwise discards conversational prose.
   - Completed history survives overlay recreation and remains readable in the saved meeting. A new meeting starts a separate thread. Show that older exchanges are outside the active context window.

7. **optional — Audience completion item: recommend; reject unconditional “reasoning off.” Estimated 0.25 day.**
   - The provider already disables thinking for short calls where supported. Its documented Opus behavior does not support that override.
   - Keep the selected answer model and raise this lane from 200 to the existing Full 1,200-token ceiling, retaining the one-question instruction and existing timeout.
   - This avoids new model-capability logic outside the provider. Tradeoff: potentially greater cost/latency. Do not claim a universal 200-token solution.

8. **optional — Retrieval specificity item: recommend. Estimated 0.5 day.**
   - Prefer newest meaningful current-turn terms over the first eight tokens of the trailing window.
   - Accept multi-term evidence only with at least two meaningful matches; allow one exact distinctive identifier. Avoid corpus-dependent absolute bm25 thresholds.
   - Preserve worker isolation, 10/25 ms deadlines and frozen evidence. Do not globally change `ftsAnyOf`, which also serves intentional history questions.

9. **essential — Separately sized privacy item: recommend. Estimated 1–2 days.**
   - Add explicit `unknown | work | private` history classification; do not infer privacy from speaker count or title.
   - Default private and unclassified meetings out of automatic/live past-meeting evidence. A setting, default off, permits classified private meetings back in. Unknown legacy meetings require classification before reuse.
   - Filter transcript and summary candidates before ranking and neighbor expansion. Freeze settings with each request and reject stale evidence as today.
   - Preserve classification on filing; merged records take the more restrictive classification.
   - Keep intentional local library search accessible. Label the setting specifically as inclusion in **live assistance**; do not silently redefine all history browsing.
   - Tradeoff: conservative legacy exclusion temporarily reduces retrieval coverage. This is necessary because no current private/1:1 flag exists.

## Tests

Write reproducing tests before each diagnosis-dependent repair, using small fixtures for mechanics and real-data replay for outcome acceptance.

- **A:** Extend `meeting-prompts.test.ts`, prompt/grounding tests, `told-stories.test.ts`, `suggestion-requests.test.ts`, Start-grounding and migration/repository tests. Cover ordinary work, explicit interview without biography, resume-default interview, explicit work with resume and empty-profile mock. Preserve explicit interview assertions.
- **Admission:** Exercise real orchestration for me/room/other, Answer every question, automatic decline, manual non-silence and speculative promotion/discard. A prompt-string assertion alone does not establish admission.
- **Reference:** Test both defaults and overrides, immutable selected text, click-only import, context Apply without rereading the job, and historical More detail.
- **B repository/prompt:** Same-meeting isolation; stable paused ordering; codec distinctions; complete-pair clipping; latest question precedence; escaped history; no image resend.
- **B state/rendering:** Hydration before/after completion, duplicate events, transient-ID collisions, meeting changes, refusal/error draft preservation and full safe rendering of longer answers.
- **C:** Revise `manual-requests.test.ts` and `grounding-contract.test.ts` to remove mandatory replacement-code assumptions. Preserve `capture-requests.test.ts` acquisition, token, cancellation and privacy coverage.
- **Audience:** Verify the selected budget and existing family-specific wire behavior; do not introduce unsupported thinking parameters.
- **Retrieval/privacy:** Test both transcript and summary filtering, neighbors, unknown/private defaults, opt-in, merge restrictions, worker propagation and deadline behavior. Preserve relevant identifier retrieval.

## Verification

The implementer must run the documented commands: `npm run gate`, `npm test`, and `npm run build`. Run disposable migration/native-SQLite checks and packaged verification for schema, worker and IPC changes; browser preview alone does not establish Electron behavior.

Use `npm run dist` when preparing packaged acceptance artifacts. The independent validator does not install them or modify the owner’s live profile.

Run `dk check` before pushing and release the work claim when finished. No builds, tests or outcome measurements were performed during planning.

## Validation

Independent measurement follows `C:\Users\dirty\.claude\agents\validator.md`. Developer measurements do not decide acceptance.

### Meeting-72 relevance and participant behavior

- **Claim:** Work-mode assistance follows the current discussion and produces useful owner contributions with fewer irrelevant AS9 references and reflexive agreement openings.
- **Metric:** Unprompted AS9/writeback percentage; agreement-opening percentage; inappropriate presenter replies; unsupported implementation claims; requested-answer completion count.
- **Method:** Freeze the copied `.tmp/diag2` dataset and a manifest for all 47 requests, IDs 870–916. Include saved system/prompt windows, request kind, source links, timestamps and available finalized evidence. Reconstruct candidate requests through production builders, not by resending unchanged old prompts. Record any unavailable reconstruction input rather than inventing it.
- **Method:** Use one fixed driver against both SHAs, identical model configuration and approved evaluation credentials. Process each replay chronologically; keep histories isolated by run and SHA. Apply the diagnosis’s unprompted-term rubric, including its exact transcript time bounds, and a frozen agreement-opener rubric. Independently inspect contextual false positives and the contrasting cases 875/884, 900/901 and 906/908.
- **Method:** All 47 rows remain in the report. Rows 871, 873 and 902 can receive a controlled **text-only ablation** on both SHAs because images were not retained; label them accordingly. Report the 44 image-independent rows separately. Neither result certifies historical visual understanding.
- **Runs:** Three per SHA, interleaved before/after.
- **Target:** Median unprompted mentions ≤5%; median agreement openings ≤20%. Improvement must exceed the larger before/after spread. No invented presenter implementation in the named cases; all explicit manual requests return usable text. Report suppression separately so silence cannot masquerade as quality.
- **Baseline:** pending. The diagnosis reports **13% unprompted AS9** and **47% agreement openings**; these are historical observations, not a fresh matched replay baseline.

Evaluate A1 with unchanged job data first. Report reference on/off and owner-approved note cleanup separately. Use real meeting-71 requests as the relevant-AS9 control: independent review must find no loss of the requested AS9 substance.

### Ask continuity and privacy

- **Claim:** Ask preserves useful same-meeting conversational context; default live retrieval excludes private/unclassified meetings.
- **Metric:** Follow-up antecedent correctness; recovered completed pairs; cross-meeting contamination count; excluded-source content count.
- **Method:** Replay actual Ask pairs including 896→898 and the owner’s “not about writeback” correction. Inspect generated answers and constructed prompts. On a disposable database copy, identify the private source cited in meeting-72 evidence and classify it private; verify zero transcript, summary or neighbor content by default. Verify opt-in still requires relevance.
- **Runs:** Three per SHA for generated-answer quality; one per SHA for deterministic persistence/isolation/filter checks.
- **Target:** Correct follow-up reference in every sampled chain without invented facts; exact recovery of retained completed pairs; zero cross-meeting or excluded-source content.
- **Baseline:** pending.

### Packaged overlay and real screenshots

- **Validation: post-apply installed-work-meeting-chat-and-screen-before-after**
- **Claim:** The packaged overlay supports usable follow-up conversations and useful interpretation of actual work screenshots.
- **Metric:** Pass/fail for conversation recovery, focus/navigation behavior, meeting isolation, and grounded image-specific contributions.
- **Method:** On Valhalla, an authorized operator prepares before/after packaged builds with separate disposable profiles containing copied owner data. The validator runs identical steps: ask a real meeting question; request clarification and speakable wording; switch workspaces; recreate the overlay; pause and follow up; start another meeting and check isolation. Separately capture the same owner-provided slide, document, dashboard, chat and code screen on each build. Judge factual visual grounding and useful contribution; distinguish proposal from observed fact.
- **Runs:** One per SHA for deterministic UI behavior; three per SHA for generated screenshot responses.
- **Target:** All UI checks pass; each non-code case yields a relevant contribution/risk/question without gratuitous code or invented visible facts; code assistance remains appropriate. No old image is silently resent.
- **Baseline:** pending.

The named exception covers the integrated packaged check only. Replay validation still requires independent comparison before sign-off, and the work remains incomplete until the post-apply report passes. Missing real images or unavailable baseline inputs produce INCONCLUSIVE, not substituted synthetic acceptance.

If the audience item ships, independently replay request 891 three times per SHA; target complete, usable questions without token-limit truncation.

## Docs

- `docs/DECISIONS.md`: record explicit work/interview mode, selected reference default, completed-exchange chat persistence, conservative live-history eligibility and any audience budget change.
- `docs/FEATURES.md`: describe participant assistance, conversational Ask, content-aware screenshots and Start reference selection.
- `docs/ARCHITECTURE.md`: update mode/reference snapshots, Ask history composition and retrieval filtering.
- `docs/GOTCHAS.md`: document bounded chat memory, unavailable historical images, private legacy-history handling and family-dependent thinking controls.
- `STRUCTURE.md`: add enforced homes for extracted prompt policy, Ask history, eligibility and replay diagnostics.
- Preserve the documented retirement of presentation mode. The diagnosis’s “deck notes” are prose in job fields, not an active deck subsystem.

## Open questions / assumptions

- **Reference default — needs owner OK:** recommend off with explicit per-meeting inclusion. Always-on uses the same implementation with the default changed; no rework is required.
- **Challenge evidence:** the orchestrator must supply the challenge report before diagnosis-dependent implementation advances.
- **Context cleanup:** prepare an exact before/after edit and preserved archive for the owner to review. Do not silently replace company scope, Notes or Talking points with generated claims.
- **Chat persistence assumption:** “persisted per meeting, bounded” means completed exchanges remain in existing suggestion storage; loaded conversation/model context is bounded. Persisting failed sends, branching conversations and unlimited active memory are outside this scope.
- **Privacy default:** private and unknown meetings remain excluded from live retrieval unless the specified explicit eligibility/opt-in permits them. The owner may later broaden this; no additional approval is needed to implement the supplied safe default.
- **Delivery:** no output-file path was supplied, and this session’s filesystem is read-only. This response is the complete Markdown spec for the orchestrator’s output file; no file was written.

## Amendments by the lead (2026-12-01, owner rulings relayed by Skippy; override anything above that conflicts)

1. **Reference doc and past-meeting context are BACKGROUND KNOWLEDGE, never the agenda (row 4).** Answers follow the live conversation. The doc/past-meeting material is used only when the conversation touches that area, and then fully. This replaces the "default on/off per-meeting toggle" in A2: the mechanism is background-only framing in the prompt plus RELEVANCE-GATED inclusion (retrieve matching doc sections / past-meeting evidence for the current exchange instead of always injecting the 57k-char doc ahead of notes), with no doc-driven talking points. No owner toggle unless the implementer shows it is required; the per-meeting switch stays only as an escape hatch if retrieval cannot meet the two-sided validation. Deck/talking-point prose in the job's Notes must not steer answers (A2 cleanup stays, owner-reviewed).
2. **Two-sided validation (row 4):** (a) non-writeback stretch of meeting 72: no doc pull (unprompted AS9 <= 5%); (b) a writeback question (meeting 71 control or a constructed one) still gets doc-specific facts (no loss of requested AS9 substance).
3. **Slice D: steering feedback from the Ask chat (row 5).** Ask is two-way: the owner asks for more detail AND gives the assistant feedback ("stop suggesting X", "focus on Y", "be shorter"). Feedback is stored per meeting as a small bounded list of directives (new table or the existing suggestion/meeting-grounding store; main-process only, typed IPC), injected into the system/request context for EVERY later request in the meeting: automatic answers, Answer now, Detail, screenshots and Ask, and shown in the chat so the owner can see/remove an active directive. Optional carry-over to future meetings is an explicit "keep for this job" action, off by default. Interpretation of a feedback message is by the Ask model call (returns a directive) so no brittle parsing; speculative-request equality must include the directive set. Validation: replay a meeting with "stop suggesting X" inserted mid-way; no later answer suggests X.
4. **Privacy default confirmed by Skippy:** private 1:1 meetings are OUT of past-meeting search by default; the owner can opt back in via a setting.
5. **Priority order:** A1 work-meeting participant mode first, then A2 (relevance-gated reference), then D+B (chat with steering), then C (screenshots); audience-budget, retrieval-specificity and privacy items as already sized.
6. **Challenge:** Diagnosis: the diag2 report is evidence-based (counts from stored meeting 72 data); a diagnosis-challenger pass is requested at the start of slice A1 and its outcome gates only the diagnosis-dependent repairs.
