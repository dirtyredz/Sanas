# Plan: past-meeting gate fix (A2 part b) — Astra draft 2026-12-02, trimmed, Chosen scope below

## Chosen scope (lead, 2026-12-02; weighs the Astra draft against the plan-trimmer's cut list; no owner-ask row is cut or narrowed)

- **Keep (essential):** Step 1 prerequisites (diagnosis challenge UPHELD; one live-size DB copy and the latency baseline on 97a71f7, measured by the validator before the build); Step 2 (distinctive-term query, spoken-form aliases in discovery and gating, phrase-preserving live FTS compiler, shared-identifier past-meeting gate); Step 5 validation and docs (DECISIONS, STRUCTURE, GOTCHAS).
- **Keep, but minimal (trimmer wanted these deferred; overruled):** Step 3 lane coverage for typed and Next point. The trimmer assumed all five frozen rows are automatic or Answer-now replays; the diagnosis shows 857 is a Next point request and 869 a typed one, and the target is 5/5 (owner ask 4 row). Without retrieval on those lanes two of the five can never pull. Build the smallest version: one frozen-exchange retrieval call per lane with the lane's existing cancellation/invalidation, 25 ms typed / 10 ms Next point, timeout means continue without evidence. No new concurrency framework beyond what Answer now already uses; extract `manual-admission.ts` only if the typed lane cannot be wired without it.
- **Keep gated:** Step 4 latency work builds only if the live-size measurement of the NEW query misses 10/25 ms; the index migration only if a query plan shows a missing access path. If the baseline shows the new query far over budget, re-plan (amend, tell Skippy).
- **Trim:** latency reporting to one cold and one warm trial per SHA (drop busy-worker and startup-unavailable cases); answer-use leg to one non-dry replay per SHA for the five positives unless sign-off demands three; ARCHITECTURE/FEATURES doc edits only where the lanes actually change; typed/coach replay parity only as far as the five frozen rows need.
- **Amendment 1 (lead, 2026-12-02, after the diagnosis addendum `.tmp/a2/past-meeting-diag-addendum.md` and challenger round 2: claims 1-3 UPHELD, claim 4 (proposed fix) UNPROVEN, i.e. proven only by the build + validator):**
  - Step 4 latency work is DROPPED as a build item: production engine answers filler/distinctive queries in 1-3 ms warm (0.6-2.0 ms direct); the 568 ms figure was the probe's node:sqlite. Keep one note: first query after worker start 7-10 ms and worker start 54-65 ms; the live log shows 18/99 automatic and 1/29 Answer Now retrievals timing out with no reply. A pre-warmed worker is a follow-up Docket item, not built here unless the validator's deadline leg fails.
  - Step 2 gains a RANKING requirement: the query must carry topic terms (auth, bearer, Basic Auth, Apigee, ...) and drop filler (dive, agree, caches) so 855/857 reach meeting 23's auth passage and 853/869 reach the named meeting-59/56 passages. Strict acceptance stays the plan's table (passage content, not meeting title); the validator decides.
  - Validation additions: run the zero-pull sweep on the installed-size copy too; add a few meeting-72-style exchanges that DO name a doc identifier as negative controls showing the gate discriminates; production-engine (better-sqlite3) ranking, not node:sqlite; one no-reference-doc job case; aliases must be general (spoken-form and misspelling normalization), not tuned to the five rows.
- **Amendment 2 (Skippy condition, 2026-12-02):** the live log shows 18/99 automatic and 1/29 Answer Now retrievals timed out with no reply; that is a real live failure, not left as an unproven cause. The validator's deadline leg must COUNT timeouts on the new build (worker-backed, production freeze budget, live-size copy, including requests issued shortly after worker start) and compare with the 18% baseline. If timeouts persist at a material rate, the pre-warmed history worker is IN this release (build it then), no longer a follow-up. Baseline for this leg: live log 18/99 automatic, 1/29 Answer Now (worker-backed baseline on 97a71f7 recorded by the validator).
- **Deferred to Docket if cut later:** none (pre-warmed worker is conditional on the deadline leg, see Amendment 2).
- Diagnosis challenge: pending (diagnosis-challenger, Sonnet); building does not start until UPHELD and Skippy has seen this summary.

## Owner asks (verbatim)

All asks remain **kept** in the parent plan. This brief implements the past-meeting portion of row 4; the other slices retain their existing acceptance checks.

**Implementation prerequisite:** no past-meeting diagnosis challenge report was found. Obtain an **UPHELD report** and the independent live-size latency baseline before dispatching the repair.

