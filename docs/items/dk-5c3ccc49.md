---
id: dk-5c3ccc49
type: bug
created: 2026-12-04
status: todo
since: 2026-12-04
area: window
priority: P2
rank: zzzzzzzzzzzzzzzzzzzzzzzzzy
parent:
fixes: []
blocked_by: []
relates: [dk-e5ea0cd5]
---
# Main window header can slide under the caption buttons when crowded

From the 2026-12-01 commit 4fe3c30 on branch fix/header-clip-icon (the header part, not the icon). On main, src/renderer/src/app/styles/shell.css still pads the right edge with env(titlebar-area-width) (about line 20) but only has 900px and 640px media queries; the 1240px and 1000px shedding rules from 4fe3c30 are missing, so a crowded header can still clip under the caption buttons. Seen from CSS only, not reproduced in the running app. Reproduce at ~1000-1240px window width first, then re-do against the reworked header. The icon half of 4fe3c30 landed separately (feat/app-icon).

## Notes

### 2026-12-30T03:23:12.943Z · open · agent

The header fix waits on branch work/dk-5c3ccc49/s1 (c941894) for an on-screen before/after check; it is not in this release.
