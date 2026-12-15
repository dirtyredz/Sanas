---
id: dk-931acd0c
type: task
created: 2026-12-14
status: todo
since: 2026-12-14
area: structure
priority: P2
rank: zzzzzzzzzzzzzzzzzzzzzzzzzzzn
parent:
fixes: []
blocked_by: []
relates: []
---
# Lens: MeetingChat should own the admitted turn; ChatRun sends deltas by turn ID

chat-requests.ts:127 both keep mutable copies of the reply. Deferred: refactor, no failure yet.