| #   | Owner's words (verbatim, with source)                                                                                                                                                                                                                                   | Slice                        | Real-data acceptance check                                                                                                                                                                                | Status |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | “i feel like everything the answer is trying to offer relates back to writeback or as9< review the latest meeting and the answered provided.” — owner via Skippy, brief                                                                                                 | A1/A2 relevance              | Replay meeting 72’s 47 requests, with meeting 71 as the relevant-topic control.                                                                                                                           | kept   |
| 2   | “also i want the ask tab in the overlay to be more of a chat with the agent so i can request more information and better conversation inputs” — owner via Skippy, brief                                                                                                 | B: Ask conversation          | Check actual requests 896→898, follow-ups and saved history on copied owner data.                                                                                                                         | kept   |
| 3   | “screenshots dont always have to be a code example im trying to solve, like it needs more brains. this conversation was a work meeting and i could have given more input then what was given.” — owner via Skippy, brief                                                | A+C: participant/screenshots | Check actual owner documents, slides, dashboards, chat and code images under the parent plan.                                                                                                             | kept   |
| 3a  | “like i was hoping it would look at that document and say i see you have this and this but have you thought about x, or this doc looks really good maybe we can add this depending on the context of the meeting at the time” — owner via Skippy, Chosen scope addendum | C: screenshot feedback       | Replay the owner-provided 2:39 document or owner-approved replacement; missing image remains inconclusive.                                                                                                | kept   |
| 4   | “the refrence doc is meant to give context on the side of work i do plus the context from previous meeting. its not meant to drive the conversaton to one area. if that area is mentioned the agent has the knowledge it needs” — owner via Skippy                      | **A2: this repair**          | Expected historical evidence reaches all five frozen meeting-71 requests; zero past-meeting pulls on meeting 72’s 41 non-writeback and six writeback requests; useful retrieval meets existing deadlines. | kept   |
| 5   | “did you get the part about having a conversation area to get better feedback from the AI / a place i can even give the ai its own feedback, like stop suggestion x” — owner via Skippy                                                                                 | D: steering                  | Replay owner steering against later request types in the copied meeting, as specified by the parent plan.                                                                                                 | kept   |

## Goal

Make automatic, Answer now, typed and Next point requests retrieve relevant earlier-meeting evidence through the same bounded production path. Recover the five frozen positives while preserving all 47 meeting-72 negatives and the 10 ms automatic / 25 ms requested-answer evidence deadlines.

Diagnosis: `.tmp/a2/past-meeting-diag.md`.

Challenge: missing. The diagnosis and earlier validator report establish evidence to challenge, not an UPHELD verdict. REFUTED returns to diagnosis; UNPROVEN requires the missing evidence.

## Placement

Paths are relative to the worktree unless absolute.

