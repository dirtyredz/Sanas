---
id: dk-ff7fb30d
type: task
created: 2026-12-15
status: todo
since: 2026-12-15
area: tooling
priority: P3
rank: zzzzzzzzzzzzzzzzy
parent:
fixes: []
blocked_by: []
relates: []
---
# answer-speed-metrics: reuse the in-app median/p90 rule instead of duplicating it

scripts/validation/answer-speed-metrics.mjs duplicates the median/p90 in src/main/services/meetings/assist/latency/latency-summary.ts. Reuse via the rule loader scripts/rehearsal/trials/summarize.mjs uses (lens finding, batch-2).
