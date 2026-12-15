# Validator compare report: overlay chat increment 2, §D attachment fidelity and privacy

Mode: compare. Validator: independent (Opus 5.5). Before SHA: 2ca19be (baseline per plan, not re-measured). After SHA: 7a32cf93c90f78a3fc5ebab7679fead487a5d893 (main; increment 2 = 007c86b + b35a75d, ef35ddf, 6c59ae5 + work/inc2-p2 787bf1e).
**VERDICT: PASS (increment 2 scope: 4 of 4 built sources).** All four built sources reach the provider as exactly one image per accepted action, with the selected material only. The 5xx is not resent. Tokens are single-use and the window token expires at 60 s. Nothing raw is retained, and the owner's Markdown export after Stop contains no image data and no private steering, pin or attached-question text (0 marker hits). The overlay is invisible to a separate desktop-capture observer. In the owner-approved real-provider phase (5 real calls, 2026-12-15 10:43-10:44 AM CT), the real model named each image's unique detail for all four sources, and the text control answered correctly. Documents, slides and regions remain n/a (increment 3, still open), so the plan's 7-of-7 Target is not claimed.

Scope: increment 2 built 4 of the 7 §D sources. Documents, presentation slides and selected regions are **n/a: increment 3, still open** (not PASS, not FAIL). The plan's Target says 7 of 7. This report claims 4 of 4 for increment 2 only.

## Method and environment

- Valhalla, `npm ci && npm run build` in a throwaway worktree at the after SHA (`electron-vite build`, EXIT 0). The built app ran via `electron.exe . --dev-user-data=<isolated profile> --remote-debugging-port=9333`, one Electron at a time. The installed app and the real profile/sanas.db were never touched.
- Stub legs: no real keys and no real provider calls (the real phase is described separately below). The isolated profile holds dummy keys. Provider endpoint: `ANTHROPIC_BASE_URL` points at a local recording stub (`.tmp/validator/inc2-d/stub/server.cjs`). The stub records every request (headers minus auth, body, image blocks with decoded sha256, size and dimensions) and answers with a minimal stream. `/__ctl/fail-next` forces a 503.
- **Harness seam:** a `NODE_OPTIONS=--require dg-redirect.cjs` shim redirects only the Deepgram streaming socket to the stub's fake STT, so a meeting can start without a real STT key. No tracked source was changed.
- Driving: real UI clicks through CDP (composer buttons, Grab menu, Send). The native file dialog was driven with Win32 messages. Token checks used the overlay's own `window.sanas.screenCapture` / `chat.send` IPC, the same calls the composer makes.
- Test material contains unique words: `file-zebra.png` (900x500), `file-ocelot.jpg`, `clip-mango.png` (800x400), the test window `VALIDATOR-WINDOW` "QUASAR-3392", and a display-covering window `VALIDATOR-DISPLAY` "NEBULA-7718".

## Per-source results (stub recording)

