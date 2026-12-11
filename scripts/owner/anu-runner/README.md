# ANU CI runner for Sanas

Self-hosted GitHub Actions runner `anu-sanas` for `dirtyredz/Sanas`, ported from Family HQ's installer (ADR 2026-12-10 in `docs/DECISIONS.md`; owner ruling 2026-11-25: CI runs on ANU, not GitHub-hosted runners). Labels: `self-hosted, Windows, X64, sanas-ci`; workflows use `runs-on: [self-hosted, Windows, X64, sanas-ci]` and `shell: bash` (Git Bash).

| What                                                                                                          | Where                                                                                                      |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Toolchain (Node 22, PortableGit; pins and SHA-256 in `toolchain.json`)                                        | `C:\Tools\sanas-ci`                                                                                        |
| Runner app, work dir `w`, caches (`cache\npm`, `electron`, `electron-builder`, `runs`), temp `t`, hooks, logs | `G:\sanas-ci`                                                                                              |
| Service                                                                                                       | `actions.runner.dirtyredz-Sanas.anu-sanas`, automatic start, runs as the standard local account `sanas-ci` |
| Per-runner environment                                                                                        | `G:\sanas-ci\runner\.env` and `.path` (the machine PATH/environment is never edited)                       |

Hooks (`hooks/`): `job-started.ps1` waits for >= 8 GB free RAM, CPU < 50 % and at most one other `Runner.Worker` (up to 90 min), then runs the job at BelowNormal; `job-completed.ps1` stops leftover processes from our tool folder, empties the temp dir `t` and deletes npm/Electron cache files not used for 30 days. The run store (`cache\runs`) is pruned by `scripts/ci/run-store.mjs`, never by the hook.

Modules (dot-sourced by the `setup-runner.ps1` coordinator): `runner-context.ps1` (fixed identities, path guard), `toolchain.ps1` (pinned tools, obsolete-dir cleanup), `host.ps1` (account, ACLs, registration, .env/.path, service), `verify.ps1`. Logging, redaction and the final status line come from `owner-run.ps1` in this folder (a verbatim copy of the owner-run 1.1.0 template; the repo's own `scripts/owner/owner-run.ps1` is a different API). Node is owned here: workflows do not use `actions/setup-node`; `.github/actions/node-setup` only asserts Node 22 is on the runner PATH.

Native modules: `npm ci` in the release build runs `electron-rebuild` for better-sqlite3, which normally downloads a prebuilt binary. If it falls back to node-gyp it needs the machine's Visual Studio Build Tools and a Python 3 (ANU has both machine-wide for Command Deck); see `docs/GOTCHAS.md`.

## Install, verify, change

Run from the owner PC (the agent runs it; nothing needs the owner). Without `-Apply` the script is a dry run and changes nothing:

```text
scp -r scripts/owner/anu-runner anu:G:/sanas-ci-stage/
ssh anu 'powershell -NoProfile -ExecutionPolicy Bypass -File G:\sanas-ci-stage\anu-runner\setup-runner.ps1'
gh api -X POST repos/dirtyredz/Sanas/actions/runners/registration-token --jq .token | ssh anu 'powershell -NoProfile -ExecutionPolicy Bypass -File G:\sanas-ci-stage\anu-runner\setup-runner.ps1 -Apply -TokenFromStdin'
ssh anu 'powershell -NoProfile -ExecutionPolicy Bypass -File G:\sanas-ci-stage\anu-runner\setup-runner.ps1 -Verify'
gh api repos/dirtyredz/Sanas/actions/runners
```

Re-running `-Apply` is idempotent (missing tools installed, hooks and `.env` rewritten, the service re-created with a fresh account password; the token is only needed while the runner is unregistered). Logs: `G:\sanas-ci\logs\setup.log`.

## Never touch

Plex, `E:\`, `C:\ProgramData\CommandDeckCI`, the `cd-ci` account, `G:\ci`, `G:\family-command-center-ci` (anu-mcp), `G:\family-hq-ci`. The script refuses those paths. The runner is one slot: CI and release jobs queue behind each other (and the `release` concurrency group).

## Release smoke is local

The packaged Electron smoke does not run on ANU (no desktop session) or hosted. Before dispatching a release, on Valhalla: `npm run dist` then `pwsh -NoProfile -File scripts/release/smoke/smoke.ps1`, which must print `OK packaged smoke`.
