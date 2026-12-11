## Owner asks (verbatim)

| #   | Owner's words                                                                                                | Source                         | Check                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | "CI runs on ANU, not GitHub-hosted runners"                                                                  | ruling 2026-11-25, dk-fd1e51a5 | No `ubuntu-latest`/`windows-latest` in `.github/workflows`; first push-triggered ci.yml run goes green on runner anu-sanas |
| 2   | "There is other work outside of commands deck, review the current priority projects and see what we can do." | Skippy brief 2026-12-10        | P1s triaged; agent-finishable parts built                                                                                  |

## Plan: CI and release on the ANU runner (dk-fd1e51a5)

Goal: move ci.yml and release.yml to the self-hosted runner `anu-sanas` (labels self-hosted, Windows, X64, sanas-ci), copying family-command-center's pattern (scripts/owner/anu-runner).
Files/area: .github/workflows/_, .github/actions/node-setup, scripts/ci/run-store.mjs, scripts/owner/anu-runner/_, docs.
Acceptance: no hosted runner in workflows; setup dry run OK on ANU (done); runner online (done); push-triggered ci.yml green on anu-sanas.
Out of scope: Electron packaged smoke on ANU (stays a local Valhalla step per the 2026-11-05 ruling and supervisor ruling 2026-12-10).
Verification: `npm run gate`, YAML parse, PowerShell parse, scripts/ci vitest, ANU dry run.
Validation: none for the diff (infra); post-apply check = first ci.yml run on anu-sanas.

## Plan: empty-completion evidence logging (dk-d8dd4a56, diagnostic part)

Goal: log stop_reason and usage counts when a completion ends with no visible text, and attach them to the final "Answer budget used up" error.
Files/area: src/main/services/assistant/provider/{claude.ts,empty-answer-evidence.ts}, contracts/completion-result.ts.
Acceptance: faked-client tests for first-empty-then-success and two-empty-throw paths; retry behaviour unchanged.
Out of scope: any live API run (held pending owner OK + cost estimate), retry changes.
Verification: `npm run gate` + provider tests.
Validation: none (diagnostic logging; the held live re-run measures the root cause later).
