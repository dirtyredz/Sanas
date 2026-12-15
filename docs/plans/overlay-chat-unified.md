## Chosen scope (lead, 2026-12-14; after plan-trimmer)

No Owner-asks row is cut or narrowed. Trimmer proposals that would narrow a row are listed as **needs owner OK** and stay in the plan until the owner rules.

| Item                                                                                                                                                                                                                                                                                                                                      | Decision                                                                                                            | Why                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| S1 mockups                                                                                                                                                                                                                                                                                                                                | **Done in reduced form** (3 two-pane variants, 5 states, `docs/mockups/overlay-2026-12-14/`)                        | Owner picks a variant before S2.                               |
| S2 two-pane shell (no overlay transcript)                                                                                                                                                                                                                                                                                                 | **Kept**, increment 1, starts only after the owner picks a variant                                                  | Rows 1, 2.                                                     |
| S3/S4 chat IPC, thread, steering (120 s expiry, 600-char bound, Clear), one-call dual output, `run-input.ts` extraction, steering-revision check on coaching/Answer-now reuse                                                                                                                                                             | **Kept**, increment 1; main-process work is layout-independent, so it may start in its own worktree before the pick | Rows 4, 7, 8, 9. `run-input` keeps private chat out of the DB. |
| S5 chat Send, thread, steering chip + full-text tooltip + Clear, audience action, notes/pins                                                                                                                                                                                                                                              | **Kept**, increment 1 (text only)                                                                                   | Rows 4, 7, 11.                                                 |
| S8 compact height, a11y, native Windows check, docs, delete dead workspace code                                                                                                                                                                                                                                                           | **Kept**, closes each increment                                                                                     |                                                                |
| S6a image attach + paste                                                                                                                                                                                                                                                                                                                  | **Kept**, increment 2                                                                                               | Rows 3, 5.                                                     |
| S7a whole-screen grab from chat button, then window picker                                                                                                                                                                                                                                                                                | **Kept**, increment 2                                                                                               | Rows 3, 6.                                                     |
| Region capture (preview, crop, geometry move)                                                                                                                                                                                                                                                                                             | **Deferred** to increment 3, still in plan                                                                          | Row 6 names region; large new UI. Dropping needs owner OK.     |
| Documents (TXT, MD, PDF, DOCX), `platform/files` extraction                                                                                                                                                                                                                                                                               | **Deferred** to increment 3; extract helper only if real duplication                                                | Row 10; regression risk in resume/job-import.                  |
| PPTX text extraction + deps                                                                                                                                                                                                                                                                                                               | **Cut; needs owner OK** (slides arrive as image or PDF)                                                             | Row 10 says "slide".                                           |
| Conversational capture recognition ("take a screenshot of...")                                                                                                                                                                                                                                                                            | **Deferred; needs owner OK** to reword row 6 check (toolbar button satisfies capture)                               |                                                                |
| In-DOM drop target; S9 quick prompts; shortcut rework beyond Ctrl+1/Ctrl+2/global compose; context-popover restructure (just move the existing editor); 6,000-char budget tuning and 24-exchange memory (use one 600-char instruction + last 2-4 exchanges); sender-registry and per-sequence reconciliation (monotonic seq + meeting ID) | **Cut**                                                                                                             | No failing evidence; add only after a real failure.            |
| Validation                                                                                                                                                                                                                                                                                                                                | A-C measure increment 1; D measured against the sources shipped (full 7/7 only after increment 3)                   | Avoids a false FAIL.                                           |

Mockup variants are reviewed by the owner; the Validation section's baseline is filled by the validator before the first developer dispatch.

**Owner decisions (2026-12-14 7:52 PM CT, via Skippy):** layout variant 01 "Suggestion first" (toolbar of tools + Grab menu under the composer) is chosen; mockups merged to main as the visual reference. PPTX text extraction (dk-d2653b48) and conversational screenshot recognition (dk-d244a7df) are **deferred, not dropped**: rows 6 and 10 stay in the Owner asks table with those parts marked deferred.

## Owner asks (verbatim)

| #   | Owner's words (verbatim, with source)                                                                                                                                                                    | Slice      | Real-data acceptance check                                                                                                                                  | Status                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1   | “The three pains ultimately I only need to see two the suggestions and the agent chat” — owner, 2026-12-14 7:45 PM CT                                                                                    | S1, S2     | During a real meeting, both panes remain visible at 380×460 with Suggestions above Agent Chat.                                                              | kept                                                          |
| 2   | “get rid of the the transcript all together on the overlay I can see it on the main part” — owner, 7:45 PM                                                                                               | S2         | Speak during a live meeting. Verify transcription in the main window and its absence from every overlay surface, shortcut and menu.                         | kept                                                          |
| 3   | “the agent with all the tools and buttons that I need to supply it more contacts like screen” — owner, 7:45 PM                                                                                           | S1, S5–S7  | Supply actual meeting material using each tool from the chat pane without switching workspaces.                                                             | kept                                                          |
| 4   | “I wanted to be an AI chat session” — owner, 7:25 PM                                                                                                                                                     | S3–S5      | Ask about an actual discussion, then ask a follow-up referring to the previous exchange. Verify conversational continuity.                                  | kept                                                          |
| 5   | “I can give it images” — owner, 7:25 PM                                                                                                                                                                  | S6         | Attach a real local image, then paste a different image. Verify each answer addresses a distinct visible detail.                                            | kept                                                          |
| 6   | “I can have it take screen grabs” — owner, 7:25 PM                                                                                                                                                       | S7         | Request a grab in chat and use whole-screen, window and region capture against actual applications. Confirm only the selected material informs each answer. | kept (part deferred: conversational recognition, dk-d244a7df) |
| 7   | “it can directly influence the suggestions Is Telling Me Above” — owner, 7:25 PM                                                                                                                         | S3, S4     | Change direction using chat during a real conversation. Verify the immediate suggestion and next relevant automatic suggestion reflect the instruction.     | kept                                                          |
| 8   | “hey conversation shifting I need to be more proactive what do I say” — owner, 7:25 PM                                                                                                                   | S4, S5     | Send this message during a real topic transition. Receive a speakable proactive contribution above and an explanation below without another button press.   | kept                                                          |
| 9   | “I want to be able to talk to the ages and see it's responses have it drive the contacts behind the suggestion” — owner, 7:25 PM                                                                         | S3–S5      | Read the agent's reply, follow up, inspect the active instruction, clear it and verify subsequent suggestions follow the live discussion again.             | kept                                                          |
| 10  | “attach image, paste image, take screen grab (whole screen / window / region), and anything else that feeds context (e.g. add note, pin text, attach doc/slide)” — owner revision specification, 7:45 PM | S5–S7      | Use every listed action with an actual meeting note, document, slide and external application. Verify preview, removal, submission and resulting relevance. | kept (part deferred: PPTX text, dk-d2653b48)                  |
| 11  | “a visible steering marker/chip on the suggestions showing the current chat instruction” — owner revision specification, 7:45 PM                                                                         | S1, S4, S5 | Send two different instructions. Verify the chip changes, exposes the full current instruction and clears on demand or expiry.                              | kept                                                          |

