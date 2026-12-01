## Owner asks (verbatim)

| #   | Ask                                                                                                                                                              | How satisfied                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1   | Skippy (owner decision relayed 2026-11-30): "build and install the app the way Sanas normally delivers, so the owner is on the build with the Reference doc tab" | Unblocks the normal release → install path, which a pre-existing bug broke. No other scope change. |

Mode: prototype / hotfix. Light, one developer-light, fast gate.

## Goal and scope

Release run 46547875773 failed in the `version` job: `ERR_MODULE_NOT_FOUND: js-yaml` imported from `scripts/release/publish/repo.mjs` (commit 5d84856 added the import; that job runs no `npm ci`). Make `repo.mjs` use Node builtins only; add a regression test that the modules `version.mjs` loads import only `node:` builtins/relative files; record the constraint in docs/GOTCHAS.md. No workflow edits, no new dependencies, no other job changes.

## Validation

- **Baseline (pre-change, measured):** HEAD 9645d3e. Release run 46547875773 (https://github.com/dirtyredz/Sanas/actions/runs/46547875773): `version` job FAILED with ERR_MODULE_NOT_FOUND js-yaml; `build` and `publish` skipped; latest published release stayed v0.1.21.
- **Why post-apply:** the outcome (the hosted `version` job runs) can only be observed on a real workflow dispatch; the builder's clean-environment run is supporting evidence, not the check.
- **Named post-apply check REL-FIX-01 (pending until it passes):** after push and green CI, run `scripts/release/publish/start.ps1` (dry-run, then real). Pass = the new release run's `version` job succeeds (allocates the next version after v0.1.21), `build` and `publish` run, and the draft is published as a stable release whose tag targets a commit containing 715d69f. Evidence = run URL + job conclusions + tag commit, reported by the lead from `gh`, not by the developer.
