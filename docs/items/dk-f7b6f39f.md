---
id: dk-f7b6f39f
type: task
created: 2026-12-03
status: dropped
since: 2026-12-10
area: ci
priority: P2
rank: zzzzzzzzzzzzzzzzzzzzzzzzzw
parent:
fixes: []
blocked_by: []
relates: []
---
# release.yml runs on GitHub-hosted runners; move release/CI to the ANU self-hosted runner per the 11-25 ruling

release.yml (ubuntu-latest, windows-latest) and likely ci.yml use GitHub-hosted runners. Owner ruling 2026-11-25: CI/release/validation jobs target ANU self-hosted runners; nothing may depend on hosted runners or a budget raise. Packaged smoke / installed checks stay off ANU per the 11-05 ruling where they need Electron on the owner's machine. Noted while shipping v0.1.25 (run 47057961784).
