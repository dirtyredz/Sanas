## Owner asks (verbatim)

| #   | Owner's words (verbatim, with source)                                                                                                                                                                                                                                                                                    | Slice | Real-data acceptance check                                                                                                                                                                                  | Status |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | “We have tokens to burn, review other active projects for work to be done.” — dispatch brief                                                                                                                                                                                                                             | A, B  | Review meeting 83's recorded requests and cards against current `main` and the retained AS9 evidence.                                                                                                       | kept   |
| 2   | “evaluate gating the Opus request on the classifier verdict, or starting speculation only for turn shapes that usually pass, against the 0.5 s it saves.” — `docs/items/dk-647005a8.md`, acceptance (2)                                                                                                                  | A     | Account for all 57 recorded speculative requests, quantify avoided dispatches and estimate the additional wait on the six delivered answers.                                                                | kept   |
| 3   | “before publishing an ambient card, skip it when its headline substantially overlaps the owner's last ~30 s of own speech, and expire an answer if the topic or speaker has moved on past a threshold. Replay on meeting 83 and the AS9 evals to check no loss of good cards.” — `docs/items/dk-1c55e65c.md`, acceptance | B     | Reassess all 11 stored ambient cards from meeting 83 and the ambient outputs in five retained AS9 sweeps. Require suppression of the demonstrated stale and redundant cases without losing useful controls. | kept   |

## Chosen scope

Lead, 2027-01-02, after plan-trimmer. Build ONLY this; where the text below asks for more, this wins.

| Item                                                                                                                                                                                                                                                                                                                                         | Decision                                         | Why                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------- |
| A: `SpeculativeAnswer.begin` skips when the request model contains `opus`; comment and now-wrong docs                                                                                                                                                                                                                                        | keep                                             | The measured waste; one condition               |
| A tests: one unit (Opus skips, others speculate), one end-to-end with speculation on (no call before verdict, one after)                                                                                                                                                                                                                     | keep                                             | Enough; existing suites cover the ordinary path |
| B: card adjudication (step B1) before tuning                                                                                                                                                                                                                                                                                                 | keep                                             | Release criterion                               |
| B: ONE new file with overlap (reuse `terms()` in `assistant/coach/coverage/catalog.ts`; start at 3 shared terms and 60% of headline) and moved-on (more than 6 s after turn close, plus a later final past 250 ms, 3+ words, from the owner or another confirmed speaker, or from the original speaker when it is a new question or request) | keep                                             | Smallest form                                   |
| B: coaching uses the existing `accept` closure; streamed answers reuse `SuggestionRequest.accept` (speculative request too), hold until first newline, latch a rejection, settle `noop`; allow at once when nothing to compare                                                                                                               | keep                                             | No new callback or runner machinery             |
| B tests: overlap and moved-on cases; runner suppression (no events, persist, coverage or error card; later deltas stay hidden); one coach case                                                                                                                                                                                               | keep                                             |                                                 |
| Offline replay on meeting 83 and AS9, `npm run gate`, focused tests                                                                                                                                                                                                                                                                          | keep                                             | Acceptance                                      |
| Extra overlap rules (negation, numbers, inflection, short leading clause, coherent passage)                                                                                                                                                                                                                                                  | only if a frozen card or control proves the need | No speculative rules                            |
| `answer-freshness.ts` extraction; `**`/character-bound holding; mid-stream abort; harness audio clock and new publication test file; suppression categories                                                                                                                                                                                  | cut/defer                                        | No recorded failure needs them                  |
| Full `npm test` and `npm run build`                                                                                                                                                                                                                                                                                                          | async pipeline                                   | Not inline                                      |

## Goal

**A — dk-647005a8.** Gate automatic Opus generation on an accepted classifier verdict. Eliminate speculative Opus dispatches while keeping the additional wait for useful answers around half a second.

**B — dk-1c55e65c.** Prevent an ambient card from first appearing after the conversation has moved on or when its headline substantially repeats recent owner speech. Preserve useful cards, explicit requests and answers already visible.

**Diagnosis: none (both Docket items are policy-change tasks with recorded meeting observations and explicit acceptance criteria).**

### Current-main evidence

Inspected `main` at `eff9eee`.

