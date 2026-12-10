---
id: dk-fd1e51a5
type: task
created: 2026-12-04
status: todo
since: 2026-12-04
area: release
priority: P1
rank: zzzn
parent:
fixes: []
blocked_by: []
relates: []
---
# Move Sanas CI and release workflows to ANU self-hosted runners


Owner ruling 2026-11-25: CI runs on ANU, not GitHub-hosted runners. .github/workflows/ci.yml (ubuntu-latest) and release.yml (ubuntu-latest x3, windows-latest for the build/smoke job) still use hosted runners. Move them to ANU self-hosted runners, using anu-mcp (zero-setup access; anu_projects/anu_sync/anu_run) and command-deck's ANU runner setup as the pattern. Follow the ANU sharing rules (G:\sanas-ci\, BelowNormal, README, no machine PATH edits, concurrency limits). Electron/installed/release smokes stay off ANU per the 2026-11-05 ruling, so decide where the windows packaged smoke runs. Test everything locally first (2026-11-26 ruling). Not blocking the 2026-12-04 release.

Folded from dk-80a65833 / dk-f7b6f39f: filed during artifact-quota cleanup (retention-days: 1 added in 465d1eb); seen while shipping v0.1.25 (run 47057961784).
