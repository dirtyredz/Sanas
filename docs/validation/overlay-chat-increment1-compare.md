# Validator compare report — overlay chat increment 1

Mode: compare. Validator: independent (Opus). Before SHA: 2ca19be. After SHA: 6e892f4 (work/overlay-chat-1 HEAD).
**VERDICT: INCONCLUSIVE** (layout measured and meets target; live meeting parts need the installed app and real keys).

## A. Two-pane usability — layout part measured (built Electron app, isolated profile, CDP, viewport emulation)

| SHA                                                                                         | 380x460                                                                                              | 280x230                                                                                                                       |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 2ca19be                                                                                     | 1 pane (Answer), 1 transcript surface, workspace tablist with 5 tabs, composer hidden behind Ask tab | same                                                                                                                          |
| 6e892f4                                                                                     | 2 panes (Suggestions h189 above Agent chat h221), 0 transcript, 0 tabs, 0 unreachable actions        | 2 panes (h85/h106), 0 transcript, 0 tabs, 0 unreachable actions (actions collapse into a visible "Suggestion actions" button) |
| Not measured: real-meeting workflow (composer disabled with no meeting), native resize/DPI. |

## B. Steering responsiveness — not run (needs live STT + answer-model keys; isolated profile has none). Baseline: capability absent.

## C. Continuing steering and expiry — live not run. Offline: `npx vitest run src/main/services/meetings/assist/chat src/main/services/assistant/contracts` = 6 files, 29 tests passed (120 s expiry, replacement, 600-char bound, Clear advances revision and keeps pins, reset never reuses a revision, Clear stops earlier exchanges feeding prompts, Stop/new meeting reset).

## D. Attachment fidelity — n/a (increment 3).

Post-apply closure: B, C and A's real-meeting workflow are measured on the INSTALLED app by `scripts/validation/overlay-steering.ps1` run once by the owner in a real meeting; the validator closes the plan on that result (Skippy ruling 2026-12-14).

## A. Native-window supplement (2026-12-14, validator, candidate b2b3472)

**VERDICT (native layout part): PASS** at forced DSF 1.0 and 1.5, at the machine's real scale (1.25; primary 1920x1080, AppliedDPI 120) and at real 100% on the secondary 2560x1440 display. **INCONCLUSIVE at forced DSF 2.0** for 380x460 and 380x700 (the overlay could not reach those sizes; see below).

Method: `npm run build`; `electron.exe . --dev-user-data=<isolated> --remote-debugging-port=<p> [--force-device-scale-factor=N]`, one Electron at a time. Window resized natively through the app's own path (`window.sanas.overlay.resize` -> main `setBounds`, which the grips use), each size confirmed from the HWND rect (GetWindowRect). Real corner and bottom grips dragged with CDP mouse input move the native window (380x460 -> 280x230 and back; minimum holds). Win32 SetWindowPos changes width only for this frameless window, so it was not used for sizing. Hit-tests via elementFromPoint + overflow-ancestor clipping. Steering-chip cells use the `dev:web` `chat-active` scenario in a real frameless transparent window.

| Scale                             | Size reached (DIP)                                 | Panes px (Suggestions / Agent chat) | Overlap | Transcript | Tabs | H-overflow | Unreachable required actions                                    |
| --------------------------------- | -------------------------------------------------- | ----------------------------------- | ------- | ---------- | ---- | ---------- | --------------------------------------------------------------- |
| 1.0                               | 380x460                                            | 189 / 221                           | 0       | 0          | 0    | 0          | 0                                                               |
| 1.0                               | 380x700                                            | 299 / 351                           | 0       | 0          | 0    | 0          | 0                                                               |
| 1.0                               | 280x230                                            | 84 / 106                            | 0       | 0          | 0    | 0          | 0 (actions collapse to the visible "Suggestion actions" button) |
| 1.5                               | 380x460 / 380x620 (work-area clamp) / 280x230      | 189/222, 263/308, 85/106            | 0       | 0          | 0    | 0          | 0                                                               |
| 1.25 real                         | 380x460 / 380x700 / 280x230                        | 189/221, 299/351, 85/107            | 0       | 0          | 0    | 0          | 0                                                               |
| 1.0 real, secondary display       | all three                                          | 189/221, 299/351, 84/106            | 0       | 0          | 0    | 0          | 0                                                               |
| 2.0 forced                        | 380x460 -> 380x230; 380x700 -> 380x230; 280x230 ok | 84 / 106                            | 0       | 0          | 0    | 0          | 0 at sizes reached                                              |
| Steering chip active, 1.0/1.5/2.0 | all sizes reached                                  | as above                            | 0       | 0          | 0    | 0          | 0 (chip and Clear reachable at every size)                      |

Divider: dragged fully up/down at 380x460, 380x700, 380x620: Suggestions never < 96 px, Agent chat never < 120 px; double-click restores the 0.46 default. At 280x230 the split is fixed at 84/106 by design (182 px < 216 combined minimum).

Forced DSF 2.0 finding (attribution undetermined): on this mixed-DPI desk (primary 120 DPI, secondary 96 DPI) with `--force-device-scale-factor=2` the overlay opens partly on the secondary display; `screen` reports inconsistent values; the first resize moves it to the top of the secondary display and pins its height at 230; the bottom grip cannot grow it. Real DPI on both displays works. Plausibly a forced-scale harness artifact; a real 200% display would settle it. Tracked as a Docket item.

Not measured: a real 200% display; the real-meeting workflow (installed-app run via `scripts/validation/overlay-steering.ps1`); steering chip in the real overlay with a live meeting; the collapsed "Suggestion actions" menu contents; keyboard Tab order (covered by the earlier CDP run). Evidence: `.tmp/validator/native/` in the overlay-chat-1 worktree.

**Native resize supplement: right-edge grip (validator, fe1a82e).** Measured on the real overlay with CDP mouse drags on `.resize-handle.right` and `GetWindowRect` on the native HWND, at forced DSF 1.0 and the real 1.25 scale. Starting at 380x460: drag +80 gave 460x460 (HWND 460x460 px at 1.0, 575x575 px at 1.25); drag -80 returned to 380x460; drag -200 clamped at 280x460 (HWND 280x460 px at 1.0, 350x575 px at 1.25), a further -100 stayed at 280x460. Height held at 460 throughout. At 460x460 and 280x460 Suggestions is 189 px and Agent chat 221 px; 0 overlap, 0 transcript elements or text, 0 tabs, no horizontal scrollers, nothing past the right edge; every enabled action hit-tests ok ("Ask audience"/"Answer now" collapse at 280 wide, as designed). With the earlier corner and bottom measurements all three grips are now measured natively. Probe note: the window must sit away from the work-area right edge or the main-process clamp truncates an outward drag. Evidence: `.tmp/validator/native/right-1.json`, `right-native.json`. VERDICT: PASS.
