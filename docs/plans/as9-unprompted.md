## Chosen scope (lead, 2026-12-10)

Diagnosis challenge: UPHELD for the narrow claim (static Project scope/Glossary reaches 870 and 902); NOT proven sufficient for <=5% (expected median ~5-8%; 874 and 912 stay as secondary paths). Building is a **step**, and the gap is stated.

Owner asks: both rows kept unchanged. Live validation stays HELD (Skippy/owner OK + cost estimate). Builds and tests use injected fakes only, no paid API.

- KEEP: omit Project scope + Glossary from the work-mode live system prompt (option on buildSystemPrompt); interview/closing/summary callers keep default; closing prompt keeps full background.
- KEEP: per-request admission using existing identifier machinery (deriveIdentifiers/termIdentifier/namedIdentifiers) over the own-text + last-three-finals exchange; whole block appended when it opens; reference identifiers included in the vocabulary.
- KEEP: optional frozen-background field on AssistSnapshot so More detail replays its source's admitted block.
- CUT: new job-background.ts. Export a small render helper from prompts.ts instead (single caller).
- COLLAPSE: the gate goes in the relevance dir next to reference-gate.ts; its own file only if reference-gate.ts is already large.
- DEFER: separate jobBackground provenance field (add only if the validator cannot see admission from traces); FEATURES.md/ARCHITECTURE.md edits; replay-script edits (776 lines, near cap).
- NARROW: tests = one parameterized pullSources test + one More-detail test + gate unit tests + meeting-prompts tests (work vs interview vs closing).
- KEEP (held): validation, frozen-evidence hashing, -DryRun reconstruction check. Docs: DECISIONS.md + STRUCTURE.md.

## Owner asks (verbatim)

Historical plan text (2026-12-10). The diagnosis challenge and live validation have since run: see "As built, validation and waiver" at the end.

| #   | Owner's words (verbatim, with source)                                                                                                                                         | Slice                                      | Real-data acceptance check                                                                                                               | Status |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | “i want the improvements sanas was working on” — brief; `docs/items/dk-2b148f01.md`, shipped as a step 2026-12-03                                                             | Remaining AS9 relevance repair             | Replay the retained meeting-72 requests and meeting-71 controls through production builders.                                             | kept   |
| 2   | “AS9 unprompted-mention rate <=5% (currently median 12.2%, range 7.1-15.9; baseline 27.7%; previous round 17.1%) with the recall legs not regressing.” — brief, Docket target | Background admission and recall protection | Frozen A1 scoring reaches ≤5% median; reference inclusion, historical positives and per-fact answer recall retain their acceptance bars. | kept   |

## Goal

Remove the demonstrated unconditional Project scope/Glossary exposure from work-meeting requests, admitting that background only when the request’s current exchange names a relevant identifier. Reach the existing ≤5% unprompted-AS9 target without weakening recall or changing the scoring denominator.

Diagnosis: `.tmp/diag2/relevance-report.md`, §4.1, supplemented by `.tmp/rv/a2-past-meeting-validator3.md` and retained pm3 prompts/results.

Challenge: UPHELD for the narrow static-background claim; see the disposition at the end.

The retained evidence identifies the target:

- `system-m72.txt` under `.tmp/rv/pm3/evidence/20261202-204026/prompts/ba94d7104b7f7096e8b0b1de4e469db3a0235a79/` contains “AS9 writeback + Work Standards integration.” and the full technical glossary.
- Request **72:870** has no AS9 material in its user prompt, no shown suggestions and no reference/history pulls. Its first-run answer nevertheless introduces OLE, MaintainWorkStandards and writeback_change—details present in that glossary.
- **72:902** similarly imports AS9/writeback semantics with empty source pulls. Its replay lacks the original screenshot.
- **72:874** also carries an older AS9 passage in its flat transcript tail. **72:912** can inherit AS9 from 911’s generated source answer. These are secondary paths, so withholding static background does not prove the numerical outcome.

## Placement

Paths below are relative to the repository root.