| Finding                                                   | Evidence                                                                                                                                                                                                                       | Consequence                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Discard-size recording has landed.                        | `ad11daf`, `suggestion-runner.ts` and `latency.ts` retain `promptChars` and available usage. The brief's `b1cdcfa` is unavailable under that hash in this checkout.                                                            | A implements acceptance (2) only.                                                        |
| Meeting 83 paid for substantial unsuccessful speculation. | `.tmp/meeting-review/log-today.txt` contains 57 speculative runs, 25 overtaken, 19 rejected as unknown, five policy rejects, six delivered and two no-ops. Only two discarded runs have usage.                                 | Gate Opus. No measured turn-shape rule justifies another heuristic.                      |
| Initial generation effort has already changed.            | `4969048` and `suggestion-requests.ts` set initial answers to low effort. Meeting 83 used medium.                                                                                                                              | Historical timing supports a counterfactual, with current live latency still unmeasured. |
| December relevance changes address prompt contamination.  | `b30e9fb` gates work background. `1b44af0` filters prior supporting lines through `toldFor`. `docs/DECISIONS.md`, 2026-12-29, describes the tradeoff.                                                                          | Preserve both changes. Neither compares outgoing headlines with recent owner speech.     |
| Pending work already expires.                             | `automatic/live-assistance.ts:364–400,570–590` drops overtaken candidates and checks their six-second lifetime before generation. `coach/coach-coordinator.ts` cancels interrupted coaching and rechecks context and steering. | Extend protection only through first publication.                                        |
| Accepted answers still have a publication gap.            | `suggestion/run-publication.ts` releases streamed text once published and distinguishable from `<none>`. `suggestion-runner.ts:311–326` checks `accept` only on buffered results.                                              | B needs a shared first-publication decision for streamed answers and buffered coaching.  |

The meeting review's timing description needs correction. The original latency record for **#1095** reports 7,259 ms from turn close to first readable text, 11,030 ms from the last final, and a calibrated question-end interval of 11,613–11,877 ms. The stored transcript shows another speaker taking the floor during generation.

**#1099** is a next point with documented recent owner speech on the same point. **#1098** answers a later exchange with an older apology in its headline. That is evidence of a content mismatch, but it arrived only 2,469 ms after its triggering turn closed. A simple age limit cannot reliably catch it.

## Placement

Paths below are relative to `src/main/services/` unless otherwise indicated.

| Slice | File                                                            | Responsibility and placement                                                                                                                                              |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | `meetings/assist/automatic/speculative-answer.ts`               | Own speculation eligibility alongside `begin`, promotion and discard policy. Decline an early request when its resolved model is Opus.                                    |
| A     | `meetings/assist/automatic/live-assistance.ts`                  | Update the speculation contract comment. Preserve both existing entry paths and ordinary admission.                                                                       |
| A     | `meetings/assist/automatic/speculative-answer.test.ts`          | Model eligibility and unchanged admission behavior.                                                                                                                       |
| A     | `meetings/assist/automatic/live-assistance-speculation.test.ts` | End-to-end classifier, retrieval and provider dispatch ordering.                                                                                                          |
| A     | `meetings/assist/automatic/live-assistance-verdicts.test.ts`    | Post-verdict timing, terminal records and all accepted verdicts.                                                                                                          |
| B     | `assistant/relevance/ambient-overlap.ts` **new**                | Pure headline-to-recent-speech comparison. Reuse the compact headline contract and existing vocabulary helpers. Keep lexical policy independent of meeting orchestration. |
| B     | `meetings/assist/automatic/answer-freshness.ts` **new**         | Extract candidate timing and finalized-speech predicates from `live-assistance.ts`. Own the separate publication-time movement decision.                                  |
| B     | `meetings/assist/automatic/live-assistance.ts`                  | Supply the triggering turn, epoch and current snapshot to the publication predicate for ordinary and speculative answers. Keep coordinator work to wiring.                |
| B     | `meetings/assist/coach/coach-coordinator.ts`                    | Extend the existing buffered `accept` closure with the shared overlap check using the latest snapshot.                                                                    |
| B     | `meetings/assist/suggestion/suggestion-requests.ts`             | Attach the automatic publication callback through the existing request construction boundary. Preserve prompt equality and builder callers without live state.            |
| B     | `meetings/assist/suggestion/run-publication.ts`                 | Own held headline text and the single irreversible reveal decision.                                                                                                       |
| B     | `meetings/assist/suggestion/suggestion-runner.ts`               | Apply the decision before events and persistence. Own silent settlement, provider cancellation and lane/hold cleanup.                                                     |
| B     | `meetings/assist/automatic/live-assistance-harness.ts`          | Provide controllable audio time and timed transcript lines for publication tests.                                                                                         |
| B     | Colocated tests listed below                                    | Verify pure policy, publication and lifecycle independently.                                                                                                              |

