---
id: dk-2dc5ba0e
type: task
created: 2026-12-03
status: todo
since: 2026-12-03
area: structure
priority: P2
rank: zzzzzzzzzzzzzzzzzzzzzzzzzn
parent:
fixes: []
blocked_by: []
relates: []
---
# Move SQL out of eval/owner scripts into db/repos (review round 1 deferral)

Structure review (2026-12-03) P1 by abstraction+topology lenses: scripts/eval/relevance/dataset.ts:181, scripts/owner/constellation-notes-cleanup.cjs:34 and constellation-notes-trim2.cjs:32 embed SELECT/UPDATE outside src/main/db/repos/. Deferred (non-shipping dev/owner tooling, no concrete reachable failure; prototype mode): add connection-injected repo functions (eval snapshot reader, guarded job-notes update) and keep scripts to orchestration. Also scripts/eval/relevance/work-meeting.ps1:54 reads the app's Anthropic key from settings.json and exports it to the vitest process; route live eval through a main-process entry point or make it opt-in with a cost estimate (owner: any live run needs OK + cost estimate first).
