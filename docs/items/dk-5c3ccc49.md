---
id: dk-5c3ccc49
type: bug
created: 2026-12-04
status: verify
since: 2027-01-02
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

On-screen check 2027-01-02 (branch e2a57a8 vs main eff9eee), reproduced and passing after the fix. Method: the real renderer on the mock bridge in a hidden Electron window with the app's titleBarStyle/titleBarOverlay (navigator.windowControlsOverlay.visible true, 136px caption area), widths 900, 1000, 1060, 1100, 1140, 1180, 1240, 1300. The crowded state is injected DOM text (meeting pill "Needs attention"); the overlay hotkey is the mock "Ctrl+Shift+Space".
- Before: header controls pass the caption area by 58-118px idle and 36-136px crowded at 1000-1100px; "Mock interview" wraps up to 1140px.
- After: every control ends 12px left of the caption area at all widths, no label wraps, nav never overlaps the actions.
Screenshots and results.json (untracked): .tmp/dk-5c3ccc49/ in the main checkout.

## Notes

### 2026-12-30T03:23:12.943Z · open · agent

The header fix waits on branch work/dk-5c3ccc49/s1 (c941894) for an on-screen before/after check; it is not in this release.
