---
id: dk-fde1d6d4
type: task
created: 2026-11-02
status: todo
since: 2026-11-02
area: rehearsal
priority: P2
rank: zzzzzzzzzzzzzzy
parent:
fixes: []
blocked_by: []
relates: [dk-50c47b5d]
---
# Accept in-app mock interviews with real devices and paid providers

Owner-only acceptance of the in-app Mock interview feature (implementation dk-09b23dd5). From this worktree run npm run dev in a real terminal after closing other Sanas instances; this uses normal userData and saved app keys. Open Mock interview, choose Job interview or Client Q&A and a job, use headphones, then Start. Verify automatic This PC mic/loopback capture, separate window persona/captions/status, local Windows speech on default output reaching loopback, owner mic identity, adaptive follow-ups, skip/end/dismiss controls, window-close and library-close cleanup, real Screen capture with overlay on the interviewer display, and saved Practice transcript/suggestions/summary/results. Verify normal history/Search/Ask exclude practice while past practice sessions expose complete records and latency/outcome evidence. Check v8 migration/backup on the owner Electron build. The old -Tier live launcher is retired. Free stubbed/provider/finals/SQLite tests and canned rehearsals do not establish actual voice/device/provider quality. No implementation agent should fetch keys or start a real mic session.

## Notes

### 2026-12-22T08:50:30.678Z · open · agent

Sweep 2026-12-22 (code read only, not device-checked): appears built (e359c1a, v0.1.31, src/main/ipc/mock-interview/mock-interview.ts:17, docs/REHEARSAL.md:78). Step left: Run Job interview and Client Q&A with headphones, real mic and loopback, saved provider keys, and the interviewer display. Verify speech, captions, speaker identity, adaptive follow-ups, controls and close cleanup, screen capture, Practice records and exclusion from normal History/Search/Ask, and the v8 migration and backup on the owner Electron build.