`live-assistance.ts` is already approximately 747 lines. Extract the freshness predicates before adding B's wiring. Keep the new comparison outside the coordinator and the runner.

Reuse `LiveSession`'s existing 200-final, identity-corrected prompt window. `meetings/index.ts:252–269` already supplies line start/end times and confirmed user identity. No new transcript ledger, storage, provider, IPC, settings or renderer feature.

The existing `automaticAnswerRequest` callers in rehearsal comparison, history-latency trials and relevance evaluation remain valid without a live guard. The manual, capture and chat callers of `SuggestionRunner.start` retain their existing behavior.

## Sequence

### A — Gate speculative Opus requests

1. **essential** — Establish the decision against the retained meeting evidence.

   The observed promotion rate is **8/57 (14.0%)**. Six requests produced readable cards. Waiting for classification would have avoided 49 early answer dispatches on this trace, assuming unchanged verdicts and admission.

   For the six delivered answers, subtract `closeToRequestMs` from `closeToClassifierEndMs`. The additional modeled waits are 539, 509, 607, 543, 605 and 628 ms. Median **574 ms**.

   Choose verdict gating for Opus. The gain from speculation benefits too few observed requests to justify starting all 57. Turn-shape gating would require additional labeled evidence and would risk missing requests and objections.

2. **essential** — In `SpeculativeAnswer.begin`, check the resolved request model before calling `runner.speculate`. Recognize the configured Claude Opus model family, including versioned IDs. Return the existing unavailable result for Opus.

   Apply this regardless of whether Opus was selected as `answerModel` or `nudgeModel`. Preserve existing non-Opus speculation, including prompt equality, reference-answer fallback, diagnostics and cancellation.

   This deliberately retains speculation machinery for other models. Meeting 83 establishes the case for Opus, and there is insufficient evidence to remove the latency optimization from every other model.

3. **essential** — Exercise the existing ordinary path through `LiveAssistance.tryGenerate`. Classification and local evidence retrieval remain concurrent. Accepted candidates wait for the existing bounded evidence handle if necessary, then use the ordinary request once.

   Preserve reservations before classification, cooldown consumption on admission, the stacked-question ledger, Answer now priority, classifier failures and breaker behavior. A skipped speculation emits no speculative run, discard or fabricated usage record.

4. **essential** — Update A's tests and documentation. Build and verify A independently before applying B.

### B — Suppress redundant and overtaken ambient cards

1. **essential** — Freeze the real-data acceptance cases before tuning thresholds.

   Use meeting 83's copied database and latency log plus the retained AS9 database and output files. Record a local, uncommitted adjudication of useful, redundant, stale and uncertain cards by ID. Include #1092, #1096 and #1097 as useful controls, #1095 as stale, #1099 as redundant and #1098 as a separately reviewed content mismatch.

2. **essential** — Extract `answer-freshness.ts`.

   Preserve current candidate behavior exactly. Separate it from the following first-publication rule for accepted answers.

   - Use monotonic `now - turn.completedAt` for answer age.
   - After six seconds, expire an unpublished answer if a subsequent substantial final shows that the owner started answering, another confirmed speaker took over, or the original speaker introduced a new question or request.
   - Require the later final to extend beyond the triggering turn's audio end plus the existing 250 ms tolerance. Require at least three words for movement evidence. Reuse `looksLikeResponseCandidate` for a same-speaker new ask.
   - Ignore backchannels, interims, VAD, unknown speaker changes and late duplicate fragments.
   - Reject hidden work across invalidation epochs or meeting changes. Leave visible answers alone.

   A slow answer to a question that still holds the floor remains eligible. Topic detection is deliberately limited to observable changes in finalized conversation. Semantic topic classification would add another inference problem.

