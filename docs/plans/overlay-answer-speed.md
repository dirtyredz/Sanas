## Owner asks (verbatim)

| #   | Owner's words (verbatim, with source)                                                                                                                                                                                                 | Slice | Real-data acceptance check                                                                                                                                           | Status |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | 2026-12-15 10:27 AM CT: "plan the fix needed for the overlay answers" (after the owner asked "have sanas lead review the meeting and its effeciency i left a note in the chat").                                                      | A–F   | Compare installed-app response times, spend and answer quality against meeting 83 and matched real-meeting replays.                                                  | kept   |
| 2   | Standing product intent from earlier today: suggestions must be whisper-quiet, proactive and readable in time to say during the ongoing discussion (steering ask: "conversation shifting I need to be more proactive what do I say"). | B–F   | At genuine changes of direction, time the first readable suggestion and have the owner judge whether it offers a useful contribution while the moment is still open. | kept   |

**Needs owner OK before shipping the effort change.** `docs/DECISIONS.md:122–137` explicitly preserves Full's Opus model, 1,200-token budget and medium effort. The proposed low-effort comparison is an experiment until the owner accepts its measured quality tradeoff. Both owner asks remain intact.

## Chosen scope

Written by the project lead after plan-trimmer (2026-12-15). Build ONLY what is marked kept. Deferred items are filed in Docket.

