---
id: dk-0e9ceca7
type: task
created: 2026-12-10
status: todo
since: 2026-12-10
area: docs
priority: P2
rank: zzzzzzzzzzzzzzzzzzzzzzzzzz
parent:
fixes: []
blocked_by: []
relates: []
---
# Docs staleness after CI→ANU + logging batch (review P2s)

Review P2s (Sol structure-reviewer, 2026-12-10), all stale docs:
- STRUCTURE.md: add enforced-home entries for scripts/ci/ and scripts/owner/anu-runner/; fix obsolete Node/cache action description (~line 400); list provider/empty-answer-evidence.ts (~line 275).
- README.md:63 still says release workflow runs packaged smoke (line 71 says manual); docs/GOTCHAS.md:~595 still describes Linux CI and workflow smoke.
- docs/plans/as9-unprompted.md:31 says the diagnosis challenge is missing; it was UPHELD (narrowly, not proven sufficient for <=5
- README/GOTCHAS: Valhalla has no pwsh; the local steps (smoke.ps1, start.ps1) run under Windows PowerShell 5.1 (powershell -NoProfile -ExecutionPolicy Bypass -File ...). Verified 2026-12-10 for smoke.ps1 and start.ps1.