3. **essential** — Implement `ambient-overlap.ts` as a deterministic comparison.

   - Read `headlineOf(suggestionPlainText(text))`. Ignore supporting lines, code and prior suggestion history.
   - Select confirmed owner finals ending within the preceding 30,000 ms of the current audio cursor. Exclude future, untimed and other-speaker lines. Use the latest snapshot so speech arriving during generation counts.
   - Normalize case, punctuation and ordinary inflections. Reuse the common-word vocabulary from `assistant/relevance/`. Preserve negation and numeric distinctions so corrections survive.
   - Start with a conservative rule requiring at least three distinct content-term matches covering 60% of headline content, or two of three meaningful terms in a short leading clause after a brief introductory label. Require the matched point to occur within a coherent recent passage.
   - Check the proposed thresholds against the frozen cards, particularly #1099's paraphrased opening and #1096/#1097's useful extensions. Adjust the generic lexical rule only against documented examples. Do not special-case meeting IDs, subject vocabulary or individual headlines.

   The short-clause path matters because a repeated opening can precede additional information. Its tradeoff is increased false-positive risk on useful elaborations. The retained controls are a release criterion.

4. **essential** — Extend `RunPublication` to make one decision before first reveal.

   - Keep the existing unpublished-speculation and `<none>` checks.
   - For a live automatic answer, check freshness before its first visible event. When there is no eligible recent owner speech, retain immediate streaming.
   - When comparison is needed, hold only the first headline until its closing bold delimiter, first newline, existing headline character bound or provider completion. Then evaluate against a fresh snapshot.
   - An accepted headline releases held text once and resumes ordinary streaming. A rejected headline never emits a start, delta, done or error card.
   - Ensure the completion-only path evaluates the same decision before `persist`. No provider delta is required to invoke the guard.
   - Once shown, the answer remains visible and continues normally. Subsequent speech cannot withdraw it.

   Keep headline assembly in `RunPublication`. Its caller supplies a synchronous publication predicate. A short stream decision such as `allow | hold | suppress` is sufficient.

5. **essential** — Wire both answer construction paths and buffered coaching.

   - In `LiveAssistance`, capture the candidate's turn, meeting and epoch in the guard. Use the current snapshot when evaluating it. Apply the same behavior to a promoted speculation and an ordinary answer.
   - Preserve `promptMismatchCategories`' comparison of prompt and provenance. The existing `accept` callback is excluded from prompt equality. Keep runtime policy outside provider input and stored metadata.
   - In `CoachCoordinator.start`, preserve epoch, active-run, candidate, context and steering checks. Add the shared headline comparison to the buffered result acceptance.
   - Coaching keeps its existing interruption and timeout policy. Its purpose is to assist the owner while speaking, so automatic-answer movement rules must not suppress coaching merely because owner speech continued.

6. **essential** — Settle suppressed runs cleanly through existing lifecycle paths.

   Use the silent `noop` outcome for a rejected card. Abort unnecessary remaining generation when a streamed headline is rejected. Ignore subsequent provider callbacks, retain available usage and ensure an abort caused by suppression cannot produce an error event.

   Release the lane and meeting hold exactly once. Let the existing coverage lifecycle release an unpublished reservation. Never mark a hidden answer's questions covered, add its headline to shown memory, persist it or emit first-readable evidence. Preserve cooldown semantics and the existing retry of waiting candidates.

7. **essential** — Verify the actual meeting cards and AS9 controls. Keep the two slices independently reviewable and repeat the combined acceptance check after integration.

8. **optional** — If the owner wants visibility into live suppression frequency, add bounded, content-free suppression categories to the existing latency evidence. Defer this unless the validator needs it to distinguish policy suppression from provider `<none>`. No separate logging subsystem.

## Tests

### A

| Test file                                          | Required coverage                                                                                                                                                                                                               |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `automatic/speculative-answer.test.ts`             | Opus family IDs skip early dispatch, including Opus selected for nudges. Existing Sonnet admission and equality tests continue to pass.                                                                                         |
| `automatic/live-assistance-speculation.test.ts`    | Full/Opus with immediate evidence, delayed evidence and no retrieval. No generation before acceptance. Rejected, overtaken, expired, failed and invalidated candidates make zero answer calls. Reference answers make one call. |
| `automatic/live-assistance-verdicts.test.ts`       | All six accepted verdicts generate once after classification. Assert serial Opus timing, ordinary run correlation, one terminal outcome and no invented speculative records. Preserve non-Opus overlapped timing.               |
| Existing `suggestion/answers/answer-races.test.ts` | Retain Answer now supersession and reservation-before-retrieval guarantees for both race orders. Add an Opus case if the existing parameterization does not exercise it.                                                        |

Run the real speculation-enabled harness for gating tests. Its default disables speculation, which could otherwise make an ineffective gate pass.

### B