The 7:45 PM ruling supersedes the earlier three-pane request. There is no outstanding owner approval for removing the overlay transcript.

## 1. Goal

Replace the overlay rail with one persistent, resizable view containing **Suggestions above Agent Chat**. Sending a message or attachment produces a conversational reply and refreshes the suggestion directly, with visible, temporary steering that also influences subsequent live assistance.

**Felt target.** While the conversation continues, the owner can type a change of direction, see it acknowledged immediately and start reading a useful changed suggestion within a median of three seconds on the configured answer model.

**Diagnosis: none (owner-directed interaction redesign and new assistance capabilities).**

### Comparable products

| Product                                                                                                                                            | Documented behavior                                                                               | Design inference for Sanas                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [Microsoft Teams Copilot](https://support.microsoft.com/en-us/teams/copilot/use-copilot-without-transcribing-or-recording-a-teams-meeting-or-call) | Supports private prompting during meetings, including a meeting-only mode.                        | Keep the conversation private, immediately accessible and scoped to the meeting. |
| [Otter AI Chat](https://help.otter.ai/hc/en-us/articles/15114041061783-Asking-Otter-AI-Chat-questions)                                             | Accepts questions during live meetings and uses earlier questions to inform subsequent responses. | Preserve conversational continuity and make short follow-ups useful.             |
| [Microsoft Teams Facilitator](https://support.microsoft.com/en-us/teams/copilot/facilitator-in-microsoft-teams?nochrome=true)                      | Provides real-time meeting assistance alongside conversational interaction.                       | Keep live assistance visible while the owner interacts with the agent.           |

The shared steering mechanism, simultaneous suggestion refresh and visible instruction chip are Sanas design decisions. The comparisons do not establish that those products implement the same mechanism.

## 2. Placement

### Existing boundaries and corrections

- `docs/plans/overlay-redesign.md` and the November 1 decision describe six workspaces. The current tree has five. The November 4 decision retired presentation mode, deck editing, slide navigation and Ctrl+4. Retain historical slide records and introduce slide attachments as meeting context.
- `OverlaySession` currently subscribes through `useTranscript()`. Replace that subscription with the existing `useMeetingState()`. The main Live page retains its transcript, speaker controls and audio ownership.
- The current divider belongs to the selected-answer preview. Reuse its measurement, dragging, keyboard adjustment and persisted `overlayWhisperRatio` for the permanent split.
- `MeetingPrompts` freezes job grounding at Start. `LiveSession` supplies the rolling 200-final window, shown-answer memory and retrieval scope. Mutable meeting context already has an independent, persisted revision system.
- Manual assistance enters through validated IPC, serialized live controls and `admitManual`. Automatic answers and coaching share `ambient`. Answer now, typed questions, capture, audience and detail share `hotkey`.
- `SuggestionRunner` currently saves `req.userContent` as `promptWindow`. Adding private chat directly to that string would persist it. Separate provider input from replayable grounding before introducing steering.
- The repository's execution contract is `AssistantProvider.complete`. Claude already supports one bounded image, streaming, cancellation, usage reporting and disabled retries for images. Preserve that interface.

### Interaction layout

At **380×460 DIP**, allocate approximately 40 DIP to the draggable header, an optional compact status row, an 8 DIP divider and the remaining height in a 46/54 suggestion/chat split. Respect a valid saved ratio, clamped to usable pane minima.

| Surface      | Contents                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header       | Meeting status, Open Sanas, preferences, ghost control.                                                                                           |
| Suggestions  | Current instruction chip and Clear, answer label, Answer now, independently scrolling answer, history and detail actions.                         |
| Divider      | Pointer drag, keyboard arrows, double-click to reset the split.                                                                                   |
| Agent Chat   | Scrollable owner/agent exchanges, attachment preview, pinned context, composer and context toolbar.                                               |
| Chat toolbar | Direct image, paste and screen controls, plus a labelled context menu for notes, pins, documents, slides, meeting context and audience questions. |

Keep the current **280×230 DIP minimum**. At constrained heights, use single-line chrome, a one-line composer, compact attachment indicators and action overflow menus. Keep both content regions visible and independently scrollable. Collapse warning details behind a persistent labelled indicator when necessary. No expansion action may hide either pane.

### Function destination table

| Existing function                                                     | Destination                                                                                                                                                                                                                     |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answer workspace, streaming card, code and filler rendering           | Persistent Suggestions pane using `SuggestionContent`.                                                                                                                                                                          |
| Previous, next, latest, unread indicator, More detail, Back to source | Suggestions action row, compact overflow at minimum size.                                                                                                                                                                       |
| Typed Ask and attached-screen question                                | Agent Chat composer and thread.                                                                                                                                                                                                 |
| Answer now                                                            | Suggestions header and existing global shortcut.                                                                                                                                                                                |
| Ask the audience                                                      | Chat tools, with the existing finalized-discussion requirement.                                                                                                                                                                 |
| Screen capture and immediate explanation                              | Chat screen menu and existing global capture shortcut.                                                                                                                                                                          |
| Attach, replace and remove screen                                     | Chat attachment preview and actions.                                                                                                                                                                                            |
| Image file, clipboard image, document and slide                       | Chat attachment tools.                                                                                                                                                                                                          |
| Add note and pin selected text                                        | Chat context tools and removable pinned-context indicators.                                                                                                                                                                     |
| Meeting context editing                                               | In-window chat tool popover retaining Apply, Reload, conflict and unsaved-draft behavior.                                                                                                                                       |
| Slide/presentation                                                    | Attach a slide image, PDF or PPTX slide in chat. Historical presentation records stay in the main app.                                                                                                                          |
| Transcript                                                            | Main Live page exclusively. Remove the workspace, shortcut, subscription and overlay transcript styles.                                                                                                                         |
| Preferences, opacity, Answer every question                           | Header preferences popover.                                                                                                                                                                                                     |
| Ghost, movement, resize, passive reveal                               | Existing protected window, header and three resize grips.                                                                                                                                                                       |
| Audio, speaker identity, API, assistance and capture warnings         | Persistent compact status with accessible details and existing main-window handoff.                                                                                                                                             |
| Local shortcuts                                                       | Ctrl+1 focuses Suggestions, Ctrl+2 focuses chat, Ctrl+3 opens capture choices, Ctrl+6 opens meeting context, Ctrl+, opens preferences. Ctrl+4 and Ctrl+5 unbound. Escape closes the current popover first, then releases focus. |
| Global shortcuts                                                      | Preserve configured overlay, compose, capture, Answer now and pause/resume registrations. Compose focuses chat and exits ghost mode.                                                                                            |

### File map

Paths below are relative to the repository root. Grouped filenames share the stated directory. Tests are listed separately in §4.

#### Mockups and renderer

| Path                                                                                                                      | Responsibility and placement                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/plans/mockups/overlay-chat-unified.html`, `overlay-chat-unified.css`                                                | Static visual review artifact, independent of runtime code and paid providers.                                                                                           |
| `src/renderer/src/overlay-app/shell/OverlaySession.tsx`                                                                   | Compose meeting state, chat, suggestion history, capture, context draft and window controllers once.                                                                     |
| `src/renderer/src/overlay-app/shell/OverlayShell.tsx`                                                                     | Permanent two-region layout, status, divider and resize handles. Remove full/preview workspace branching.                                                                |
| `src/renderer/src/overlay-app/shell/{OverlayHeader,OverlayPreferences,OverlayStatus}.tsx`                                 | Compact chrome, current shortcut help and accessible warning overflow.                                                                                                   |
| `src/renderer/src/overlay-app/shell/navigation/{overlay-shortcuts,useOverlayNavigation,useComposerActivation}.ts`         | Focus actions, popover dismissal and existing cold-start compose handshake.                                                                                              |
| `src/renderer/src/lib/overlay-shortcuts.ts`                                                                               | Replace `lib/overlay-workspaces.ts` with the shared shortcut vocabulary used by preferences and `app/settings/sections/HotkeysSection.tsx`. Update that Settings caller. |
| `src/renderer/src/overlay-app/layout/{overlay-split,useOverlaySplit}.ts`                                                  | Permanent split geometry and constrained-height rules. Retain `useSplitDrag` and `useOverlaySettings`.                                                                   |
| `src/main/config/settings.ts`, `src/renderer/src/dev/mock-fixtures.ts`                                                    | Align new-profile divider default with the mockup. Preserve existing saved values.                                                                                       |
| `src/renderer/src/overlay-app/suggestions/{OverlaySuggestions,AnswerActions,SteeringChip}.tsx`                            | One full-function suggestion surface, responsive actions and the current steering disclosure.                                                                            |
| `src/renderer/src/overlay-app/suggestions/useOverlaySuggestions.ts`                                                       | Combine active instruction with selected-card provenance, retaining reading position and visibility acknowledgement.                                                     |
| `src/renderer/src/overlay-app/chat/{AgentChat,ChatThread,ChatTools,AttachmentPreview}.tsx`                                | Separate thread layout, message rendering, tool controls and draft preview.                                                                                              |
| `src/renderer/src/overlay-app/chat/{useMeetingChat,chat-state}.ts`                                                        | Typed subscription, snapshot reconciliation, per-meeting reset and pending/error state.                                                                                  |
| `src/renderer/src/overlay-app/chat/composer/{OverlayComposer.tsx,useOverlayComposer.ts,composer-state.ts}`                | Move the existing workspace composer here. Retain its draft, IME and rejection rules.                                                                                    |
| `src/renderer/src/overlay-app/chat/context/{MeetingContextPopover,ContextTools}.tsx`                                      | Move `workspaces/OverlayContext.tsx` here, reuse the shared meeting-context draft hook, and separate temporary note/pin controls.                                        |
| `src/renderer/src/overlay-app/capture/{CaptureMenu,WindowPicker,RegionPicker}.tsx`, `useCaptureDraft.ts`                  | Protected in-DOM source selection, crop preview and generalized attachment state. Reuse `OverlayCaptureAction.tsx` for immediate capture.                                |
| `src/renderer/src/overlay-app/styles/{overlay-shell,overlay-suggestions,overlay-chat,overlay-capture}.css`, `overlay.css` | Replace `overlay-panels.css`, remove rail/transcript selectors, keep scoped layering and shared tokens.                                                                  |
| `src/renderer/src/lib/suggestions/whisper-history.ts`                                                                     | Carry transient steering revision through streaming, completion and reselection. Preserve selection policy.                                                              |
| `src/renderer/src/dev/{mock-api,mock-live-controls,mock-screen-capture,mock-chat,overlay-scenarios}.ts`                   | Maintain typed browser preview parity and deterministic visual states.                                                                                                   |

Remove `shell/navigation/{OverlayNavigation.tsx,overlay-navigation.ts}`, `workspaces/{WorkspacePanel,OverlayWorkspaces,OverlayTranscript,OverlayCapturePanel}.tsx` and `workspaces/composer/AskWorkspace.tsx` after migrating their remaining functions. Remove obsolete navigation tests and empty directories.

#### Shared contracts, IPC and lifecycle

| Path                                                                                                                          | Responsibility and placement                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/live-controls/{chat,attachments}.ts`                                                                              | New chat commands, bounded snapshots, turn events, steering, attachment metadata and source-selection contracts.                |
| `src/shared/live-controls/{types,capture}.ts`, `src/shared/ipc.ts`                                                            | Extend transient metadata, attachment tokens and channel names. Preserve existing manual request variants.                      |
| `src/preload/index.ts`                                                                                                        | Expose typed chat and attachment operations and unsubscribe functions.                                                          |
| `src/main/ipc/live-controls/{chat,chat-validation}.ts`                                                                        | Validate every chat operation, sender, meeting ID, text bounds and tokens before delegation.                                    |
| `src/main/ipc/screen-capture/{screen-capture,screen-capture-validation}.ts`                                                   | Validate attachment acquisition, selection, crop and discard requests.                                                          |
| `src/main/ipc/index.ts`                                                                                                       | Register the new handler group only.                                                                                            |
| `src/main/windows/overlay-window.ts`                                                                                          | Expose overlay sender identity and targeted delivery. Preserve content protection, passive reveal and compose readiness.        |
| `src/main/services/meetings/{index,live-controls}.ts`                                                                         | Wire the chat facade and explicit meeting teardown. Keep admission and state mutation serialized.                               |
| `src/main/services/meetings/assist/live-session.ts`                                                                           | Own one chat session alongside the existing prompt, coverage and shown-answer state. Delegate chat policy to dedicated modules. |
| `src/main/services/meetings/assist/chat/{meeting-chat,steering,chat-requests}.ts`                                             | Separate thread lifetime, bounded steering policy and admission-to-completion coordination.                                     |
| `src/main/services/meetings/assist/manual/{manual-requests,capture-feature,capture-requests,capture-ports,capture-drafts}.ts` | Reuse requested admission, main-owned drafts and capture lifecycle. Extract attachment handling from screen-only assumptions.   |

#### Generation, grounding and capture

| Path                                                                                                | Responsibility and placement                                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/services/assistant/live-controls/{chat-prompts,steering-prompts}.ts`                      | Conversational output contract and bounded, trust-labelled steering blocks.                                                                                                |
| `src/main/services/assistant/contracts/chat-response.ts`                                            | Incrementally separate the compact suggestion and conversational response, including malformed and partial responses.                                                      |
| `src/main/services/meetings/assist/suggestion/{suggestion-requests,suggestion-runner}.ts`           | Snapshot steering, compare speculation inputs, route provider output and retain replay-safe grounding.                                                                     |
| `src/main/services/meetings/assist/suggestion/run-input.ts`                                         | Extract provider-input assembly and replayable prompt selection from the runner.                                                                                           |
| `src/main/services/meetings/assist/manual/answer-now.ts`, `suggestion/answers/answer-coverage.ts`   | Prevent Answer now from reselecting a card produced under a different steering revision.                                                                                   |
| `src/main/services/meetings/assist/coach/coach-coordinator.ts`                                      | Check steering freshness at asynchronous dispatch and buffered publication.                                                                                                |
| `src/main/services/screen-capture/{index,desktop,encode}.ts`                                        | Retain whole-display capture and common image encoding.                                                                                                                    |
| `src/main/services/screen-capture/{window-sources,region-capture,image-input,geometry}.ts`          | Separate window discovery, selected-region acquisition, local/clipboard image normalization and rectangle mapping.                                                         |
| `src/main/diagnostics/rehearsal/screens/fixture-display.ts`                                         | Import the extracted geometry helper. Move `screens/geometry.ts` and its test into the production capture home to avoid duplicate coordinate math.                         |
| `src/main/services/meetings/assist/chat/attachments/{attachment-input,document-text,slide-text}.ts` | Coordinate attachment intake, bounded document text and slide selection/extraction.                                                                                        |
| `src/main/services/platform/files/{read-bounded,extract-text}.ts`                                   | Extract reusable bounded reading and PDF/DOCX parsing from `services/jobs/resume/`. Keep resume-specific errors and validation at the resume boundary.                     |
| `src/main/services/jobs/{resume/import-file,reference-doc/import-file}.ts`                          | Update existing consumers of the extracted file helpers. Preserve the library-only reference-document import restriction.                                                  |
| `package.json`, `package-lock.json`                                                                 | Declare direct dependencies for PPTX ZIP/XML parsing after reviewing the already resolved `jszip` and `@xmldom/xmldom` packages. Avoid relying on transitive dependencies. |

Keep `automatic/live-assistance.ts` at its existing coordination boundary. It is already approximately 740 lines. Extend through its injected snapshot and existing manual/coach hooks. If additional coordination would cross 800 lines, extract the Answer now host wiring into `assist/manual/answer-now-host.ts` before proceeding.

### Steering and generation contract

**Meeting ownership**

Main owns a bounded chat thread, pending turn, active steering, pins and attachment drafts. Renderers receive display projections through typed IPC. Send chat updates only to the authorized overlay. Use meeting ID, monotonic event sequence, turn ID and steering revision to reject stale events and reconcile a subscribe-before-fetch snapshot.

Keep the latest 24 completed exchanges in memory. Preserve them across hiding, ghost mode, pause/resume and overlay recreation during the same meeting. Clear on Stop, failed Start and new meeting. Drop unsent attachment drafts when their owning renderer disappears.

**Persistence decision**

Superseded 2026-12-15 (docs/DECISIONS.md "Agent Chat messages are kept with the meeting"): the owner's messages and the agent's settled replies are stored as text with the meeting (schema v18) and appear in the Markdown export. Still ephemeral and never persisted or exported: pins, steering state and blocks, the private text of a question sent with an attached screen, attachment contents and thumbnails (an attachment is kept as source and label only). No localStorage or persisted attachment path.

Continue storing completed suggestion text and existing replay-safe grounding. The resulting suggestion can naturally reflect information supplied in chat. Disclose this distinction in the UI. Exclude private input from `requestText`, `promptWindow`, logs, diagnostics, summaries, exports and search. Preserve the existing capture storage codec for screen-derived answers.

More detail replays the saved answer and its original durable grounding. Mark temporary context as unavailable for replay and request reattachment if needed. The tradeoff is reduced detail fidelity for ephemeral material.

**Steering policy**

| Input                         | Lifetime and budget                                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current owner message         | Existing 4,000-character maximum. Used in full for the current request.                                                                                                         |
| Active instruction            | Latest accepted owner direction, bounded to 600 characters for subsequent requests, expires after 120 seconds of elapsed time or replacement. Show the bounded text and expiry. |
| Recent conversational context | Up to four recent exchanges, newest first for budget selection, 3,000 characters total. Preserve chronological order in prompts.                                                |
| Notes and pins                | Explicit owner action, removable individually, 2,000 characters combined, meeting lifetime.                                                                                     |
| Attachment-derived context    | Bounded factual description from the successful response, up to 600 characters, same expiry as the associated instruction. Never automatically resend image bytes.              |
| Combined continuing steering  | Maximum 6,000 characters, approximately 1,500 English tokens. Trim oldest conversation first. Keep owner direction and pins ahead of generated descriptions.                    |

The character budget is deterministic. The token figure is an estimate. Never silently truncate submitted instructions or imported documents. Offer selection or shortening when they exceed their intake limit.

The chip displays the current instruction and any pin count. Clear removes the active direction, its derived attachment context and previous conversational steering influence while retaining readable thread history. Pins have their own remove/clear actions. Expiry and Clear advance the revision immediately. No older instruction may reactivate.

**One submission, two results**

Use one requested `AssistantProvider` completion per accepted chat turn. Request a compact speakable suggestion first, a reserved line separator, then a distinct conversational answer. The latter can explain the reasoning, answer the owner's question and describe relevant attachment details.

Reuse the configured full-answer model, 60-second requested deadline and existing capture-sized ceiling of 2,400 output tokens. Disable automatic retries for this framed stream. The parser must handle separators split across deltas, prevent protocol text reaching either view and validate the completed response.

Stream suggestion text through the existing `SuggestionRunner` publication and history path. Stream the conversational portion through meeting-chat events. Persist only the validated suggestion. A missing or malformed section produces explicit partial/failure feedback, with no fabricated agent reply and no automatic second provider call.

This trades a small parsing contract for immediate suggestion delivery, one image transmission and one generation charge.

**Admission and refresh**

- Chat Send always requests a fresh suggestion, including short follow-ups. It needs no finalized speech and works during pause.
- Reuse the requested lane, API-key check, same-job evidence retrieval and manual coaching cancellation. Do not run chat through automatic classification, cooldown or Answer now's occurrence reuse.
- During the bounded retrieval wait, reserve the requested slot consistently across chat, typed Ask, Answer now, capture, detail and audience. Recheck meeting, slot and draft identity before dispatch. A losing request receives actionable feedback.
- Publish the instruction and consume the draft only after admission succeeds. Rejection keeps text and valid attachments.
- Snapshot the new revision for the immediate request. Subsequent automatic answers, Answer now, audience questions, captures and coaching receive the bounded steering block. Classifiers, STT, summaries, mock interviewer prompts and historical detail remain independent.
- Preserve frozen system grounding, meeting-context precedence, work/interview rules, identifier-gated source retrieval and the unchanged compact suggestion contract. Treat prior agent messages, documents and image text as fallible source material. Only owner instructions can direct behavior.
- Include steering revision and actual provider input in speculative matching. Cancel stale buffered coaching. Already visible answers may finish with their original provenance. A new requested card selects immediately. Ambient arrivals preserve deliberate history reading.
- Answer now may reuse an existing occurrence only if its steering revision also matches. Preserve the existing ten-second completed-answer reuse rule.

### Attachment and capture contract

Use one replaceable main-owned attachment draft per meeting, retaining the existing token lifecycle. The renderer receives bounded preview metadata. Attachments can be sent with a message or independently using an explicit default analysis request.

- **Image** — PNG/JPEG file attachment and explicit clipboard paste, including Ctrl+V when the clipboard contains an image. Preserve ordinary text paste. Reject invalid or oversized inputs before expensive decoding. Reuse actual-pixel validation and encoding limits of 1,568 px long edge, 1.15 MP and 2 MiB. Preserve 320 px/96 KiB preview limits.
- **Document** — Local TXT, Markdown, PDF and DOCX. Extract plain text in main, maximum 5 MiB source and 12,000 selected characters. Provide an excerpt selection when necessary.
- **Slide** — Accept slide images, PDF pages or selected PPTX slide text. Parse slide order through presentation relationships, reject external resources and enforce bounded decompression. Offer image attachment or capture when visual material has no usable text.
- **File selection** — Provide a protected in-DOM drop target and an explicit Browse action through main's file picker. Warn that the operating-system picker can appear in a screen share before opening it. Never accept arbitrary renderer-supplied paths.
- **Whole screen** — Preserve the existing overlay-display default, cursor fallback when no overlay exists, display-ID matching and direct capture shortcut. Offer explicit display selection in chat.
- **Window** — Obtain a bounded list of available windows in main, issue short-lived opaque selection tokens, exclude Sanas windows and capture the exact selected source. A disappeared source fails visibly.
- **Region** — Acquire a single temporary display frame, show its scaled preview inside the protected overlay and let the owner drag or keyboard-adjust a crop. Map the preview rectangle to actual captured pixels, crop in main, encode the crop and immediately discard the full frame. Never send the full frame on crop failure.
- **Conversational capture** — Recognize an explicit capture request such as “take a screenshot of this window” and present the relevant confirmation/selection action in the thread. No autonomous or continuous capture. Confirmation stages the selected image with the original request for submission.

Keep acquisition outside the lifecycle queue, retain the five-second capture deadline, and re-enter serialized admission after acquisition. Failed replacement preserves the old draft. Expired tokens never degrade into text-only sends. Retain unconditional capture protection, including on failures.

## 3. Sequence

Every slice runs `npm run gate` and the listed targeted Vitest command. The mockup leads the visual Astra lane.

| Slice | Scope         | Work and affected callers                                                                                                                                                                                                                                                                                                              | Fast gate                                                                                                                                                                                                |
| ----- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1    | **essential** | Produce static HTML/CSS mockups first. Show default, minimum and enlarged layouts, a populated chat, active steering, attachment preview, capture choices, history, warnings and ghost state. Include a proportional split comparison. Present to the owner before runtime UI implementation.                                          | `npm test -- src/renderer/src/overlay-app`                                                                                                                                                               |
| S2    | **essential** | Replace the rail with the permanent split. Move the existing composer and context editor into their new homes while retaining existing typed submission. Update `OverlaySession`, `OverlayShell`, shortcut callers, Settings, preferences, styles and browser scenarios together. Remove the overlay transcript subscription and view. | `npm test -- src/renderer/src/overlay-app src/renderer/src/lib/suggestions src/renderer/src/lib/meeting src/renderer/src/app/settings src/main/config`                                                   |
| S3    | **essential** | Add validated chat contracts, targeted IPC, meeting-scoped thread and steering state. Extract provider-only input assembly from suggestion persistence. Wire `LiveSession`, lifecycle teardown, live controls, preload and mock API. Keep the legacy manual path operational for existing callers.                                     | `npm test -- src/main/ipc/live-controls src/main/services/meetings/assist src/main/windows src/shared/live-controls`                                                                                     |
| S4    | **essential** | Implement one-call dual output and chat admission. Connect `admitManual`, runner, prompt builders, coverage reuse, coaching freshness and speculative matching. Preserve existing rehearsal typed and capture callers, detail replay and history conventions.                                                                          | `npm test -- src/main/services/assistant src/main/services/meetings/assist src/main/diagnostics/rehearsal src/renderer/src/lib/suggestions`                                                              |
| S5    | **essential** | Switch the moved composer to chat Send. Add thread reconciliation, steering chip, Clear, notes, pins, context popover, audience action and conversational capture affordance. Keep requested-card selection and passive focus behavior.                                                                                                | `npm test -- src/renderer/src/overlay-app src/renderer/src/lib/suggestions src/main/ipc/live-controls src/main/services/meetings/assist/chat`                                                            |
| S6    | **essential** | Generalize the single-draft store. Add image file and clipboard input, document and slide selection, preview, replacement and removal. Extract common file helpers and update both existing job import callers. Preserve the original direct-capture path.                                                                             | `npm test -- src/main/services/platform/files src/main/services/jobs src/main/ipc/jobs src/main/services/meetings/assist src/main/services/screen-capture src/renderer/src/overlay-app`                  |
| S7    | **essential** | Add explicit display, window and region selection and chat-triggered capture confirmation. Move shared geometry out of rehearsal and update `fixture-display.ts`. Retain keyboard capture, protected popovers, token validation and stale-result rejection.                                                                            | `npm test -- src/main/services/screen-capture src/main/ipc/screen-capture src/main/services/meetings/assist/manual src/main/diagnostics/rehearsal/screens src/main/windows src/renderer/src/overlay-app` |
| S8    | **essential** | Complete compact-height behavior, accessibility, native Windows verification, documentation and regression cleanup. Remove obsolete workspace code and references.                                                                                                                                                                     | `npm test -- src/renderer/src/overlay-app src/renderer/src/lib/suggestions src/main/services/meetings/assist src/main/ipc src/main/windows src/main/services/platform/hotkeys`                           |
| S9    | **optional**  | Add owner-selectable quick prompts such as “Be more proactive” and “Make it shorter” using the same chat submission path. No separate steering mechanism.                                                                                                                                                                              | `npm test -- src/renderer/src/overlay-app src/main/services/meetings/assist/chat`                                                                                                                        |

## 4. Tests

Use deterministic unit fixtures to establish implementation behavior. Owner acceptance and comparative validation require real meeting and attachment data.

| Test location                                                                                                                                                                    | Coverage                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/renderer/src/overlay-app/shell/{OverlayShell,OverlayStatus}.test.tsx`                                                                                                       | Exactly two labelled panes, simultaneous visibility, absence of rail/transcript, persistent indicators, usable warning details and compact actions.                 |
| `src/renderer/src/overlay-app/layout/overlay-split.test.ts`                                                                                                                      | Default and saved ratios, minimum geometry, warning-height changes, keyboard resizing, reset and nonnegative tracks.                                                |
| `src/renderer/src/overlay-app/shell/navigation/{overlay-shortcuts,useComposerActivation}.test.ts`                                                                                | Focus destinations, retired shortcuts, Escape ordering, IME handling, cold-start activation and no unsolicited focus.                                               |
| `src/renderer/src/overlay-app/chat/{chat-state.test.ts,ChatThread.test.tsx,ChatTools.test.tsx}`, `chat/composer/composer-state.test.ts`                                          | Ordered deltas, duplicate and stale events, follow-ups, unresolved admission, retained drafts, meeting reset, safe rendering and independent scroll.                |
| `src/renderer/src/overlay-app/suggestions/SteeringChip.test.tsx`, `src/renderer/src/lib/suggestions/whisper-history.test.ts`                                                     | Instruction visibility, provenance, replacement, expiry, Clear, history selection and ambient arrivals.                                                             |
| `src/renderer/src/overlay-app/{no-native-popups,overlay-csp}.test.ts`                                                                                                            | Extend coverage to all new controls and picker surfaces. Keep remote images and native overlay popups prohibited.                                                   |
| `src/main/ipc/live-controls/chat-validation.test.ts`, `src/main/ipc/screen-capture/screen-capture-validation.test.ts`                                                            | Unauthorized senders, malformed commands, stale tokens, unsupported file types, nonfinite coordinates, oversized data and wrong meetings.                           |
| `src/main/services/meetings/assist/chat/{meeting-chat,steering,chat-requests}.test.ts`                                                                                           | Thread and budget limits, elapsed-time expiry, pins, clear semantics, sender recreation, lifecycle teardown, rejection and racing requests.                         |
| `src/main/services/assistant/contracts/chat-response.test.ts`, `src/main/services/assistant/live-controls/{chat-prompts,steering-prompts}.test.ts`                               | Every separator boundary, malformed/partial output, no protocol leakage, bounded context, untrusted attachment text and work/interview grounding.                   |
| `src/main/services/meetings/assist/{live-session,live-session-typed}.test.ts`, `manual/{manual-requests,answer-now,capture-requests}.test.ts`                                    | Existing typed, paused, no-speech, evidence retrieval, simultaneous capture, requested-lane ownership and answer reuse behavior.                                    |
| `src/main/services/meetings/assist/suggestion/{suggestion-runner,suggestion-requests,run-input}.test.ts`, `suggestion/answers/{answer-coverage,answer-races}.test.ts`            | Exactly one completion, correct event routing, stored answer only, replay-safe prompts, hold/release, stale ownership, error and timeout settlement.                |
| `src/main/services/meetings/assist/automatic/live-assistance-speculation.test.ts`, `coach/coach-coordinator.test.ts`                                                             | Steering changes during classification, retrieval and buffered coaching prevent stale publication.                                                                  |
| `src/main/services/screen-capture/{desktop,encode,geometry,window-sources,region-capture,image-input}.test.ts`                                                                   | Exact source identity, negative monitor coordinates, mixed scaling, crop boundaries, disconnected displays, empty capture, input-size limits and one-shot encoding. |
| `src/main/services/meetings/assist/chat/attachments/{attachment-input,document-text,slide-text}.test.ts`, `src/main/services/platform/files/{read-bounded,extract-text}.test.ts` | Bounded parsing, malformed documents, slide order and selection, archive limits, cancellation and no retained paths or binary data.                                 |
| `src/renderer/src/overlay-app/capture/{useCaptureDraft.test.ts,RegionPicker.test.tsx}`                                                                                           | Preview, cancellation, remove/replace, failed replacement, keyboard crop and retained valid attachment after admission refusal.                                     |
| `src/main/config/settings.test.ts`, `src/main/windows/overlay-window.test.ts`, `src/main/ipc/shell/windows.test.ts`                                                              | Updated new-profile default, saved ratio compatibility, authorized delivery, passive reveal, ghost exit, unconditional protection and resize behavior.              |

Retain existing provider, rehearsal, resume, reference-document, suggestion-rendering and main Live transcript suites. Move geometry and composer tests with their production modules. Mock Electron at the existing test seam.

## 5. Verification

The implementer runs the individual slice gates, then the completed integration gate:

```text
npm run gate
npm test -- src/renderer/src/overlay-app src/renderer/src/lib/suggestions src/renderer/src/lib/meeting src/renderer/src/app/settings
npm test -- src/main/services/meetings/assist src/main/services/assistant src/main/services/screen-capture src/main/services/platform/files
npm test -- src/main/ipc src/main/windows src/main/config src/main/services/jobs src/main/diagnostics/rehearsal
npm run build
```

Run targeted Prettier checks against changed files. Follow the repository's Docket workflow and run `dk check` before pushing.

**Visual preview**

Run `npm run dev:web` and inspect `overlay.html?scenario=<name>`. Extend the existing deterministic scenarios with chat-active, steering-active, attachment-ready, capture-picker, context-conflict and compact-warning states. These previews establish layout behavior only.

**Native Windows checks**

Run `npm run dev` from a real terminal. For noninteractive verification, build first and launch `./node_modules/electron/dist/electron.exe out/main/index.js` with an isolated absolute `--dev-user-data` path. Rebuild the native SQLite module with `npm run rebuild` if required by the Electron ABI.

Verify the following in Electron:

1. Default, minimum and enlarged windows at 100%, 125% and 150% display scaling. Both panes and the composer remain usable with warnings, attachments and long code.
2. Divider drag, arrow keys, reset, saved ratio and all three native resize grips.
3. Open Sanas preserves ongoing audio capture. Transcription remains exclusively in the main app.
4. Global compose focuses chat from cold start and ghost mode. Passive answers, incoming speech and capture status never steal focus.
5. The overlay and its in-window menus remain excluded from an actual screen share. Check the separately disclosed operating-system file picker behavior.
6. Whole-screen, window and region grabs on multiple monitors, including negative coordinates, a disappearing source and a protected or unreadable window.
7. Chat during pause and before the first final, concurrent Answer now, context Apply, More detail, history navigation, Stop and immediate next meeting.
8. Inspect disposable local storage, exports and redacted logs for a distinctive private chat phrase and attachment metadata. Confirm that stored chat is text only (messages, replies, attachment source and label) and that pins, steering, private attached-question text, image bytes and document contents were not independently persisted.

Use CDP `Page.captureScreenshot` against the overlay target for visual evidence. Operating-system screenshots cannot reliably show a capture-protected overlay.

## Validation

**Post-apply check (Skippy ruling 2026-12-14):** outcomes B, C and the real-meeting part of A are only measurable on the installed app with the owner's real keys and a real meeting. Integrated check: `scripts/validation/overlay-steering.ps1` (dry-run default) run against the INSTALLED app by the owner once in a real meeting; the validator closes the plan on that result. Increment-1 compare report (layout of A measured, B/C offline evidence): `docs/validation/overlay-chat-increment1-compare.md`. Validation: post-apply overlay-steering.ps1.

Independent `validator` agent only, following `agents/validator.md` in the orchestrator environment. Capture the pre-change baseline before developer dispatch. Do not substitute browser fixtures, scripted providers or rehearsal-produced meeting data for these checks.

### A. Two-pane usability

- Claim: The owner can read suggestions and converse with the agent without leaving either pane.
- Metric: Visible primary panes, overlay transcript surfaces, workspace switches and unreachable required actions, counted per workflow.
- Method: On Windows Electron, use `npm run build` and launch the built application with an isolated profile. Start an authorized real meeting using the owner's normal job configuration. Inspect the overlay at 380×460 and 280×230 DIP. Send a question, inspect a reply, navigate suggestions, attach context and return to typing. Capture the overlay through CDP and inspect keyboard accessibility.
- Runs: 1 deterministic workflow per SHA at each size.
- Target: Exactly two visible primary panes, zero transcript surfaces, zero workspace switches and zero unreachable required actions.
- Baseline: 2ca19be: panes 1 (Answer) / 2 (other workspaces); overlay transcript surfaces 1; workspace switches 3 (5 with Context text); unreachable required actions 0 by code at 380x460 and 280x230. Method: static inspection (no app launch; clipping unverified). Validator, 2026-12-14.

### B. Steering responsiveness

- Claim: A conversational change of direction produces a useful suggestion quickly enough to say during the ongoing discussion.
- Metric: Median elapsed milliseconds from Enter to the first readable changed suggestion, plus successful paired agent replies per submission.
- Method: Use the same Windows machine, configured answer model, network and authorized real meeting material on both SHAs. Replay an owner-recorded conversation through actual audio capture and production STT, or use matched live discussion segments. At a genuine topic transition send “hey conversation shifting I need to be more proactive what do I say”. Measure Enter and the first readable newly selected card using renderer timestamps and frame-aligned CDP observation. Check the suggestion proposes a concrete proactive contribution relevant to the discussion. On the old SHA, use the corresponding typed Ask workflow. Record missing chat capability explicitly.
- Runs: 3 per SHA after one warm-up, with independent meeting state.
- Target: Median first readable suggestion ≤3,000 ms, local pending acknowledgement ≤150 ms, and three of three submissions produce both a relevant suggestion and a distinct agent reply without a second action.
- Baseline: 2ca19be: capability absent (no steering chat; typed Ask is the only comparable path); no timing measured. Validator, 2026-12-14.

### C. Continuing steering and expiry

- Claim: The current chat instruction influences subsequent assistance and can be removed without ending the meeting.
- Metric: Correct instruction disclosure, relevant immediate and subsequent suggestions, and stale-direction carryover count.
- Method: Use a real client discussion containing an unresolved decision. Ask the agent to prioritize an actual identified risk. Continue the discussion through another eligible question, change direction, clear it, then repeat with expiry after 120 seconds. Inspect the chip and resulting advice throughout. Start a second meeting and inspect its initial state.
- Runs: 3 per SHA.
- Target: All supported instruction changes are visible and reflected in the relevant advice. Zero stale active instructions after Clear, expiry or meeting change.
- Baseline: 2ca19be: capability absent (no steering state, chip, Clear or expiry; stale-carryover n/a). Validator, 2026-12-14.

### D. Attachment fidelity and privacy

- Claim: The owner can supply real visual and document context from chat while keeping capture explicit and temporary.
- Metric: Successful context sources out of seven, unintended captures, unintended provider image transmissions and independently persisted private inputs.
- Method: Use an authorized real PNG/JPEG, clipboard image, document, presentation slide, whole display, application window and selected region. Choose material with distinguishable details. Ask about each detail, verify the preview and answer, cancel one selection, then Stop. Inspect actual provider attempt counts through content-free diagnostics, disposable database records, logs and exports. Observe the overlay from a separate screen-share participant.
- Runs: 1 complete deterministic workflow per SHA.
- Target: Seven of seven sources usable, zero unintended captures, at most one image transmission per accepted image action, zero retained raw private inputs and no visible overlay content on the shared display.
- Baseline: 2ca19be: capability absent from chat; the Ask composer offers 1 of 7 source types (whole display); privacy counts not measured. Validator, 2026-12-14.

## 6. Docs

| Path                             | Update                                                                                                                                                                                                                           |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/DECISIONS.md`              | Record the December 14 two-pane ruling, ephemeral chat, steering expiry, single-call dual output, replay limitations and expanded explicit capture choices. Supersede the rail decision while retaining presentation retirement. |
| `docs/FEATURES.md`               | Describe agent chat, context tools, temporary steering, shortcut destinations, minimum-size behavior and saved-suggestion privacy distinction.                                                                                   |
| `docs/GOTCHAS.md`                | Replace inactive-workspace guidance with permanent split rules, framing failures, sender isolation, private prompt persistence risks, protected pickers, crop coordinates and draft races.                                       |
| `STRUCTURE.md`                   | Update `## Layout` for chat, steering, attachment intake, shared file parsing, capture geometry and renderer homes. Remove retired workspace entries and correct transcript ownership.                                           |
| `docs/ARCHITECTURE.md`           | Replace the rail flow with chat admission, per-meeting state, provider-only context, dual publication, steering-aware freshness and attachment lifecycle diagrams. Preserve the existing grounding and history boundaries.       |
| `docs/plans/overlay-redesign.md` | Add a historical supersession notice pointing to the unified overlay plan. Preserve the earlier decision record.                                                                                                                 |

## 7. Open questions / assumptions

| Owner consideration                                                            | Planned assumption                                                                                                               |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Should ordinary chat survive Stop?                                             | No. Keep the conversation and temporary context in meeting memory. Retain completed suggestions under existing history behavior. |
| How long should an instruction remain active?                                  | Two minutes of elapsed time, replaceable immediately, with explicit pins for longer-lived context.                               |
| Should taking a screenshot be fully automatic when requested conversationally? | Require explicit source confirmation in chat. Preserve the existing direct capture shortcut as an already explicit action.       |

**Visual assumption.** Start with the approximately 46/54 split and direct toolbar controls. The S1 mockup is the owner review point for density and hierarchy.

**Delivery constraint.** The intended destination is `docs/plans/overlay-chat-unified.md`. The workspace is read-only and that file was empty when inspected, so this response contains the complete unsaved spec. Docket also reported `DOCKET_NOT_A_REPO` for this workspace. No item was claimed or modified, and no code, mockup, build or test was executed.
