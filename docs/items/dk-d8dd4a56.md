---
id: dk-d8dd4a56
type: task
created: 2026-12-03
status: verify
since: 2026-12-27
area: assistant
priority: P1
rank: zzz
parent:
fixes: []
blocked_by: []
relates: []
---
# Live-check 0982fd1: empty 'Answer budget used up' retry (72:891)

0982fd1 (provider/claude.ts) retries once at 3x max_tokens, effort low, when a completion stops on max_tokens with no visible text. Unit-tested with a faked client only (retry once, two empty stops throw after 2 calls, no loop). NOT validated live: the 15-run re-run of manual request 72:891 died on the API usage limit (HTTP 400). Before: 4/15 empty at ba94d71. Root cause unconfirmed (thinking tokens sharing the 1200 budget is the hypothesis; failure path saves no stop_reason/usage, add that logging). Live re-run: 15 runs of the 72:891 leg (~12 min, see .tmp/handoff-a2-past-meeting.md). Needs the owner's OK plus a cost estimate first. Note the retry applies to all provider callers.

## Notes

### 2026-12-22T08:50:27.016Z · open · agent

Sweep 2026-12-22 (code read only, not device-checked): appears built (0982fd1, fc2deab, v0.1.31, src/main/services/assistant/provider/claude.ts:108 and :181). Step left: Approve the cost estimate and authorize 15 paid live replays of manual request 72:891.

### 2026-12-23T15:01:47.775Z · open · agent

WIP reconcile 2026-12-23: Pending: released (0982fd1, fc2deab); 15 paid live replays of 72:891 need owner OK on cost.