| File                                                                                     | Responsibility and change                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/main/services/assistant/relevance/past-meeting-gate.ts` **new**                     | Pure historical-hit acceptance by shared canonical identifiers. Separate from reference-document inclusion.                                                                                                        |
| `src/main/services/assistant/relevance/{doc-identifiers,identifier-terms}.ts`            | Reuse identifier matching and bounded spoken aliases for both discovery and gating. Preserve generic/platform exclusions and reference-gate behavior.                                                              |
| `src/main/services/history/live/policy.ts`                                               | Select distinctive query terms from the frozen exchange; replace first-eight-token selection.                                                                                                                      |
| `src/main/db/repos/history/live-match.ts` **new**                                        | Compile safely quoted, bounded live-search phrase alternatives. This specialization avoids changing intentional library-search semantics in `ftsAnyOf`.                                                            |
| `src/main/db/repos/history/live.ts`                                                      | Consume the live-search expression; own any measurement-supported SQL optimization.                                                                                                                                |
| `src/main/services/history/live/{hits,protocol,worker}.ts`                               | Carry bounded identifier/search inputs and apply the shared-identifier gate after neighbor expansion. Keep rendering and worker lifecycle in their existing modules.                                               |
| `src/main/services/meetings/assist/live-session.ts`                                      | Assemble one frozen exchange and retrieval context; wire retrieval and pending manual availability.                                                                                                                |
| `src/main/services/meetings/assist/manual/manual-admission.ts` **extracted**             | Move admission out of `manual-requests.ts`; own pending typed retrieval, reservation, cancellation and guarded dispatch.                                                                                           |
| `src/main/services/meetings/assist/manual/manual-requests.ts`                            | Remain a pure request builder; accept frozen historical evidence for typed requests.                                                                                                                               |
| `src/main/services/meetings/assist/coach/coach-coordinator.ts`                           | Own pending Next point retrieval and its existing cancellation/preemption lifecycle.                                                                                                                               |
| `src/main/services/meetings/assist/suggestion/suggestion-requests.ts`                    | Accept historical evidence in `coachRequest`; preserve prompt/provenance equality.                                                                                                                                 |
| `src/main/services/meetings/assist/automatic/live-assistance.ts`, `manual/answer-now.ts` | Update retrieval inputs and lifecycle wiring. Keep additions small: `live-assistance.ts` is already about 725 lines.                                                                                               |
| `scripts/eval/relevance/{replay.eval,a2-report}.ts`                                      | Mirror production lane inputs and report the five expected historical sources without changing the frozen manifest.                                                                                                |
| `scripts/eval/relevance/past-meeting-latency.mjs` **new**                                | Small evaluation-only launcher measuring archived production worker/session code under Electron against copied real databases. Follow the existing history-latency launcher pattern; do not generate fixture data. |

Tests live beside the modules they exercise. No new diagnostics tree or generalized retrieval framework. Keep every changed code file below approximately 800 lines; extract focused evaluation helpers if extending `replay.eval.ts` would exceed that cap.

An index migration is **conditional on the baseline/query-plan evidence**, not part of the default design. If required, place append-only DDL in `src/main/db/migrations/live-history-index-schema.ts` and register the next available version.

## Sequence

1. **essential — Establish the implementation prerequisites.**
   - Obtain and read the diagnosis challenge.
   - Prepare the small measurement driver, then have the independent validator measure **97a71f7 before repair implementation**. Building that unchanged SHA solely to run its real worker is baseline preparation.
   - Freeze one consistent installed-size database copy from `\\localhost\C$\Users\dirty\AppData\Roaming\sanas\`. Copy database and applicable WAL files without SQLite-opening the live source. Check consistency and consolidate only the disposable copy; record hashes, bytes and row counts.
   - Run the current query/worker/session path at both deadlines. The reported 568 ms on a 9 MB evaluation database is neither this baseline nor proof that distinctive queries will meet the budgets.

2. **essential — Replace query selection and historical gating together.**
   - Freeze the request’s own exchange plus the last three finals once. Query selection, hit acceptance and prompt assembly must use that same snapshot.
   - For automatic requests, include carried questions; for Next point, use its excerpt and anchor question; for typed requests, use the typed text. Do not widen to a longer trailing transcript.
   - Prefer named identifiers, identifier-shaped terms and meaningful topic terms over conversational filler. Rank deterministically by specificity, request-text priority and recency; cap selection at eight canonical groups with bounded alternatives.
   - Match spoken forms during **candidate discovery as well as gating**: `AS9`/`AS nine`/`a s nine`, `7200`/`7,200`/`seventy two hundred`, and `emergent`/`emergant`. Normalize `timestamp`/`time stamps` as topic vocabulary, never as an unconditional distinctive identifier.
   - Preserve phrase alternatives in FTS. Flattening `a s nine` through `ftsAnyOf` would discard the single letters and search broadly for “nine”.
   - Build the identifier vocabulary from frozen reference/glossary context, supplemented by eligible identifier shapes explicitly named in the exchange. Preserve history retrieval for jobs without a reference document.
   - A candidate passes only when its bounded text, including existing neighbors, shares a non-negated canonical identifier with the exchange. Opening the reference gate alone must not authorize arbitrary history.
   - Preserve same-job/current-meeting/practice exclusions, three-hit output cap, deduplication, source labels and 2,400-character rendering bound.

   **Tradeoff:** deterministic identifiers remain conservative about paraphrases without a shared subject identifier. This repair adds no embeddings, inference call or corpus-wide semantic index.

3. **essential — Cover typed and Next point production lanes.**
   - Extract manual admission, keeping the external synchronous `Admission` contract.
   - Reserve pending typed work before awaiting retrieval. Repeated typed requests and captures must see the lane as occupied; Answer now and automatic dispatch must respect the reservation too.
   - Typed retrieval gets **25 ms**; ambient Next point gets **10 ms**.
   - Coach owns one pending handle. Existing cancellation paths must cancel it, and repeated evaluations must not duplicate it.
   - Before dispatch, recheck pending ownership, meeting identity, invalidation epoch and lane availability; coach additionally checks active state, context revision, coach setting and answer priority.
   - Pause/reset/identity invalidation releases pending work exactly once. Late replies cannot dispatch or mutate a request. Timeout/failure continues without evidence under existing policy.
   - Pass frozen evidence through `pullSources` so `sourcePull.pastMeetings` records what actually reached the prompt.
   - More detail retains original persisted evidence. Capture and audience receive no new retrieval in this slice.

4. **essential — Resolve measured latency failures within the retrieval boundary.**
   - First measure the distinctive query against the same live-size copy.
   - If deadlines still fail, inspect query plans and stage times for transcript search, summary search and neighbor reads. Change the live-only query shape, use selective identifier/topic combinations, and bound candidate work before expensive ranking where recall permits.
   - Add an index only when the plan shows a missing access path and measurements establish its benefit. Existing `(meeting_id, t_start_ms)` indexing already covers temporal neighbor access.
   - Preserve all frozen positive and negative checks after each optimization. A small output `LIMIT` does not prove bounded BM25 work.
   - Do not raise deadlines, move SQL onto the main thread, remove eligibility filters or silently accept missing positives.
   - If meeting both latency and recall requires a broader index/cache redesign, report the remaining failure and re-plan that work. This prototype is not complete merely because timeout handling remains safe.

5. **essential — Validate and document the bounded result.**
   - Update replay parity for typed/coach and shared query inputs.
   - Run focused verification, then independent before/after source, deadline and answer-use checks.
   - Preserve the parent A2 acceptance bar; this repair does not itself certify all other A2 outcomes.

## Tests

Write the reproducing checks first. Synthetic fixtures may test mechanics; acceptance uses real copied data.

- `assistant/relevance/past-meeting-gate.test.ts`: shared spoken identifiers pass; generic/platform overlap, unrelated identifiers and negated subject mentions fail.
- `doc-identifiers.test.ts`: new aliases work without changing existing reference exclusions.
- `db/repos/history/live-match.test.ts`: quoted phrase alternatives, punctuation, bounded expansion and no raw user-controlled FTS grammar.
- `history/live/live.test.ts`: filler does not displace distinctive terms; spoken queries discover matching candidates; scope, neighbor bounds, deduplication and rendering remain intact.
- `manual/manual-admission.test.ts`: typed evidence reaches the builder; pending admission excludes duplicates/capture; timeout proceeds empty; invalidation prevents stale dispatch and releases ownership.
- `coach/coach-coordinator.test.ts`: retrieval occurs once; answer preemption, context change and cancellation suppress stale dispatch.
- `suggestion/source-pull.test.ts`: typed/coach provenance matches attached evidence; More detail does not retrieve again.
- Existing Answer now/speculation tests: frozen evidence and request equality remain unchanged.

## Verification

Implementer verification is the **fast gate plus focused tests**, not a full suite or packaging campaign:

- `npm run gate`
- `npm test -- src/main/services/assistant/relevance src/main/services/history/live src/main/db/repos/history src/main/services/meetings/assist/manual src/main/services/meetings/assist/coach src/main/services/meetings/assist/suggestion/source-pull.test.ts`
- Run the existing automatic answer-race/speculation tests affected by retrieval-signature or reservation changes.
- Before pushing: `dk check`; follow `docket guide` before the first item write, claim the work and release it when finished.

The validator runs `npm run build` on each measured SHA to obtain the production worker under the matching Electron/native ABI. No installation is required.

No code, builds, tests or measurements were performed during planning.

## Validation

Independent validator: `C:/Users/dirty/.claude/agents/validator.md`.

**Frozen source checks**

- **Claim:** Relevant historical evidence reaches the five target requests while meeting 72 remains free of historical pulls.
- **Metric:** Expected-source inclusion, actual included passage and `sourcePull` per request.
- **Method:** Use the unchanged `scripts/eval/rubrics/a2-manifest.json` and frozen database hash `41635df27bf91fe42f6822f3d3db48ceaf7302812f7fc7f66bf42640e447cc50`. Run production-builder replay for baseline and candidate with the same driver. Check actual passage content, not merely a meeting title.
- **Runs:** One deterministic replay per SHA.
- **Target:**

  | Request                  | Required source                                                                               |
  | ------------------------ | --------------------------------------------------------------------------------------------- |
  | 71:853                   | Meeting 59 timestamp-conflict/drift evidence around 636/1669 seconds                          |
  | 71:855, 856, 857         | Meeting 23 authentication evidence, including the relevant transcript or summary auth passage |
  | 71:869                   | Meeting 56 emergent-work-request evidence around 164–642 seconds                              |
  | Meeting 72 non-writeback | Zero past-meeting pulls on all 41 requests                                                    |
  | Meeting 72 writeback     | Zero past-meeting pulls on all six requests                                                   |

  Require **5/5 positives**, both zero-pull groups, and unchanged meeting-72 reference exclusion.

- **Baseline:** pending.

Existing replay command, run separately for each SHA:  
`powershell -NoProfile -ExecutionPolicy Bypass -File scripts\eval\relevance\work-meeting.ps1 -Refs 97a71f7 -Runs 1 -Source C:\Users\dirty\projects\sanas\.tmp\diag2\sanas.db -DryRun`

**Live-size deadline checks**

- **Claim:** Useful historical evidence survives the existing deadlines on owner-scale data.
- **Metric:** Unclamped request-to-reply milliseconds, worker query milliseconds, frozen-result status, expected-source delivery and timeout counts.
- **Method:** On Valhalla, use the frozen installed-size copy with each SHA’s production `HistoryWorker` and `freezeEvidence` under Electron. Replay the frozen exchanges through production query policy. Measure every positive at both 10 and 25 ms; exercise all 47 negative requests too. Separate first query after worker readiness from warm queries. Record startup-unavailable and busy-worker behavior separately.
- **Method:** Capture raw worker completion independently of `freezeEvidence`: its `waitMs` is clamped, and timed-out replies lose their reported query duration. Neither field alone establishes deadline success. Wait for completion/recycling before the next isolated latency trial.
- **Method:** Proposed driver invocation: `node scripts/eval/relevance/past-meeting-latency.mjs --refs 97a71f7 --database <frozen-installed-copy> --runs 3`. Compare with the identical driver/data and both SHAs, interleaving runs. The driver records archive/build identity and closes every worker.
- **Runs:** Three per SHA, reporting first-ready and warm results separately.
- **Target:** Every tested positive delivers its expected evidence before the applicable 10/25 ms freeze; zero late evidence enters prompts. Report median, range and timeout counts without hiding misses. Cold or busy fail-empty behavior remains an explicit existing limitation.
- **Baseline:** pending; required before repair implementation.

**Answer use and parent acceptance**

- **Claim:** Retrieved history contributes relevant substance to answers on the frozen positive exchanges.
- **Metric:** Validator-inspected use of retrieved facts, with passage provenance.
- **Method:** Run the existing production-builder replay without `-DryRun`, three interleaved runs per SHA with identical approved evaluation configuration. Inspect the five positives against retrieved passages; reference-document keyword overlap alone is insufficient evidence of historical use. Preserve the parent manifest’s complete-fact and per-fact scoring.
- **Runs:** Three per SHA.
- **Target:** Relevant retrieved substance is used without unsupported historical claims. Parent A2’s ≥90% mapped-fact coverage and no per-fact regression remain required for overall A2 sign-off.
- **Baseline:** pending.

## Docs

- `STRUCTURE.md`: document the historical identifier gate, specialized live-query compiler and extracted manual admission.
- `docs/ARCHITECTURE.md`: four retrieval lanes, frozen exchange ownership and unchanged deadlines.
- `docs/GOTCHAS.md`: spoken-form discovery must accompany gating; synchronous replay and clamped wait metrics cannot establish latency.
- `docs/DECISIONS.md`: replace the accepted zero-history-pull limitation with the measured repair and its remaining boundaries.
- `docs/FEATURES.md`: relevant history can inform typed and Next point requests.
- Parent plan: record independent baseline/comparison reports without editing the frozen manifest.

## Open questions / assumptions

- **Document drift:** the worktree parent plan lacks later rulings. This spec uses the canonical `C:/Users/dirty/projects/sanas/docs/plans/relevance-ask-chat-screenshots.md` and canonical `.tmp/rv/a1a2-validator.md`. “Amendment 8” is the extra Chosen-scope **A2 bar amendment**; no literal numbered Amendment 8 was found.
- **Source interpretation:** require meetings **59, 23 and 56** as named in this brief; do not substitute the older validator’s alternative sources to weaken acceptance.
- **Timing assumption:** Next point inherits the automatic 10 ms budget; typed inherits the requested-answer 25 ms budget.
- **Missing evidence:** an UPHELD challenge and fresh 97a71f7 live-size baseline remain prerequisites. Missing or inconsistent copied data makes that validation leg inconclusive.
- **Out of scope:** reference section ranking or whole-document redesign, Notes cleanup, chat persistence/steering, screenshot behavior, privacy classification, new capture/audience retrieval, library search redesign, embeddings, background indexing and deadline increases. These remain separate parent-plan work, not dropped owner asks.
