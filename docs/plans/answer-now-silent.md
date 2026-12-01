# Answer Now silent no-op fix (ANSWERNOW-01)

## Owner asks (verbatim)

| #   | Ask                                                                           | Check                                                                                                                                                                                             |
| --- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | "at some point during my meeting the sanas answer now button stopped working" | Answer Now never silently does nothing: a press after an auto answer has settled (>10 s) starts a fresh answer; a press while the slot is busy tells the user; every press logs one outcome line. |

## Chosen scope

S1 (10 s reuse window + per-press outcome log) and S2 (outcome over IPC, overlay busy notice). Deferred: queueing a busy press; "owner spoke since card settled" trigger.

## Diagnosis

.tmp/diag/answer-now-report.md (Opus, read-only). Two silent paths: re-show of an already-visible card within 90 s; drop while Detail/Ask holds the request slot. Repro tests .tmp/diag/answer-now.repro.test.ts.

## Validation

- Metric: a press after the auto answer has settled starts a new answer (0 new answers on baseline); a busy press yields outcome `busy` and a log line (0 events on baseline).
- Method: the validator runs the repro tests (.tmp/diag/answer-now.repro.test.ts with vitest.repro.config.ts) and the new answer-now.test.ts in two throwaway worktrees: baseline 31b5568 (repro must FAIL / old behaviour) and HEAD ede97d3 (must PASS).
- Target: baseline shows the silent no-op; HEAD does not.
- Post-apply (named check ANSWERNOW-01, installed build, pending): after release, press Answer Now on the installed app >10 s after an auto answer and see a `[sanas] answer-now {"outcome":"started"}` line in the real log.
