---
id: dk-576cfecb
type: task
created: 2026-12-14
status: done
since: 2026-12-14
area: validation
priority: P2
rank: zzzzzzzzzzzzzzzzzzzzzzzzzzzzw
parent:
fixes: []
blocked_by: []
relates: []
---
# Navigation evidence: compare destination answer ID before/after click

overlay-page-script.mjs:76 uses answer length/history count; a live context update could false-PASS. Capture intended destination id pre-click and verify it becomes selected. Sign-off round 2 P0, overruled to P2 by owner 2026-12-14.