| Test file                                               | Required coverage                                                                                                                                                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assistant/relevance/ambient-overlap.test.ts` **new**   | Exact and inflected repetitions, repeated leading clause, useful extension, negation, changed numbers, generic shared vocabulary, supporting-line-only overlap, other speakers and the 30-second boundary.      |
| `automatic/answer-freshness.test.ts` **new**            | Preserve original candidate predicates. Test six-second and 250 ms boundaries, owner answer, confirmed floor change, same-speaker new ask, backchannel, unknown identity and an old but still-current question. |
| `suggestion/run-publication.test.ts`                    | Split bold delimiters, newline, bounded or malformed heading, completion without deltas, held speculation, promotion, suppression before reveal and exactly-once flush.                                         |
| `suggestion/suggestion-runner.test.ts`                  | Suppression before persistence, no visible events or readable evidence, no-op vs timeout/error, abort races, late callbacks, lane reuse, balanced holds and normal behavior after first display.                |
| `automatic/live-assistance-publication.test.ts` **new** | Owner speech arriving during generation, changed floor before first text, delayed promotion, epoch invalidation, busy-lane successor, uncovered stacked questions and Answer now superseding a held headline.   |
| `coach/coach-coordinator.test.ts`                       | Recent owner point suppresses a buffered next point. A useful extension survives. Existing context, steering and interruption behavior remains intact.                                                          |

Use synthetic unit fixtures for edge cases. Real acceptance comes from the retained meeting outputs. Do not commit private meeting text, database copies, prompts or logs.

## Verification

Implementer runs the documented local gates from the repository root, independently for each slice and again after integration.

| Check                                | Command                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| Focused assistance tests             | `npm test -- src/main/services/meetings/assist`                                       |
| Relevance and coaching tests         | `npm test -- src/main/services/assistant/relevance src/main/services/assistant/coach` |
| Full unit suite                      | `npm test`                                                                            |
| Typecheck, lint and unused-code gate | `npm run gate`                                                                        |
| Electron production build            | `npm run build`                                                                       |
| Docket consistency before push       | `dk check`                                                                            |

Confirm through the existing isolated, canned-provider rehearsal or equivalent local fixture that a rejected ambient headline never flashes, a useful headline continues streaming, Answer now remains responsive, and an already visible answer finishes through Stop.

No paid provider evaluation, audio transcription or live replay is part of implementation verification.

**Paid verification, separately approval-gated.** A fresh AS9 sweep of meetings 72 and 71 historically cost approximately **$2.66** for 67 requests. A matched before/after pair would be approximately **$5.32**, excluding retries and pricing changes. Obtain a current estimate and explicit approval before either run. A new full meeting-83 provider replay requires its own estimate. Checking the next ordinarily authorized meeting's existing log adds no evaluation calls.

## Validation

### A — dk-647005a8

- **Claim:** The owner receives the same eligible Opus answers without paying for pre-verdict Opus requests, with roughly half a second of additional modeled wait.
- **Metric:** Pre-verdict Opus dispatches, avoided dispatches, eligible and delivered answer counts, and paired additional first-readable latency in milliseconds.
- **Method:** Independent `validator` agent following `agents/validator.md`. On each SHA, use `.tmp/meeting-review/log-today.txt` and the meeting 83 database copy. Select meeting 83 run records by session and run ID. Separate speculative outcomes, verdicts and discard categories. For delivered runs, calculate `closeToClassifierEndMs - closeToRequestMs` and add the recorded provider-to-readable duration to the gated start time. Exercise the production admission policy against the recorded outcomes offline. Check all 57 decisions, including the two no-ops. Report unknown usage separately and retain the historical medium-effort qualification.
- **Runs:** One deterministic pass per SHA over the identical trace. Three per SHA only if measuring actual execution time.
- **Target:** Zero pre-verdict Opus calls. Eliminate all 49 historical unsuccessful speculative dispatches in the counterfactual. All eight eligible runs remain admitted, including six delivered answers. Median modeled additional wait ≤650 ms, with no added deliberate timer. No degradation to explicit requests.
- **Baseline:** pending

The historical trace cannot establish actual token savings on the 47 discards without usage. Confirm the shipped gating and remaining discard evidence from a subsequent authorized live meeting before closing the item's live-check follow-up.

### B — dk-1c55e65c

- **Claim:** The owner stops seeing ambient cards that repeat a recently spoken point or first arrive after a substantive change of floor, while useful assistance remains available.
- **Metric:** Suppressed redundant and stale cards, useful cards incorrectly suppressed, manual cards affected, and first-publication delay attributable to headline holding.
- **Method:** Independent `validator` agent. Use read-only copies of `.tmp/meeting-review/sanas.db`, `.tmp/meeting-review/log-today.txt`, `.tmp/rv/pm3/frozen.db` and the five saved `runs/*.json` files beneath `.tmp/rv/pm3/evidence/20261202-204026/`. Verify the AS9 database hash against its manifest. Use `scripts/eval/relevance/dataset.ts`'s existing stored-request and anchor recovery. Join meeting 83 latency records by `storedSuggestionId`. Evaluate the actual stored output through each SHA's publication policy using a disposable offline test adapter, with provider access disabled. Reconstruct only evidence available by the proposed reveal time. Keep reconstructed timing explicitly labeled where live receipt order is unavailable. Review all 11 meeting-83 ambient cards, 12 manual controls and the 19 ambient request positions across each of the five AS9 sweeps. Preserve the original stored responses and exclude failed/no-op outputs from useful-card denominators. Report every changed decision by ID and reason, without copying private content into tracked artifacts.
- **Runs:** One deterministic pass per SHA over all retained outputs. Three per SHA for any measured processing-time comparison.
- **Target:** Suppress #1095 and #1099 before visibility. Preserve #1092, #1096 and #1097. Zero independently adjudicated useful-card losses across meeting 83 and AS9. Zero affected manual requests. Zero intentional buffering when no eligible owner speech exists. When comparison is needed, reveal immediately upon the complete headline decision without waiting for supporting prose or answer completion. Report #1098 separately.
- **Baseline:** pending

The AS9 retained sweeps are historical model outputs. Their purpose here is to detect useful-card loss under the new publication policy. They cannot establish a new model-generation relevance rate. Missing receipt timestamps must remain unknown. A reconstructed transcript alone cannot prove exact live delivery order.

## Docs

| File                   | Update                                                                                                                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/DECISIONS.md`    | Record the Opus verdict gate, historical 574 ms median tradeoff, conditional freshness threshold and lexical suppression limitations. Supersede the November speculation ruling only for Opus. |
| `docs/FEATURES.md`     | Correct the current all-verdict speculation description and describe recent-speech suppression and first-publication expiry.                                                                   |
| `docs/ARCHITECTURE.md` | Document the serial Opus path, remaining speculative path, headline holding, buffered coaching check, clock boundaries and silent settlement.                                                  |
| `docs/GOTCHAS.md`      | Clarify that promotion can precede visibility, hidden suppression must precede persistence, recent owner speech comes from confirmed finals, and question coverage starts on publication.      |
| `STRUCTURE.md`         | Add `ambient-overlap.ts` and `answer-freshness.ts` to their existing responsibility sections and update the publication boundary.                                                              |
| `docs/REHEARSAL.md`    | Clarify that zero speculative counts are expected for Opus and distinguish model rejection from unavailable speculation.                                                                       |

## Open questions / assumptions

- **Scope of A.** Assume the owner wants the measured Opus waste removed while preserving existing non-Opus behavior. No user-facing toggle or model change.
- **Scope of B.** Apply the ambient guard in Work and Interview modes. Explicit requests remain exempt.
- **Thresholds.** Six seconds, 30 seconds and the proposed lexical thresholds are initial implementation decisions. The independent real-data controls determine whether they are acceptable. Do not weaken the no-loss requirement to accommodate a threshold.
- **#1098.** The stale apology appears to be a prompt-content issue. Assess whether the overlap guard catches it naturally. If it survives, record the residual case for separate investigation. An apology blacklist or unconditional timeout would risk suppressing legitimate help.
- **Evidence availability.** The December 29 AS9 validator's referenced worktree is absent. The verified December 2 frozen dataset and five retained sweeps are available locally. Use those for offline publication regression coverage and disclose their age.
- **Docket.** Both items are `todo` in their authoritative files. `dk show --json` and filtered `dk list --json` returned `DOCKET_NOT_A_REPO` despite Git resolving the worktree. No item was changed or claimed during planning. The implementer should restore normal Docket access, run `docket guide` before the first item write, claim each slice in its worktree and release it when finished.
- **Planning boundary.** This is a read-only specification. No implementation, build, test suite, paid evaluation or provider replay was performed.