| Item                                                                                                                                                                                                                                                                                    | Decision                                                                                                                                                                                                                                                    | Why                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A-lite: freeze the meeting-83 baseline (reconcile 6.7 s vs 6.153 s); tie each Enter to its own `data-answer-id` in the steering probe; add request-kind and stage timing to the existing `latency.ts` records and stop overwriting (`latency.ts:291-300`) the earlier usage observation | **kept**                                                                                                                                                                                                                                                    | Without per-answer Enter-to-first-readable correlation the acceptance cannot be measured.                                                                                                                                                                                                                                                                            |
| A full: `answer-cost.mjs` offline pricing, classifier dedup, per-attempt usage through cancellation, suppression-reason diagnostics                                                                                                                                                     | **deferred** (Docket)                                                                                                                                                                                                                                       | Only needed to price discards, which slice D addresses; a tokens-times-rate sheet in the validation report suffices.                                                                                                                                                                                                                                                 |
| B: initial live answers (Agent Chat, Answer now, Full automatic) at effort low on the configured answer model, built as a candidate SHA only, no toggle, no saved-setting change; confirm which profile the installed app runs (settings.ts:17-24 vs the review's Full)                 | **kept, OWNER APPROVED 2026-12-15 ~10:42 AM CT** ("Build B (low effort on live answers, measured quality tradeoff is OK)")                                                                                                                                  | Primary lever (about 5 s of pre-text thinking at medium). docs/DECISIONS.md:122-137 preserves Full/medium: shipping B changes a default, so it ships only after the owner accepts the measured quality tradeoff. A new live-answer-policy.ts only if two or more call sites share it; otherwise a one-value change in manual-requests.ts and suggestion-requests.ts. |
| C: early speakable headline in the chat single completion                                                                                                                                                                                                                               | **kept, CONDITIONAL** (owner approved building conditional C)                                                                                                                                                                                               | Build only if the chat median first-text-to-readable gap is still over about 2 s after B (evidence: 1.67 s median gap).                                                                                                                                                                                                                                              |
| D: verdict-first gate before Full generation                                                                                                                                                                                                                                            | **deferred** (Docket dk-647005a8)                                                                                                                                                                                                                           | It adds about 0.5 s to accepted Full answers (works against the 2 s goal); a cost lever. Revisit when B is measured and cost is judged. Row 1 keeps its cost wording.                                                                                                                                                                                                |
| E: ambient freshness and headline-overlap suppression                                                                                                                                                                                                                                   | **deferred, OWNER OK RECORDED 2026-12-15 ("Defer ambient-card freshness")** (dk-1c55e65c)                                                                                                                                                                   | Largest slice, touches live-assistance.ts (747 lines), thresholds untuned from three cards, may slow first words. The plan maps owner row 2 (quiet delivery) to it, so deferral needs the owner's OK.                                                                                                                                                                |
| F1: job-7 STT glossary seeding + speaker naming                                                                                                                                                                                                                                         | **KEPT, owner asked for it now 2026-12-15 ("include the CBC name glossary + speaker naming now")** (dk-9d976287, dk-ec258e94)                                                                                                                               | Owner-data step through the checked-in `scripts/owner/seed-job7-glossary.ps1` (show by default; `-Apply` only with Sanas closed) plus Live rename-only speaker naming, no new feature slice. The plan maps owner row 1 to it.                                                                                                                                        |
| F2: probe correlation by answer id                                                                                                                                                                                                                                                      | **kept** (folded into A-lite)                                                                                                                                                                                                                               | Required to measure.                                                                                                                                                                                                                                                                                                                                                 |
| G: derived STT hints                                                                                                                                                                                                                                                                    | **cut**                                                                                                                                                                                                                                                     | Optional, gated on F1.                                                                                                                                                                                                                                                                                                                                               |
| Validation                                                                                                                                                                                                                                                                              | **kept** for B/C: steering/first-readable comparison on the installed app (median and p90 vs meeting-83 baseline, relevance check, spend per answer from the tokens-times-rate sheet). Full-meeting replays and the STT pass go with their deferred slices. | Never cut verification of kept work.                                                                                                                                                                                                                                                                                                                                 |
| Docs                                                                                                                                                                                                                                                                                    | **kept, trimmed**                                                                                                                                                                                                                                           | DECISIONS.md (effort ruling, pending owner OK), GOTCHAS.md; STRUCTURE.md only if files are added. No new docs/validation/overlay-answer-speed.md; results go in the plan or Docket.                                                                                                                                                                                  |

Owner decision 2026-12-15 ~10:42 AM CT (verbatim): "Sanas answer speed: approved. Build B (low effort on live answers, measured quality tradeoff is OK) and conditional C, and include the CBC name glossary + speaker naming now. Defer ambient-card freshness." The docs/DECISIONS.md:122-137 Full/Opus/medium preservation is therefore owner-superseded for live answers (record in DECISIONS.md). F1 scope: seed job 7 glossary from the CBC job/background and the 12/15 transcript terms (CBC, Datasource, ReportSource, Control Source, Leave, Brandon, Robin, Leslie, Shubh, Ken, Howard, BAA, HIPAA, EOI, QLE and similar; no member names) plus speaker naming support per dk-ec258e94.

Plan-trimmer corrections folded in: `assist/latency/` already exists (not new); the B wording "keep the default profile definition intact" contradicts shipping low, B is a default change gated as above.

## Goal

Make the first useful words visible within about **two seconds** of asking or an automatic suggestion becoming warranted, while preserving grounded answers, quiet delivery and the single-call chat workflow. Stop paying for routinely rejected Full answers, suppress obsolete suggestions before they appear, and improve recognition of meeting-specific names.

Diagnosis: none (performance and quality optimization based on measured production evidence, with no separate regression alleged).

### Evidence and timing corrections

Source material is `.tmp/meeting-review-2026-12-15.md`, its accompanying local log extract, and Docket items `dk-85ba54e4`, `dk-647005a8`, `dk-1c55e65c`, `dk-9d976287`, `dk-ec258e94`.

| Meeting 83 observation                                                                                                                                                                                               | Implication                                                                                                                                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| The review reports 6.7 s median, 1.8–10.7 s range across 12 manual answers. Applying the repository median calculation to the extracted records yields 6.153 s across those 12 and 7.139 s across the 10 chat sends. | Preserve the reported baseline and reconcile the discrepancy independently before claiming improvement. Separate chat, Answer now and audience.    |
| The six delivered ambient answers have a 5.872 s median from turn close. #1095 took 7.259 s from close, 11.030 s from last final and 11.613–11.877 s from calibrated question end.                                   | The review's approximately 11 s for #1095 uses an earlier origin than turn close. Measure all three stages separately.                             |
| #1082 took 698 ms to first protocol event and 5,660 ms to first text.                                                                                                                                                | Model reasoning is a plausible major contributor. The protocol-to-text interval does not independently establish how much time was spent thinking. |
| Chat took another median 1.672 s between first provider text and first readable broadcast.                                                                                                                           | Effort alone may leave the overlay too slow. Chat framing is a second material lever.                                                              |
| All 23 delivered runs have a `frame-after-commit` acknowledgement within 4–26 ms of broadcast. The other 22 visibility records are `unselected`.                                                                     | The extracted evidence does not support a renderer performance project or the review's hidden-window interpretation.                               |
| 57 speculative starts, 8 promotions including two no-ops, 49 discards. Only two discards have partial usage.                                                                                                         | Gate expensive generation on the verdict. Historical discarded spend is unknown.                                                                   |
| Five low-effort Sonnet next points took 1.241–1.809 s.                                                                                                                                                               | Useful feasibility evidence for the pipeline. Their smaller output contract prevents treating them as a controlled model comparison.               |

The installed `v0.1.28` tag resolves to `c9f2470`. The planning tree is `7a32cf9`, which includes subsequent attachment and composer changes. Retain both identities in the validation report.

### Comparable products and felt target

| Product        | Publicly documented experience                                                                                                                                                                                                                                                                               | What can be compared                                                                  |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Final Round AI | Its [live copilot guide](https://docs.finalroundai.com/docs/live-copilot/using-copilot) describes streamed first-person suggestions whose first word can take several seconds. Its [product article](https://www.finalroundai.com/blog/what-is-stealth-mode) quotes 2–5 seconds for a structured suggestion. | Vendor-reported timing with different endpoints. No independently established median. |
| Cluely         | Its [Live Insights guide](https://docs.cluely.com/feature/liveinsights) describes automatic transcript-driven suggestions and on-demand answers during a meeting.                                                                                                                                            | Comparable delivery modes. The guide supplies no numeric first-readable latency.      |

**Sanas target:** after pressing Enter, the owner can glance at the overlay and begin saying something useful roughly two seconds later. An automatic answer should arrive while the point is still being discussed. Two seconds is a proposed product target, not a measured industry standard.

### Latency decision

| Option                                  | Expected benefit                                                                  | Quality and cost tradeoff                                                                                                                                | Decision                                                                                                                                       |
| --------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Opus low effort on initial live answers | Attacks the largest observed pre-text delay. Magnitude requires measurement.      | Same configured model, grounding and answer budget. Shallower reasoning may hurt complex answers.                                                        | **Recommend the first controlled trial.**                                                                                                      |
| Sonnet first take plus Opus refinement  | Potentially earlier initial wording. Next-point measurements suggest feasibility. | Two paid calls, possible disagreement, replacement while reading, competing lane ownership and more private-context exposure.                            | Reject automatic refinement. If Opus misses the target, independently compare a single Sonnet initial answer with owner-requested More detail. |
| Prompt caching and prefetch             | Can reduce repeated input processing and retrieval waits.                         | The approximately 10.9k-token system block is already cached, and evidence retrieval already runs ahead. Further prefetch could increase discarded work. | Preserve existing mechanisms. Revisit only if stage measurements identify a remaining bottleneck.                                              |

Do not attempt to disable Opus thinking through a short-budget override. `src/main/services/assistant/provider/claude.ts:32–52` and `docs/GOTCHAS.md:767` document the model-specific policy. Low effort and disabled thinking are distinct.

## Placement

Paths below are relative to the repository root. `assist/` abbreviates `src/main/services/meetings/assist/`, and `assistant/` abbreviates `src/main/services/assistant/`.

| Slice | New or changed files                                                                                                                                                                                     | Responsibility and placement                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | `assist/latency/latency.ts`, `assist/latency/latency-summary.ts`, `src/main/services/meetings/observation/run-observation.ts`, `src/main/services/meetings/observation/diagnostics.ts`                   | Extend existing main-only timing records with request kind, classification correlation, trigger timing and bounded suppression reasons.                         |
| A     | `assistant/provider/claude.ts`, `assistant/provider/claude-usage.ts`, `assistant/types.ts`                                                                                                               | Retain best available per-attempt usage through cancellation and retry. SDK handling remains entirely inside the provider.                                      |
| A     | `scripts/validation/answer-cost.mjs` **new**, `scripts/rehearsal/trials/summarize.mjs`                                                                                                                   | Price copied, redacted records and summarize request-kind distributions. Keep mutable account pricing outside production code.                                  |
| B     | `assist/suggestion/live-answer-policy.ts` **new**, `assist/suggestion/suggestion-requests.ts`, `assist/manual/manual-requests.ts`                                                                        | Extract initial-answer routing from shared request construction. Keep prompt shape, manual overrides and experimental effort decisions distinct.                |
| C     | `assistant/live-controls/chat-prompts.ts`, `assistant/contracts/chat-response.ts`, `assist/chat/chat-requests.ts`, `assist/suggestion/suggestion-runner.ts`                                              | Explicitly frame an early speakable headline within the existing single completion. The parser alone decides which bytes constitute a card.                     |
| D     | `assist/automatic/live-assistance.ts`, `assist/automatic/speculative-answer.ts`                                                                                                                          | Apply the Full speculation gate before starting a provider request. Preserve the existing admission, promotion and discard machinery for other profiles.        |
| E     | `assist/automatic/ambient-freshness.ts` **new**, `assist/suggestion/ambient-headline.ts` **new**                                                                                                         | Extract pending-answer freshness and implement conservative headline overlap against recent confirmed owner speech.                                             |
| E     | `assist/automatic/live-assistance.ts`, `assist/coach/coach-coordinator.ts`, `assist/suggestion/suggestion-requests.ts`, `assist/suggestion/run-publication.ts`, `assist/suggestion/suggestion-runner.ts` | Apply the same final publication decision to streamed automatic answers and buffered coaching. Keep lane ownership, persistence and cancellation in the runner. |
| F     | `docs/validation/overlay-answer-speed.md` **new**                                                                                                                                                        | Owner-data procedure for glossary seeding, confirmed speaker naming, real replay and installed-app closure. Store only sanitized results in the repository.     |
| F     | `scripts/validation/overlay-page-script.mjs`, `scripts/validation/overlay-steering-probe.mjs`, `scripts/validation/steering-metrics.mjs`, `scripts/validation/overlay-steering.ps1`                      | Extend the installed-app validation tool with correlated first-readable timing and the stricter target. Reuse its existing launch and cleanup path.             |

`live-assistance.ts` is already 747 lines. Extract the shared overtaking and freshness rules before adding publication tracking. Keep the coordinator below approximately 800 lines. Avoid a new settings page, renderer component, database table or provider abstraction.

### Verified control points

- **Model selection.** `src/main/config/settings.ts:17–24` supplies configured models and Smart as the application default. `assistant/prompts/prompts.ts:35–42` chooses Full 1,200/medium, Points 220/low and Smart 500/low. `assist/suggestion/suggestion-requests.ts:120–146` maps the profile to the configured model.
- **Typed versus chat.** The current composer calls `window.sanas.chat.send` at `src/renderer/src/overlay-app/chat/composer/useOverlayComposer.ts:47`. `assist/manual/manual-requests.ts:173–225` distinguishes chat, audience and ordinary typed requests. Chat inherits medium effort, explicitly selects the answer model, uses 2,400 tokens and disables retries. Audience already uses 200/low.
- **Chat publication.** `assistant/contracts/chat-response.ts:38–76` withholds the entire suggestion until the standalone reply separator. `assist/chat/chat-requests.ts:103–114` splits deltas and final output. `assist/suggestion/suggestion-runner.ts:275–282,305–318` differentiates raw first text, visible text and persistence.
- **Speculation.** `assist/automatic/live-assistance.ts:481–524` starts generation immediately or when historical evidence becomes ready. Lines 527–658 handle verdict, revalidation, admission and cooldown. `assist/automatic/speculative-answer.ts:80–116` owns the pending request. `assist/live-session.ts:298–323` separately prefetches historical evidence.
- **Timing.** `src/main/services/stt/endpointing.ts:4` and `src/main/services/turns/turn-assembler.ts:29–30` establish 600 ms endpointing, 150 ms grace and 1,800 ms silence fallback. `assist/automatic/live-assistance.ts:67–72,366–401` supplies the six-second candidate lifetime and overtaking rules. The older 350 ms descriptions in `dk-bb6e1097` and `dk-60cc0c78` are stale.
- **Coaching.** `assistant/coach/coach-policy.ts:11–20` owns episode and cooldown thresholds. `assist/coach/coach-coordinator.ts:122–165,182–193` decides eligibility and checks a completed buffered result. `assist/suggestion/suggestion-requests.ts:322–363` builds the separate nudge-model request.
- **Spend.** `assistant/provider/claude.ts:103–119,161–176` already reports final or partial usage. `assist/latency/latency.ts:291–300` currently replaces the previous usage observation. `assist/latency/latency-summary.ts:104–119` counts speculative outcomes and missing/partial usage.
- **STT and names.** `src/main/services/meetings/context/grounding/meeting-keyterms.ts:8–19` combines glossary and candidate hints for streaming and batch at `src/main/services/meetings/index.ts:319` and `src/main/services/meetings/postprocess/rediarize/rediarize.ts:39`. `src/renderer/src/app/meeting/TranscriptPanel.tsx:22–31` exposes saved non-owner speaker labels to `SpeakerEditor.tsx:15–24`.

## Sequence

Each slice is an independent developer-large dispatch, scoped to its listed files, immediate callers and focused tests. Keep each within approximately 20% of the developer's context. Run `npm run gate` plus the listed focused command after each code slice.

### A — Establish trustworthy timing and spend evidence · essential

1. Have the independent validator freeze the existing real log baseline and arrange authorized matched measurements before changing routing.
2. Distinguish chat, ordinary typed, Answer now, audience, detail, image, automatic answer and next point in allowlisted run evidence. Derive chat classification from the transient chat provenance before it becomes a stored typed card. Never record the message or attachment.
3. Preserve existing stage clocks. Record the coach's eligibility timestamp before retrieval and the automatic turn-close timestamp. Correlate renderer acknowledgements by session, meeting and run.
4. Extend provider usage handling to retain the latest available stream snapshot on abort and aggregate separate completed attempts exactly once. A cancellation before provider usage exists remains unknown. Never delay cancellation to obtain usage.
5. Report classifier usage once per attempt, including rejected candidates without an answer. Ensure candidate-only records have an attributable meeting identity. Preserve unknown values and flag incomplete records.
6. Price input, output, cache reads and cache writes separately using a dated, supplied rate sheet. Produce known spend, partial and missing coverage, cost per delivered answer and speculative-discard cost. Keep the copied-log calculation offline.

**Acceptance:** old meeting-83 logs remain readable. The report distinguishes 49 discarded calls, two partial usage observations and 47 missing observations. A retried call cannot overwrite its first attempt or inflate classifier totals.

**Fast gate:** `npm test -- src/main/services/assistant/provider src/main/services/meetings/assist/latency scripts/rehearsal/trials/summarize scripts/validation/answer-cost`

### B — Trial low effort for initial live answers · essential

Implement one purpose-aware routing policy. Determine the actual request kind before applying it, including when `admitManual` rebuilds a request after evidence retrieval.

| Request                                               | Proposed trial routing                 | Budget and behavior                                                  |
| ----------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------- |
| Ordinary typed ask                                    | Configured answer model, low           | 1,200, stream                                                        |
| Agent Chat text                                       | Configured answer model, low           | 2,400, one completion, no retry                                      |
| Answer now                                            | Configured answer model, low           | 1,200, stream                                                        |
| Full automatic answer                                 | Configured answer model, low           | 1,200, stream                                                        |
| Smart / Points automatic                              | Configured nudge model, unchanged low  | 500 / 220                                                            |
| Next point                                            | Configured nudge model, unchanged low  | 220, buffered                                                        |
| Audience                                              | Configured answer model, unchanged low | 200                                                                  |
| More detail, image chat and capture                   | Existing configured answer policy      | Preserve existing medium effort, budgets and image-send restrictions |
| Classifier, summary, history, mock and job generation | Existing policies                      | Unchanged                                                            |

Keep the default profile definition and saved settings intact while comparing the candidate SHA against the current SHA. Do not add a permanent experimentation toggle. Preserve compatible custom-model behavior and wire-policy logging.

**Acceptance:** compare low and medium against the same owner-scale requests. A failed quality or latency gate holds the candidate for owner review. The owner can retain medium on any request kind whose measured quality degrades.

**Fast gate:** `npm test -- src/main/services/meetings/assist/manual src/main/services/meetings/assist/suggestion/suggestion-requests src/main/services/meetings/assist/live-session-chat src/main/services/assistant/prompts src/main/services/assistant/provider`

### C — Publish a positively framed chat headline earlier · essential

Retain one provider call and the two existing output destinations. Extend the private chat output contract with a dedicated, standalone headline terminator immediately after the speakable first line. Keep the existing reply separator after the optional card body.

1. The parser releases a complete, positively framed headline as soon as its terminator arrives. It withholds unfinished delimiters and unframed text.
2. Preserve streaming of the conversational reply. Release optional card-body material only when its ownership is unambiguous.
3. Accept the old two-part response when the new terminator is absent and the existing separator is valid. A wholly unframed response stays reply-only.
4. Define failure after a framed headline as a partial chat turn. Preserve only the validated card portion under the existing persistence rules. Never reinterpret intervening ambiguous text as public suggestion content.
5. Keep `privateInput`, neutral replay instructions, steering revisions, one-call attachment handling and the existing compact format. No automatic rewrite or replacement of a headline already being read.

**Tradeoff:** another framing marker creates a small compliance risk. Measure malformed and partial responses alongside the latency gain. If the model follows the existing separator reliably but fails the new marker, retain legacy parsing and evaluate a shorter card-first prompt.

**Acceptance:** on real steering asks, first-readable precedes completion of the conversational reply, and the first-text-to-readable interval improves without leaking chat or losing the distinct reply.

**Fast gate:** `npm test -- src/main/services/assistant/contracts/chat-response src/main/services/assistant/live-controls/chat-prompts src/main/services/meetings/assist/live-session-chat src/main/services/meetings/assist/suggestion/suggestion-runner`

### D — Require a classifier verdict before Full generation · essential

Gate Full automatic generation before both speculation entry paths in `LiveAssistance`. Keep the classifier, bounded historical-evidence retrieval and occurrence reservation concurrent. Start the ordinary answer once the accepted verdict and required evidence are available.

Retain strict prompt equality and existing speculative behavior for Smart and Points in this increment. Preserve fail-closed classification, addressee policy, stacked questions, cooldown consumption, lane availability, Answer now supersession and cancellation.

**Tradeoff:** Full pays the classifier delay on accepted requests. Meeting 83 suggests roughly half a second for promoted answers. The change avoids starting a costly answer for the much larger rejected population. Measure the combined effect with B.

**Acceptance:** zero speculative Full dispatches and zero discarded Full speculative calls during matched replay. Accepted questions still produce at most one ordinary generation. Rejected turns consume no answer generation. Count newly cancelled ordinary requests separately so spend cannot disappear into a different category.

**Fast gate:** `npm test -- src/main/services/meetings/assist/automatic src/main/services/meetings/assist/suggestion/answers src/main/services/meetings/assist/latency`

### E — Keep obsolete and repeated ambient cards quiet · essential

1. Extract the existing final-based overtaking rule from `LiveAssistance`. Track the currently admitted, still-unshown automatic answer through its first publication. Release tracking immediately once shown or settled.
2. Apply the existing six-second candidate lifetime through first publication. Cancel an unseen answer earlier when a substantive newer final overtakes its question. Preserve the existing 250 ms tolerance and short owner-backchannel exception. Invalidate unseen work on pause, stop, reconnect, identity change and superseding Answer now.
3. Give both automatic answers and next points a last-moment headline check against the current bounded transcript window. Use confirmed owner finals ending within the previous 30 seconds of meeting audio. Compare on the audio clock, separately from monotonic request age.
4. Start conservatively with at least four distinctive headline terms and 80% headline-term coverage in one recent owner utterance or adjacent owner finals. Reuse existing tokenization, headline extraction and filler stripping. Protect negation, changed numbers, corrections and genuinely new proposals. Tune only against the real holdout.
5. When recent owner speech could overlap, hold the first complete headline for the check. Otherwise preserve ordinary streaming. Recheck freshness before releasing held text, including the promotion and final-only paths. The buffered coach keeps its existing acceptance checks and adds the overlap decision.
6. A suppressed result emits no start, delta, error card or stored suggestion. It must release the lane, meeting hold and unpublished reservation, and cannot enter shown-answer memory. Record a bounded reason and retain its spend. Never retract visible text or suppress requested answers.

**Tradeoff:** waiting for the complete headline can increase latency when the owner recently spoke. Report that subgroup separately. Lexical overlap will miss some paraphrases, but it avoids another paid request and reduces the risk of suppressing relevant corrections.

**Acceptance:** replay the real exchanges around #1095, #1098 and #1099 and check the timing and substance of the newly generated cards. Protect the useful opportunities represented by #1092, #1096 and #1097. A changed model may produce a useful new card at an old failure point, which counts as success.

**Fast gate:** `npm test -- src/main/services/meetings/assist/automatic src/main/services/meetings/assist/coach src/main/services/meetings/assist/suggestion src/main/services/assistant/coach`

### F — Improve recognition and close the installed-app measurement · essential

**F1 — Real job data.** Seed job 7 with the checked-in `scripts/owner/seed-job7-glossary.ps1` (show by default; run `-Apply` only with Sanas closed; it backs up first and inserts only missing terms). The term list lives in `scripts/owner/seed-job7-glossary.cjs`; confirm spellings against the job context and audio before applying. Preserve the provider's existing 100-term, 100-character and conservative 500-byte limits in `src/main/services/stt/keyterm-budget.ts:3–20`.

Name speakers during the meeting with the Live rename-only speaker control, assigning only audio-confirmed participant names; the saved-meeting editor and merge remain for correcting names afterwards. Check carried names after re-diarization on a disposable copy. `speaker-carryover.ts:52–84` requires majority overlap and resolves competing claims. Preserve unknown labels where evidence is inconclusive, channel identity in stereo and explicit re-pinning in mono.

The glossary also influences assistant grounding and retrieval. Run the relevance controls after seeding. Do not silently populate every job from free-form notes or infer identities from names mentioned in conversation.

**F2 — Installed measurement.** Extend the existing steering probe to correlate an Enter submission with its own selected answer ID and chat turn. Its current changed-text signature can count an unrelated concurrent update. Use the existing `data-answer-id` at `src/renderer/src/overlay-app/suggestions/OverlaySuggestions.tsx:97` and typed suggestion events. Keep the current steering checks and report the two-second goal separately.

**Acceptance:** independently measured name-error rate improves, confirmed labels resolve correctly, and the installed measurement associates each timed answer with the intended submission.

**Fast gate:** `npm test -- src/main/services/stt src/main/services/meetings/context/grounding src/main/services/meetings/postprocess/rediarize src/main/services/meetings/index.test.ts scripts/validation`

### G — Derive STT hints for empty glossaries · optional

Only undertake this after F1 demonstrates that the verified glossary improves recognition.

Add `src/main/services/meetings/context/grounding/job-keyterms.ts` and its adjacent test. Extract a bounded list of verbatim proper names and system identifiers from explicitly identifiable people/system sections of the current job. Compose it in `meeting-keyterms.ts` only when the job has no explicit glossary. Reuse normalization, interleaving and provider budgeting.

No database write, whole-notes extraction, cross-job inference, additional model call or automatic speaker naming.

**Acceptance:** the same confirmed vocabulary improves meeting-83 audio recognition with an empty glossary, without degrading unrelated jobs or overriding explicit hints.

**Fast gate:** `npm test -- src/main/services/meetings/context/grounding src/main/services/meetings/index.test.ts src/main/services/stt`

## Tests

Write adjacent Vitest tests using fake clocks, deterministic streams and dummy credentials for mechanical behavior only. Product acceptance uses the real evidence in Validation.

| Slice | Test files                                                                                                                                                                                            | Required coverage                                                                                                                                                                        |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | `assist/latency/{latency,latency-summary}.test.ts`, `assistant/provider/{claude,provider-evidence}.test.ts`, `scripts/validation/answer-cost.test.ts`, `scripts/rehearsal/trials/summarize.test.ts`   | Cancellation before and after usage, retry aggregation, incomplete counts, classifier deduplication, legacy records, redaction, hidden/unselected acknowledgements and priced totals.    |
| B     | `assist/suggestion/live-answer-policy.test.ts`, `assist/suggestion/suggestion-requests.test.ts`, `assist/manual/manual-requests.test.ts`, `assist/live-session-{chat,typed}.test.ts`                  | Routing matrix, custom IDs, evidence rebuild, attachment-only messages and unchanged detail.                                                                                             |
| C     | `assistant/contracts/chat-response.test.ts`, `assistant/live-controls/chat-prompts.test.ts`, `assist/live-session-chat.test.ts`, `assist/suggestion/{suggestion-runner,run-input}.test.ts`            | Every delimiter split, CRLF, quoted markers, missing separator, old format, final-only completion, failure after headline, no duplicate deltas and no private reply persistence.         |
| D     | `assist/automatic/{live-assistance-speculation,live-assistance-work-mode,speculative-answer}.test.ts`, `assist/suggestion/answers/answer-races.test.ts`                                               | Full verdict-first behavior with and without retrieval, rejection, delayed verdict, reference answers, exact equality for retained speculation, Answer now races and hold cleanup.       |
| E     | `assist/automatic/ambient-freshness.test.ts`, `assist/suggestion/ambient-headline.test.ts`, `assist/suggestion/{run-publication,suggestion-runner}.test.ts`, `assist/coach/coach-coordinator.test.ts` | Boundary times, late finals, backchannels, overlapping speech, negation, numbers, new proposals, no-op, promotion, epoch changes, suppressed persistence and previously visible answers. |
| F–G   | `scripts/validation/{overlay-page-script,steering-metrics}.test.ts`, `src/main/services/meetings/context/grounding/meeting-keyterms.test.ts`, existing speaker carryover and meeting lifecycle tests  | Concurrent ambient arrival during Enter, correct answer-ID association, missing render, glossary isolation, resume and batch hints, ambiguous speaker mappings.                          |

Keep individual test files under the size cap by adding focused adjacent suites where an existing suite is already large.

## Verification

The implementer runs each slice gate and then the integrated repository checks.

```text
npm run gate
npm test
npm run build
```

Run targeted Prettier checks on changed files. Run `npm run rebuild` if the Electron SQLite ABI requires it. Use `npm run dev` for native Windows behavior checks.

Confirm in Electron:

- A typed send produces one readable card and one conversational reply without an automatic replacement.
- Answer now remains responsive during ambient work. More detail retains its current grounding and depth.
- Ambient arrivals preserve the answer being read, keyboard focus and quiet overlay behavior.
- A suppressed card leaves no blank entry, notification, history row or stuck lane.
- Steering Clear, expiry, pause/resume, Stop and a subsequent meeting preserve existing lifecycle behavior.
- Raw chat, steering, image bytes, private names and transcript text never enter the new diagnostics. Only STT finals enter durable transcript storage.

All external traffic and credentials remain in main behind `AssistantProvider` and `SttProvider`. No SQL outside `db/repos/`. No schema migration.

Follow the Docket workflow before implementation writes, claim and release the appropriate items, and run `dk check` before pushing.

## Validation

Independent `validator` agent under `agents/validator.md`. The orchestrator records the pre-change result before developer dispatch. The validator closes the outcome after the release is applied to the installed application, following the increment-1 precedent in `docs/plans/overlay-chat-unified.md:317–341`.

Paid real-provider comparisons require an estimate and owner-approved spending allowance, as recorded in `dk-2b148f01`. Include real STT, answer, cache and potential retry costs. Stop on exhausted allowance or authentication failure.

Use the same Windows machine, authorized meeting-83 audio, job context, settings and network conditions. Replay through actual audio capture and production providers with independent meeting state. Preserve speaker-channel separation. If the saved recording cannot reproduce the original capture arrangement, use matched real meetings and disclose that limitation.

### A. First readable answer

- **Claim:** The owner receives useful initial wording quickly enough to contribute during the current discussion.
- **Metric:** Median and p90 milliseconds from Enter to the first readable, selected suggestion frame. For automatic answers, measure completed-turn trigger to readable broadcast plus its correlated visible-frame acknowledgement. For coaching, measure eligibility to visible frame. Separately report calibrated question-end bounds, request-to-first-text and first-text-to-readable.
- **Method:** Before and after, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validation\overlay-steering.ps1 -Run -SteerText "conversation shifting I need to be more proactive what do I say"` against the installed application. Exercise genuine topic transitions. Run a matched audio replay covering the original automatic opportunities and separately measure Answer now. Retain the probe's 20-character readable criterion for comparable chat measurements, excluding placeholders, errors, old selections and unrelated arrivals. Report the existing main-process first-readable proxy separately. Count missing, timed-out and unselected results explicitly.
- **Runs:** Three independent meeting sessions per SHA after warm-up, with three scored steering submissions per session. Report per-session results and pooled distributions by request kind.
- **Target:** Median ≤2,000 ms for text chat, Answer now and triggered Full automatic answers independently. Report p90 against a proposed ≤3,500 ms tail target. Preserve next-point median ≤2,000 ms. All scored chat submissions must produce a paired reply and relevant card. The Docket's under-three-second target is an intermediate milestone.
- **Baseline:** Meeting 83, installed v0.1.28, reported median 6.7 s and range 1.8–10.7 s for manual request-to-readable. Extract reconciliation gives 6.153 s manual and 7.139 s chat-only. Six delivered automatic answers median 5.872 s from turn close. Independent pre-change SHA measurement and actual Enter-to-frame baseline pending.

### B. Cost and discarded requests

- **Claim:** Verdict-first Full generation removes the dominant speculative waste without increasing the cost of useful answers.
- **Metric:** Speculative starts, promotions, discarded provider requests, discarded USD, known and missing usage counts, total assistant USD per delivered initial card, and assistant USD per meeting hour.
- **Method:** Copy the complete main logs from each installed run and use `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\rehearsal\trials\summarize.ps1 -LogCopy <copied-log-directory>`. Apply the dated account rate sheet through the new offline cost report. Sum uncached input, cache reads, cache writes and output at their respective model rates. Include classifier, discarded, cancelled, no-op and retry costs once. Divide by delivered initial cards, including their paired chat reply cost. Separately report requested detail and other unrelated generation. Reconcile unknown spend against an isolated provider usage window where available.
- **Runs:** Three matched full-meeting replays per SHA.
- **Target:** Zero speculative Full starts, zero discarded speculative Full requests and $0 attributable to those eliminated calls. Total assistant cost per delivered initial card and per meeting hour must not increase at comparable useful-card coverage. Unknown usage prevents an exact savings claim.
- **Baseline:** 57 started, 8 promoted, 49 discarded, 2 partial discard usage records and 47 missing. Historical discarded USD and exact cost per answer are unknown. Independent priced baseline pending.

### C. Relevance, proactivity and quiet delivery

- **Claim:** Faster answers remain grounded, useful and timely without increasing distracting or redundant cards.
- **Metric:** Owner-rated useful-now percentage, unsupported claims, stale/repeated cards, missed useful opportunities, paired replies, unprompted AS9 percentage and per-fact recall.
- **Method:** Freeze the meeting-83 opportunity windows before comparison. Include the useful and weak examples identified in E, all six delivered automatic-answer windows, all five next-point windows and the real steering asks. Have the owner judge randomized, unlabeled outputs against preceding conversation and actual next discussion. Score the first visible headline separately from the completed answer. A missing answer at a warranted opportunity counts as a miss. Run the existing real-data relevance comparison with `& .\scripts\eval\relevance\work-meeting.ps1 -Refs @('7a32cf9','<candidate-sha>') -Runs 3 -Meetings '72,71' -Source '<verified-frozen-pm3-copy>' -AnswerModel 'claude-opus-5-5' -NudgeModel 'claude-sonnet-5-5' -WhisperMode full`. Preserve the frozen rubric, request membership, recall legs and image limitations. The relevance harness evaluates answer content separately from live timing and suppression.
- **Runs:** Three per SHA, interleaved for the relevance comparison. One blinded owner review of the paired sample.
- **Target:** No reduction in useful-now rate or per-fact recall, no increase in unsupported claims, and no loss of the protected useful opportunities. Eliminate the observed stale/repeated behavior when equivalent circumstances recur. Preserve the existing relevance acceptance bars and separately report progress toward the outstanding ≤5% AS9 target.
- **Baseline:** Meeting 83's judged examples in the review, historical AS9 median 12.2% at `ba94d71`, and the frozen comparison's independent pre-change scores pending.

### D. Recognition and speaker attribution

- **Claim:** Verified job-specific vocabulary reduces recurring name and system-term errors without introducing false speaker assignments.
- **Metric:** Incorrect recognized occurrences divided by independently annotated audible occurrences, by term and overall. Count confirmed names, incorrect assignments, unresolved speakers and successful name carryovers.
- **Method:** Annotate the original meeting-83 audio before examining candidate transcripts. Compare production streaming STT with the original empty glossary and the verified seeded glossary. Separately check production batch re-diarization on a disposable meeting copy. Inspect representative owner/other speech and channel ambiguity by listening to the recording.
- **Runs:** Three STT passes per condition. One deterministic saved-name and carryover workflow.
- **Target:** Lower aggregate verified-term error rate, no increase in incorrect speaker assignments, and preservation of correctly confirmed names through unambiguous carryover. Leave ambiguous voices unnamed.
- **Baseline:** Zero job-7 glossary rows and eight observed labels with zero named. Audio-verified term-error and speaker-attribution rates pending.

**Post-apply closure:** record the release version, resolved SHA, settings, authorized data, sample sizes, timing distributions, usage completeness, owner judgment and outstanding failures in the sanitized validation report. A successful build or scripted-provider rehearsal cannot close these claims.

## Docs

| File                                      | Update                                                                                                                                                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/DECISIONS.md`                       | Record the approved effort policy, Full speculation change, single-call headline framing, freshness thresholds and rejected alternatives. Explicitly supersede the applicable November rulings only after approval. |
| `docs/ARCHITECTURE.md`                    | Update the latency path, purpose-specific routing, publication gate, request-kind evidence and usage accounting.                                                                                                    |
| `docs/FEATURES.md`                        | Describe earlier speakable wording and quieter automatic delivery without promising an unmeasured latency.                                                                                                          |
| `docs/GOTCHAS.md`                         | Explain positive chat framing, cancellation usage gaps, median origins, renderer acknowledgement semantics and glossary effects on grounding.                                                                       |
| `STRUCTURE.md`                            | Register the extracted policy, freshness, headline and offline validation responsibilities under the existing layout.                                                                                               |
| `docs/validation/overlay-answer-speed.md` | Record the reproducible validation procedure and sanitized independent before/after results.                                                                                                                        |

## Open questions / assumptions

- **Owner ruling required:** approve or reject low effort for each initial-answer kind after reviewing blinded quality and timing. Assume the comparison is authorized in principle, with paid execution subject to the existing spending approval.
- **Fallback:** if low-effort Opus misses the target, evaluate a single Sonnet initial answer against the same rubric. A two-model automatic refinement pipeline requires a separate decision.
- **Scope:** preserve endpointing, continuation grace, coaching frequency, two-pane layout and ephemeral chat. The missing meeting note cannot be reconstructed. Chat recording, end-of-meeting `chat:get` cleanup and new timing controls remain separate work.
- **Speaker naming:** assume confirmed manual naming through the Live rename-only control (and the saved-meeting editor/merge for re-diarization carryover) satisfies this increment. Automatic identification would require separate product scope. `dk-ec258e94` has an open discussion note requiring owner resolution before any body change.
- **Planning environment:** `dk list --json` and `dk show --json` returned `DOCKET_NOT_A_REPO` despite Git resolving the worktree. The relevant item bodies were inspected directly without modification. This read-only session could not save `docs/plans/overlay-answer-speed.md`, write Docket items, or run builds, tests or paid validation. This Markdown is the plan for the orchestrator to save.