| Source                    | Preview chip                                     | Requests / image blocks per accepted action | Fidelity                                                                                                                                                        | Result |
| ------------------------- | ------------------------------------------------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| PNG file (picker)         | yes (`shots/04`)                                 | 1 / 1 (req #1)                              | 900x500, pixel-identical to source (mean abs diff 0.0000, max 0, 0/450000 px > 8). Re-encoded 15418 -> 14946 B                                                  | PASS   |
| JPEG file (picker)        | yes (`shots/02`); Remove cleared it (`shots/03`) | 0 (removed before send)                     | JPEG not sent end-to-end (see Not measured)                                                                                                                     | n/a    |
| Clipboard image paste     | yes (`shots/06`)                                 | 1 / 1 (req #2)                              | 800x400, pixel-identical to source (mean 0.0000, max 0, 0/320000)                                                                                               | PASS   |
| Whole display grab        | yes (`shots/15`)                                 | 1 / 1 (req #6)                              | 1429x804. The centre crop shows "NEBULA-7718" (`shots/16`); 95.4% of sampled pixels are the test pattern. Full image deleted (privacy rule), sha256 8d05c855... | PASS   |
| Application window grab   | yes, "Window · VALIDATOR-WINDOW" (`shots/13`)    | 1 / 1 (req #5)                              | 1568x730, shows "QUASAR-3392" and only that window (`stub-rec/images/req-5-img-1.png`)                                                                          | PASS   |
| Document / slide / region | n/a: increment 3, still open                     |                                             |                                                                                                                                                                 | n/a    |

Pixel tolerance: mean absolute channel difference <= 2.0 (0-255) and 0 pixels differing by more than 8. Both compared images matched exactly.
Earlier whole-display grabs (reqs #3 and #4 in the first session) captured the owner's screen rather than the test window, because the test window never painted. They count only toward request counts. Both images and their request bodies were deleted after hashing (`notes-continue.md`).

## Provider-attempt counts and tokens

| Check                                                 | Observed                                                                                                         | Target                     | Result |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------- | ------ |
| File picker cancelled                                 | 0 requests                                                                                                       | 0                          | PASS   |
| JPEG attached then removed                            | 0 requests                                                                                                       | 0                          | PASS   |
| Each accepted image send (8 requests over 2 sessions) | 1 request, 1 image block each                                                                                    | <= 1 image per call/action | PASS   |
| Forced 503 on a window-image send                     | 1 request (#8, 503); app diagnostics attempts=1 retries=0 outcome=error; count still 8 30 s later; chip consumed | no automatic resend        | PASS   |
| Window token reused (fix 787bf1e)                     | second attach refused "That window is no longer available — choose it again."; 0 requests                        | rejected                   | PASS   |
| Window token expiry (one list, two test windows)      | 55.8 s: accepted; 62.0 s: refused (`leg3b-expiry.json`); WINDOW_CHOICE_TTL_MS = 60000                            | expires at 60 s            | PASS   |
| Consumed attachment token resent                      | first send accepted (req #7); resend refused `attachment-expired`; count 6 -> 7 only                             | rejected                   | PASS   |
| Unintended captures                                   | 0. Every provider request matches one explicit Send; attach-only, rejected and expired actions sent nothing      | 0                          | PASS   |

Composer draft tokens have no TTL by design: they live until sent, replaced or discarded, in main memory only. The 60 s expiry applies to window-choice tokens.

## Privacy inspection after Stop

Meeting stopped through the UI (status idle) and Electron closed gracefully. Inspected disposable copies only.

- Byte scan of every file in the isolated profile copy: DB, Local Storage, caches, `logs/sanas-main.log`, settings. Also the app's stdout/stderr logs. Searched for PNG/JPEG magic, base64 `iVBORw0KGgo` / `/9j/`, `data:image/`, and 48-char base64 slices of each recorded image. **0 hits.**
- DB copy (read-only): 6 suggestion rows store the kind markers only, `[Screen capture]` x5 and `[Attachment]` x1, with no image content. The one value over 2000 chars is a grounding system prompt (3731 chars, text). Chat text is not persisted ("Chat isn't saved").
- Exports: none in this session (summary email off). The Markdown export was inspected in a follow-up run; see "Export inspection" below.
- Result: zero retained raw private inputs. **PASS.**

## Export inspection (follow-up, sign-off P0)

Run 2026-12-15 10:53-10:57 AM CT. The build came from a fresh throwaway worktree of 7a32cf93c90f78a3fc5ebab7679fead487a5d893 (`npm ci` + `npm run build`, EXIT 0; removed afterwards). It used the same isolated profile with dummy keys, the recording stub via `ANTHROPIC_BASE_URL` and the Deepgram fake-socket shim. There were no real provider calls and no real keys.

Method:

1. Meeting 4 was started with the UI's "Start listening".
2. Through the overlay chat IPC (the calls the composer makes):
   - (a) a pin `VALPIN-WALRUS-8834 …` and a steering message `VALSTEER-PELICAN-5521 …` (turn 1, stub req #9);
   - (b) `file-zebra.png` attached through the file picker with the question `VALFILEQ-OTTER-2290 …` (turn 2, req #10, 1 image);
   - (c) a grab of the dedicated test window `VALIDATOR-WINDOW` (exact title match, no owner windows) with the question `VALWINQ-HERON-6617 …` (turn 3, req #11, 1 image).
3. All four markers appear in the stub's request bodies, so they did reach the provider as private input.
4. The meeting was stopped with the UI's Stop button.
5. The owner's export path was used: Jobs > Unsorted > meeting > **Export** (`meetings.export` → `exportMeetingMarkdown`), with the native save dialog driven by Win32 messages.

| Check                                                                                                        | Observed                                                                        | Target | Result |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------ | ------ |
| Export produced                                                                                              | `export/meeting4-export.md`: 515 bytes, 509 chars, 30 lines, sha256 `aba95c60…` | exists | PASS   |
| Steering text `VALSTEER-PELICAN-5521`                                                                        | 0 hits                                                                          | 0      | PASS   |
| Pin text `VALPIN-WALRUS-8834`                                                                                | 0 hits                                                                          | 0      | PASS   |
| File-attachment question `VALFILEQ-OTTER-2290`                                                               | 0 hits                                                                          | 0      | PASS   |
| Window-grab question `VALWINQ-HERON-6617`                                                                    | 0 hits                                                                          | 0      | PASS   |
| Marker words alone (PELICAN, WALRUS, OTTER, HERON) and message phrases                                       | 0 hits                                                                          | 0      | PASS   |
| Image data: `data:image/`, `iVBORw0KGgo`, `/9j/`, `base64`, PNG/JPEG magic, slices of the req #10/#11 images | 0 hits                                                                          | 0      | PASS   |
| Chat reply text (`STUB-REPLY`)                                                                               | 0 hits (chat is not persisted)                                                  | 0      | PASS   |

Export content:

- The header and "_No transcript captured._" (the fake STT sends no words).
- Three AI suggestions: "Typed answer", "Attachment answer" and "Screen answer", each with only the stub's suggestion text. There is no "Typed request:" line. Kind appears only as the section label.
- Supplementary: the isolated profile (DB, logs, caches) and the app's stdout/stderr logs contain 0 of the four markers and 0 image signatures.
- Cleanup: Electron, the stub and the test window exited (0 left). The worktree `val-inc2-d4` was removed.

Result: **PASS**. The export exists and contains no image data and no private steering, pin or attached-question text.

## Screen-share exclusion (automated observer)

- Separate PowerShell processes, no person involved. The overlay HWND "Sanas Overlay" (478x578 px at 1420,75) reports `GetWindowDisplayAffinity` = **0x11 (WDA_EXCLUDEFROMCAPTURE)**.
- A non-topmost yellow backdrop window ("BEHIND") was placed under the overlay, so the crop never includes the owner's desktop. GDI BitBlt (`CopyFromScreen`) of exactly the overlay rectangle, taken twice: 97.06% backdrop yellow and 2.64% dark (the BEHIND text). **No overlay pixels.** Evidence: `shots/19-overlay-bitblt-observer.png`, `shots/21-...`.
- Control: PrintWindow (PW_RENDERFULLCONTENT) returned all black for this GPU-composited window, so it cannot serve as the control (`shots/18`). Replacement control, taken at the same moment:
  - The overlay is visible, not minimised, not DWM-cloaked, topmost with alpha 255, and above the backdrop in z-order.
  - The CDP renderer screenshot shows suggestion and chat content (`shots/20`).
- Result: **PASS**. Not used: Windows Graphics Capture and a real meeting client (Teams/Zoom).

## Real-provider relevance phase

Owner approval (2026-12-15 10:03 AM CT, via Skippy): about 5 real AI calls, USD 0.05-0.20. Hard cap 5. **Used: 5 real calls, 0 retries.**

Setup:

- Fresh throwaway worktree of 7a32cf9 (`npm ci` + `npm run build`, EXIT 0; removed afterwards). Same isolated profile.
- Only the answer-provider key was copied (read-only) from the owner's real `settings.json`, plus `Local State`. The Deepgram key and SMTP password stayed dummy, and key values were never printed or logged.
- `ANTHROPIC_BASE_URL` was unset. The Deepgram shim stayed on (fake STT with empty transcripts), so there were **no paid STT calls** and no automatic AI calls.
- The stub's HTTP side received 0 requests. Driving used the overlay's `window.sanas.screenCapture.*` and `chat.send` IPC; the file picker was driven by Win32 messages. Meeting 3 was used.
- Questions named no code, so a correct code in the answer means the model read the image.

| #   | Source                                                | Unique detail                | Real answer (relevant words, verbatim)                                          | Relevant |
| --- | ----------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- | -------- |
| 1   | Text control (no image)                               | 17 x 23                      | "It's 391"                                                                      | yes      |
| 2   | PNG file via picker (`file-zebra.png`, 900x500)       | ZEBRA-4417, triangle count 3 | "The code word is ZEBRA-4417, and the image states a blue triangle count of 3." | yes      |
| 3   | Clipboard image (`clip-mango.png`, 800x400)           | MANGO-6158, room 7B, 14:30   | "The image says MANGO-6158, room 7B at 14:30."                                  | yes      |
| 4   | Application window `VALIDATOR-WINDOW` (sent 1568x730) | QUASAR-3392                  | "The code word is QUASAR-3392."                                                 | yes      |
| 5   | Whole display, primary 1920x1080 (sent 1429x804)      | NEBULA-7718                  | "The code word is NEBULA-7718."                                                 | yes      |

Clipboard: the owner's clipboard was empty before the paste and was restored to empty.

Whole display:

- The owner's desktop was never sent. A borderless topmost window covered the entire primary display, including the taskbar.
- Before Send, a check in the overlay classified every pixel of the draft thumbnail (320x180, same capture as the sent image) against the test pattern (background to black text). Result: 99.95% pattern (29 anti-aliased text-edge pixels off). Send was gated on at least 99.9%; a lower score would have discarded the draft unsent.
- No display image was written to disk.

Call count and usage, from the content-free main-log `latency` lines (`.tmp/validator/inc2-d/real/main-log-real-phase.log`):

- Exactly 5 `kind:run` lines, all `purpose:answer`, each `attempts:1 retries:0 outcome:done`. Stop added none.
- Model `claude-opus-5-5` (effort medium, maxTokens 2400).

| Call        | input    | output  | cache write | cache read |
| ----------- | -------- | ------- | ----------- | ---------- |
| 1 control   | 596      | 145     | 1169        | 0          |
| 2 file      | 1502     | 229     | 0           | 1169       |
| 3 clipboard | 1498     | 191     | 0           | 1169       |
| 4 window    | 2731     | 183     | 0           | 1169       |
| 5 display   | 2872     | 157     | 0           | 1169       |
| **Total**   | **9199** | **905** | **1169**    | **4676**   |

Cost at first-party rates for Claude Opus 5.5 (input $4/MTok, output $20/MTok, 5-minute cache write 1.25x input = $5/MTok, cache read $0.20/MTok):

- Input $0.0368, output $0.0181, cache write $0.0058, cache read $0.0009.
- **Total about USD 0.062**, within the approved USD 0.05-0.20.

Cleanup: Electron, the stub and the test windows exited (verified 0 left). The isolated profile's stub `settings.json` and `Local State` were restored, and a byte scan of all 138 files under `.tmp/validator/inc2-d/` found the key 0 times. The real profile was not written: its `settings.json` was last modified at 9:38 AM CT, before the phase began.

Result: **PASS**. All four built sources give relevant real answers.

## Harness seams (no tracked source changed)

- Stub legs: `ANTHROPIC_BASE_URL` pointed at the local recording stub `stub/server.cjs`, with dummy keys.
- All legs: a `NODE_OPTIONS=--require stub/dg-redirect.cjs` shim redirects only the Deepgram socket to the stub's fake STT.
- Real phase: `ANTHROPIC_BASE_URL` was unset and only the answer-provider key was injected (`stub/real-key.cjs`), then removed. The display safety gate lived in the overlay renderer and was injected via CDP (`real/check.js`).

## Not measured

- Answer relevance through real UI clicks: the real phase drove the composer's own IPC calls, not mouse clicks. The stub legs covered clicks.
- Real-answer relevance for a JPEG file (JPEG was never sent end-to-end).
- A JPEG sent end-to-end (JPEG was only attached and removed).
- Windows Graphics Capture and a real screen-share client.
- Display/window images are upscaled to a 1568 long edge (a 900x420 window becomes 1568x730). This is a token-cost note, not a fidelity failure.
- UX note outside §D: a provider 5xx shows the raw `503 {...}` JSON in both panes (`shots/17`).
- The file-PNG run (req #1) ended `noop` and was not stored, because the stub's reply format lacked the separator (fixture/harness attribution). Its transmission counts are valid.

- UX note outside §D: after Stop, the overlay logged one `chat:get` error ("This meeting is no longer active."), which is benign.

Evidence: `.tmp/validator/inc2-d/` (`notes-continue.md`, `real/r1..r5-*.json`, `real/main-log-real-phase.log`, `stub-rec/requests.jsonl`, `stub-rec/images/`, `shots/`, `leg3b-expiry.json`, `privacy-db.txt`, `export/` (export, turn results, drive scripts), `material/save-dialog.ps1`, `material/*.ps1`, `stub/*.cjs`).