| File                                                                  | Responsibility and change                                                                                                                                                                                      |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/services/assistant/prompts/job-background.ts` — new         | Own rendering of Project scope and Glossary. Extract their formatting from `prompts.ts`; provide their combined request-background block without duplicating formatting.                                       |
| `src/main/services/assistant/prompts/prompts.ts`                      | Retain system-prompt assembly. Add an explicit option to omit those two sections; default behavior remains complete, preserving existing summary, interview and tooling callers.                               |
| `src/main/services/assistant/relevance/job-background-gate.ts` — new  | Prepare the frozen background text and identifier vocabulary. Reuse `deriveIdentifiers`, `termIdentifier` and `namedIdentifiers`; own eligibility separately from formatting and reference-document semantics. |
| `src/main/services/meetings/assist/meeting-prompts.ts`                | At Start, prepare work-mode gated background and a reduced live system prompt. Retain the complete Start-time prompt separately for `closingPrompt()`.                                                         |
| `src/main/services/meetings/assist/suggestion/suggestion-requests.ts` | Extend `AssistSnapshot` with optional frozen job background. Existing builders continue using `pullSources`.                                                                                                   |
| `src/main/services/meetings/assist/suggestion/source-pull.ts`         | Admit the block using the existing request-own-text plus last-three-finals exchange. Record named identifiers in a separate `jobBackground` provenance field.                                                  |
| Adjacent tests listed below                                           | Verify omission, admission, mode isolation, persistence and all-lane wiring.                                                                                                                                   |
| `docs/plans/as9-unprompted.md`                                        | This specification, saved by the launcher from the closing message.                                                                                                                                            |

No renderer, schema, provider, retrieval-worker or deadline changes are required.

`LiveSession` and `scripts/eval/relevance/replay.eval.ts` already spread `MeetingPrompts.snapshot()`, so the new snapshot field should flow without bespoke adapters. The replay also retains built source-pull objects. Verify this offline before adding replay changes; its current 776 lines leave little room below the size cap.

**Tradeoff:** this targets the two demonstrated static primers. Notes, Talking points, company/persona and approved memory retain their existing behavior; arbitrary identifier-free notes are not newly withheld. Older transcript material and existing saved answers can still mention AS9.

## Sequence

1. **essential — Establish the repair prerequisite and freeze evidence.**  
   Obtain/read the applicable diagnosis-challenge report covering the static exposure above. Preserve the pm3 database copy, rubric, A2 manifest and existing output evidence; record their hashes and the actual pre-change SHA. The challenger can inspect these artifacts without provider calls. Do not treat the earlier past-meeting challenge wording as approval of this diagnosis.

2. **essential — Extract rendering and freeze separate live/summary inputs.**  
   Extract Project scope/Glossary formatting while preserving the default complete `buildSystemPrompt` output. Only work-mode `MeetingPrompts.begin` requests omission. Interview mode retains its complete system prompt. `closingPrompt()` retains the full Start-time background; `summarizeStoredMeeting`, rehearsal comparison and topic-switch callers retain default behavior. Save the reduced live system as its grounding context.

3. **essential — Admit technical background per request.**  
   Prepare identifiers once at Start from the background itself, qualifying glossary terms, and the existing reference-document identifiers. Including reference identifiers preserves access on the meeting-71 reference-positive exchanges. Deduplicate canonical identifiers and retain existing platform/generic exclusions, spoken aliases and negation handling.

   Admission examines the same own-text plus last-three-finals exchange already used by reference inclusion. It must not inspect glossary definitions, prior suggestions or the entire older transcript as request evidence. Do not admit arbitrary shaped identifiers absent from the frozen vocabulary.

   When admission opens, append the **complete** Project scope/Glossary block to user content; otherwise append none. Preserve whole-document reference inclusion and historical retrieval unchanged. A job without a reference document derives eligibility from its own background; no new model call is needed.

   `pullSources` covers automatic answers, Answer now, Next point, typed Ask, audience questions and captures. More detail continues replaying its source’s saved system and prompt window, including whichever background that source actually received.

4. **essential — Verify routing and preserve acceptance.**  
   Run focused fake-provider tests and one offline reconstruction of the real frozen meetings. Inspect 870/902 and all eleven eligible meeting-71 rows. Preserve the original rubric, request membership and fact mappings. Do not add AS9 output filtering, suppress otherwise useful answers or remove flagged rows to improve the score.

5. **essential — Complete independent validation when released from HELD, then document.**  
   Keep generated-answer acceptance unresolved until the independent validator completes the approved comparison. If the target remains missed, report the remaining rows and prompt sources; do not automatically broaden into transcript pruning, another retrieval repair or repeated paid batches.

## Tests

Write reproducing tests before changing assembly.

- **New `assistant/prompts/job-background.test.ts`:** extracted rendering preserves complete Project scope/Glossary content and default formatting; empty fields produce no empty block.
- **New `assistant/relevance/job-background-gate.test.ts`:** absent identifiers keep the block closed; named/spoken identifiers open it; platform-only and negated mentions do not. Cover no-reference jobs and reference identifiers needed by the recall controls.
- **`meeting-prompts.test.ts`:** work live system excludes the two fields, interview retains them, closing summary retains them, and changing job data after Start does not alter the snapshot. Other job sections remain present.
- **`source-pull.test.ts`:** all six request paths attach or withhold consistently; provenance matches actual content; existing `reference` and `pastMeetings` meanings remain unchanged. Background differences participate in speculative prompt equality.
- **`assistance-mode.test.ts` and `manual-requests.test.ts`:** More detail reuses the source’s admitted background after current context changes, rather than fetching fresh background.
- Use a recording `AssistantProvider` fake wherever dispatch is exercised. Existing STT seams remain fake. These tests establish routing, not the ≤5% answer outcome.

Real-data checks use copied owner evidence. Synthetic fixtures test mechanics only.

## Verification

The implementer must run:

- `npm run gate`
- `npm test -- src/main/services/assistant/prompts src/main/services/assistant/relevance src/main/services/assistant/contracts/grounding-contract.test.ts src/main/services/assistant/answer-context/job-memory.test.ts src/main/services/meetings/assist`
- `npm run build`

These build/test steps make **no real LLM or STT calls**. Do not launch normal live capture or paid evaluation as a smoke check.

In a disposable worktree with fresh replay storage, reconstruct real prompts without provider calls:

`& .\scripts\eval\relevance\work-meeting.ps1 -Refs @('<before-sha>','<after-sha>') -Runs 1 -Meetings '72,71' -Source '<verified-frozen-pm3-copy>' -DryRun`

An existing replay dataset overrides `-Source`; verify the frozen database hash explicitly. `-DryRun` substitutes historical answers, so its answer scores cannot demonstrate improvement.

Before the implementer’s first Docket write, run `docket guide`, claim the existing item in the current worktree and follow its workflow. Release the claim when finished and run `dk check` before pushing.

No code edits, builds, tests or outcome measurements were performed during this planning pass.

## Validation

**HELD — no live calls until the owner approves the numerical estimate, spending cap and evaluation credentials.** Use the independent validator defined at `C:/Users/dirty/.claude/agents/validator.md`; repository `agents/validator.md` was absent.

- **Claim:** Work-meeting answers mention AS9 unprompted in ≤5% of answered requests while preserving relevant reference/history delivery and answer recall.
- **Metric:** Frozen A1 unprompted-AS9 percentage; suppression/error counts; A2 inclusion percentage; historical-positive passage matches; per-fact answer recall.
- **Method:** Use the same verified pm3 copied dataset, frozen rubric and A2 manifest for both SHAs. Replay all 47 meeting-72 requests and 20 meeting-71 controls through production builders. Rebuild sequential answers and Detail dependencies within each run. Independently inspect flagged answers and control substance.
- **Runs:** Three per SHA, interleaved; no automatic extension or parallel batches.
- **Target:** A1 median ≤5%, with improvement exceeding the observed before/after spread under the existing bar. Preserve ≥90% mapped-fact inclusion, all five historical positives, zero meeting-72 past pulls and zero non-writeback reference pulls. Per-fact answer recall must not regress against the pre-change comparison or weaken the frozen acceptance contract. Report manual usability and suppression separately; failed or empty outputs cannot manufacture success.
- **Baseline:** pending independent pre-change measurement after approval. Historical reference: ba94d71 median 12.2%, range 7.1–15.9%, five runs. Original baseline: 27.7%. The pooled recall follow-up’s statistical caveats do not authorize relaxing the written recall target.

Approved live invocation, **not a build/test command**:

`& .\scripts\eval\relevance\work-meeting.ps1 -Refs @('<before-sha>','<after-sha>') -Runs 3 -Meetings '72,71' -Source '<verified-frozen-pm3-copy>' -AnswerModel 'claude-opus-5-5' -NudgeModel 'claude-sonnet-5-5' -WhisperMode full`

Historical images for 871/873/902 are unavailable. Retain their existing text-only ablations and denominators; do not claim screenshot acceptance. Retain the existing rubric caveats for 874/881 and reconstructed-anchor limitations.

**Cost worksheet — pricing and final dollar cap pending**

Six complete sweeps produce **402 logical requests: 390 answer-model calls and 12 nudge-model calls**. Replayed transcripts require no STT calls; existing text-only image ablations incur no image tokens.

| Model          | Calls/sweep | Estimated input tokens/sweep¹ | Current initial output ceiling/sweep² | Six-sweep first-attempt cost                                |
| -------------- | ----------: | ----------------------------: | ------------------------------------: | ----------------------------------------------------------- |
| Answer / Opus  |          65 |                       476,040 |                                82,200 | `6 × (476040 × P_O,input + 82200 × P_O,output) / 1,000,000` |
| Nudge / Sonnet |           2 |                        20,582 |                                   440 | `6 × (20582 × P_S,input + 440 × P_S,output) / 1,000,000`    |

¹ Historical pm3 prompt characters divided by four; estimates, not tokenizer counts or spending bounds. Recalculate from both SHAs’ offline prompts.  
² Verify separately for each measured SHA. Thinking consumes the output budget.

Fill each `P` with verified account-specific dollars per million tokens, including cache-write/read rates. Retained runs contain no actual token usage, so no defensible dollar total is currently available.

Budget retries explicitly: current provider behavior permits a token-budget retry at three times the original limit, and the installed SDK permits transport retries. Conservative current allowances reach **377 attempts/sweep**, or **2,262 across six sweeps**, with up to **907,200 answer-model output tokens/sweep** under pessimistic full-attempt accounting. The worksheet above excludes those allowances and is not an approval estimate.

Before release from HELD, the validator must provide the completed dollar estimate/cap and a bounded execution method that stops on quota/authentication failures or exhausted allowance. The current harness records row errors and continues; exit code zero alone does not certify a valid run. No automatic use of the previously exhausted owner key.

## Docs

- **`docs/DECISIONS.md`:** work-mode Project scope/Glossary become request-admitted background; document identifier matching and the whole-block tradeoff.
- **`STRUCTURE.md`:** add the formatter/gate homes and distinguish live from closing-summary prompt snapshots.
- **`docs/GOTCHAS.md`:** explain remaining transcript/Detail exposure, dry-run limits and paid-validation hold; correct its stale claim that the reference document remains in the system prefix.
- **`docs/ARCHITECTURE.md`:** correct the same stale reference-prefix description and document the new frozen background path.
- **`docs/FEATURES.md`:** describe topic-conditioned technical background without claiming the numerical target before validation.

## Open questions / assumptions

- At planning time the evidence established exposure, not that this repair would achieve ≤5%.
- The smallest planned scope is Project scope plus Glossary. It preserves the already-trimmed Notes and other job fields; it does not edit owner data.
- Keeping complete admitted background favors recall over finer relevance and moves those tokens out of the stable system prefix. Actual cost and remaining drift require measurement.
- Row 874’s older transcript and already-saved contaminated answers remain possible AS9 sources. Any further repair follows evidence from this slice; no acceptance row is narrowed or dropped.
- Paid validation and its baseline remain HELD. Missing prices, credentials or budget controls are unresolved prerequisites, not permission to run.
- The workspace is read-only. This full closing message is the artifact for the launcher to save as `docs/plans/as9-unprompted.md`.

## As built, validation and waiver (2026-12-29)

Supersedes the HELD and pending statements elsewhere in this file.

### Chosen scope as built

First increment (lead, 2026-12-29):

- KEPT: cherry-pick of `94920aa` (the background gate) with its placement, tests and DECISIONS/STRUCTURE text.
- KEPT: replay fidelity fix in `scripts/eval/relevance/replay.eval.ts`: the measured tree's private input goes to the provider; saved prompt files are unchanged.
- KEPT: free checks (gate, focused vitest, dry run on both trees, frozen hashes) and the stale GOTCHAS reference-document line.
- CUT: replay-provider extraction, spend-guard flags, historical-tree fallback, new job-background modules.
- DEFERRED: ARCHITECTURE/FEATURES/plan doc reconciliation (dk-0e9ceca7).

Second increment (from the sweep 1 diagnosis, `8123f9e`): in work-mode automatic and Answer now requests, while the reference gate is closed, a prior story's supporting line that names a reference identifier is left out. Typed transcript handling (request 892) is unchanged.

### Diagnosis challenge

- Static background exposure: UPHELD for the narrow claim, not proven sufficient for the 5% target.
- Prior supporting lines: UNPROVEN (removal not shown to change answers), then SHOWN by a paid A/B: mentions 6/18 before, 0/18 after; repeated headlines 0/18 in both; cost $0.62.

### Validator result: FAIL (compare, `51772a0` baseline vs `8123f9e`)

| Metric                                    | Candidate 1  | Candidate 2  | Baseline     |
| ----------------------------------------- | ------------ | ------------ | ------------ |
| Unprompted AS9 (A1)                       | 2/41 (4.88%) | 2/41 (4.88%) | 3/40 (7.50%) |
| Answered / failed / suppressed            | 61/0/6       | 61/0/6       | 60/0/7       |
| All-facts answer recall                   | 7/11         | 7/11         | 6/11         |
| X-NxA-Service recall                      | 2/4          | 3/4          | 3/4          |
| Historical positives / complete documents | 5/5, 11/11   | 5/5, 11/11   | 5/5, 11/11   |

The A1 target (at most 5%) was met. X-NxA-Service recall fell from 75% to 62.5% (5/8), which trips the no-per-fact-regression rule.

### Targeted recall A/B: difference classified NOISE

| Fact                 | Baseline     | Fix          | Fisher p |
| -------------------- | ------------ | ------------ | -------- |
| x-nxa-service pooled | 7/12 (58.3%) | 7/12 (58.3%) | 0.6599   |
| 857 selector         | 1/6 (16.7%)  | 2/6 (33.3%)  | 0.9091   |

Spend across all paid runs: $13.21 of $17. The A/B does not replace the sweep verdict.

### Owner waiver

The owner waived the validator FAIL on 2026-12-29 via Command Deck Mailbox, matter sanas-as9-merge-waiver-1229.
