# Sanas — Gotchas

_Non-obvious traps. Read before touching the related area._

The normal main process writes `sanas-main.log` (plus one rotated `.1` file) under Electron's
`app.getPath('logs')`; on Windows this is normally `%APPDATA%\sanas\logs`. Packaged smoke never
starts this logger or writes there.

## Audio

- **Windows mic exclusivity/quality:** some conferencing apps grab the mic with
  echo-cancellation/AGC processing. Sanas usually runs while the meeting is on a
  _different_ device, but if a meeting ever runs on the same laptop, expect the mic to
  be shared — capture still works, but disable Chromium's `echoCancellation`/
  `noiseSuppression` constraints deliberately or Deepgram gets over-processed audio.
- **AudioWorklet, not ScriptProcessor:** ScriptProcessorNode is deprecated and janky;
  use an AudioWorklet for the downsample to 16 kHz mono.
- **Diarization is per-connection:** Deepgram speaker indices (0/1/2…) are stable only
  within one WS session; a reconnect can reshuffle them. Re-pin "that's me" after a
  reconnect/resume. Mono IDs are now meeting-local: historical pins stay put, while the new
  connection must be confirmed. Do not infer voice continuity from replayed audio.
- **Diarization needs warm-up + sentence-length speech.** 1–4 word alternating
  utterances all collapse to speaker 0 — the model needs a few sentences per voice to
  build fingerprints. Short-fragment tests are the worst case; judge diarization on
  real meetings only. Also keep `autoGainControl: false` — AGC pumping erases the
  level/timbre cues separation relies on.

- **THE LOOPBACK ROUTING TRAP (This PC mode).** Electron's display-media loopback captures only
  the console DEFAULT output device. Windows has a separate COMMUNICATIONS default, and call
  apps (Teams/Zoom/etc.) often play to that one (reported case: the Dell monitor over NVIDIA
  HDMI while the console default was Realtek). Then ch1 is exact digital silence, the mic hears
  the call through the speakers, every voice is labelled Me and no automatic answer fires (seen
  in every Constellation meeting on 2026-10-29). An acquired loopback track is not proof of a
  working signal; the capture warning now says so. Fix: make the call app play to the console
  default device (or set both Windows defaults to the same device); use headphones only after
  confirming the call still reaches loopback; or pick Elsewhere and pin your voice for a new
  meeting.
- **A stereo message without a channel index is "unknown", not the user.** Deepgram events with a
  missing or invalid index become channel -1 and never coach or count as "Me".

## Renderer

- **`electron-vite dev --rendererOnly` still launches Electron.** It skips _building_ main and
  preload, then starts the app from `out/` — windows appear and global hotkeys register. For a
  browser-only preview use `npm run dev:web` (plain Vite + the mock bridge).
- **Renderer CSP is `default-src 'self'`.** A CSS `data:` image (the select chevron) needs the
  explicit `img-src 'self' data:` in `index.html`; remote fonts and scripts are blocked by
  design — keep assets local.
- **State classes vs page roots.** `.live` was once both the Live page's root layout and the
  sidebar's "listening" modifier, which stretched the status dot into a full-height bar. Page
  roots are `*-page`; modifiers (`live`, `active`, `me`, `interim`) stay bare and never carry
  layout.
- **`controls.css` is imported by both windows.** Anything added there reaches the overlay too, so
  library-only rules are class-scoped (`.switch`, `.field-row`, `.badge`, `input.range`) or
  prefixed with `.app` (hover/disabled/invalid states, the drawn checkbox). A bare element
  selector added there restyles the overlay.
- **A new Settings field must be in `settingsPatch`** (`app/settings/frame/settings-draft.ts`).
  Settings saves one patch; a field edited on the page but missing from it looks saved and is
  silently dropped. Capture screen, Ask composer and Answer every question were lost this way
  until 2026-11-01; `settings-draft.test.ts` and the dirty check (which compares that patch)
  now catch it.

## Electron

- **`better-sqlite3` is a native module** — must be rebuilt for Electron's ABI
  (`electron-rebuild` / electron-builder handles it). Version bumps of Electron require
  a rebuild; CI/packaging must not skip it.
- **Content protection covers only the overlay window itself.** `setContentProtection` hides
  the overlay from screen shares, but Chromium draws native `title=` tooltips, `<select>`
  dropdowns, context menus, `<input type=date/color>` pickers and `alert`/`confirm` dialogs
  as separate OS windows that are NOT protected, so they appear in a share. The overlay uses
  `controls/OverlayTip` (in-DOM, clamped to the window) and in-DOM controls only;
  `overlay-app/no-native-popups.test.ts` fails on `title=`, `<select>`, pickers, context-menu
  handlers and native dialogs. The same applies to any other protected window.
- **API keys never in the renderer.** All Deepgram/Anthropic traffic goes through the
  main process. `contextIsolation: true`, `nodeIntegration: false`, no exceptions.
- **The main window's header is its title bar** (`titleBarStyle: 'hidden'` + `titleBarOverlay`).
  Anything inside `.app-header` that should take clicks must be `-webkit-app-region: no-drag` —
  a drag region swallows mouse input, so a new header control that isn't a `button`/`a`/`input`/
  `select`/`[tabindex]` silently stops working (`shell/title-bar.test.ts` guards the rules, not
  each element). Content stays clear of the caption buttons via `env(titlebar-area-*)`; don't
  replace that with a fixed width. The caption buttons are drawn by Windows from
  `main/windows/window-chrome.ts`, not CSS: change `--panel`/`--text`/`--bg`/`--app-header-h` in
  `tokens.css` and that file together (`window-chrome.test.ts` fails otherwise). The overlay
  height is header height − 1 so the header's bottom border shows under the buttons.
- **Screenshots of the main window need `PrintWindow`, not CDP.** `Page.captureScreenshot`
  shows only web contents (no caption buttons), and `SetForegroundWindow` from a script is
  usually refused, so `CopyFromScreen` grabs whatever covers the window. `PrintWindow(hwnd, dc,
PW_RENDERFULLCONTENT=2)` renders it with the caption buttons even when covered.
- **Always-on-top overlays vs fullscreen apps:** `setAlwaysOnTop(true, 'screen-saver')`
  level needed to float above some fullscreen windows on Windows.
- **The overlay is always capture-protected.** On Windows, Electron uses
  `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` for `setContentProtection(true)`. Some capture
  tools and older Windows versions show a black box where the overlay is instead of omitting it.
- **Transparent windows have no native resize affordance.** Electron documents transparent
  windows as non-resizable, so `resizable: true` does not give the frameless overlay a usable
  Windows border. Keep its renderer-owned right/bottom/corner handles wired through validated
  IPC; removing them silently makes the overlay fixed-size again.
- **Saved window bounds outlive monitors.** `overlayBounds` is restored from settings, and a disconnected monitor leaves it fully off-screen (invisible overlay). `windows/overlay-bounds.ts` re-fits it to the connected work areas on create and on `display-removed`/`display-metrics-changed`; the fallback is not persisted until the user moves/resizes. Negative DIP coords are valid for monitors left/above the primary.
- **Global hotkeys collide.** `globalShortcut` registration fails silently if another
  app owns the combo — check the return value and surface a settings warning.

- **`SqliteError: disk I/O error` on dev-watch restart is noise.** electron-vite
  `--watch` kills the old instance while its WAL connection is mid-write as the new
  instance opens the same DB. Only happens at "restart electron app..." moments in dev;
  packaged builds are single-instance and unaffected. Don't chase it.

- **Same-PC meetings: the mic CANNOT hear the other side reliably.** Driver-level AEC
  (Realtek/Windows "enhancements") subtracts what the PC plays from what the mic hears —
  which IS the other participants. Volume doesn't help. Use system-audio loopback
  (pick **This PC** on the Live page); it taps the output signal digitally, pre-speaker.
- **Streaming diarization drifts; batch doesn't.** Live speaker indices are unstable
  (S2 can become S7 mid-meeting) — incremental labeling, no lookahead, conference-
  compressed audio. Don't try to fix it live: the post-meeting batch re-diarization
  pass replaces segments with stable labels. Live view jitter is expected, but no longer purely
  cosmetic: in mono, coaching and the classifier's turn grouping depend on live identity, so a
  drifting label can group or attribute a turn wrongly. Pin your voice early.
- **Re-diarization re-numbers the voices.** Batch indices don't match the live ones, so
  "that's me" pins and speaker names are carried over by time overlap (a voice that keeps
  > 50% of its speaking time on one new index keeps its name/identity). A voice batch
  > splits differently may need re-naming; check the transcript after the meeting ends.
- **"Everyone showed up as Me."** In This-PC (stereo) mode the mic channel is stamped as
  the user by construction — the other side is supposed to arrive on the loopback channel.
  Run that mode for a call held on another laptop or in the room and every voice the mic
  hears becomes "Me", with no diarization index to pin. The meeting source is therefore a
  per-meeting choice on the Live page (default Elsewhere), never a global setting.

## IPC

- **Preload's types do not survive the hop.** Every `ipcMain.handle` argument is `unknown` at
  runtime and goes through `ipc/validate.ts` — ids (`requireId`), speaker indices
  (`requireSpeaker`), booleans (`requireBool`), free text (`requireText` / `boundedText` /
  `optionalText`), the job row (`requireJob`: every field must be a string, so a malformed
  payload can never blank stored context) and the settings patch (`requireSettingsPatch`:
  unknown keys dropped, out-of-range values ignored rather than written). The audio stream
  drops anything that is not an ArrayBuffer. A new channel gets a validator first.
- **A new Settings key must get a checker.** `config/settings-schema.ts` is typed
  `{ [K in keyof Settings]: Check<Settings[K]> }`, so adding a key to `Settings` fails to
  compile until the schema has an entry — a setting can never be one the renderer silently
  cannot save. Overlay bounds saved by the main process itself bypass the schema (trusted path).
  A value the schema drops (out of range, wrong type) is not an error: Save succeeds and the
  field visibly reverts to the stored value, because the page applies the returned view. The
  Settings inputs are constrained (selects, a range slider, the port clamped to 1–65535 as
  you type) so this only happens to a hand-crafted payload.

## Storage

- **Never print the app's raw `settings.json`.** It holds credentials. Read it only by field
  allowlist, never dump it, and redact `smtpPass` and anything named like key, pass or token.
- **Deleting a meeting is two deletes.** The row (segments, suggestions, names cascade) and
  the WAV on disk. `db/repos/meeting/meetings.deleteMeeting` is row-only by design — go through
  `services/meetings/records/remove.ts` (`removeMeeting`) from anywhere outside repos, or the file
  stays behind. Retention and the Delete button both use it. If the WAV is locked by another
  program the row is kept too (a file without a row is an orphan): Delete shows "still in use —
  try again", retention counts it as failed and retries next run.
- **`segments_fts` is external-content: never write to it by hand.** Rows are added and
  removed by the triggers on `segments`, and a cascade delete from `meetings` runs them too
  (foreign_keys is ON), so deleting the meeting row is enough. Rebuilding is
  `INSERT INTO segments_fts(segments_fts) VALUES ('rebuild')` if the index ever drifts.
- **User text never touches the FTS5 grammar.** `db/fts-query.ts` quotes every token; a raw
  `MATCH ?` with user input would throw on an unbalanced quote or a stray `NEAR`. Search
  ANDs with a prefix on the last word; Ask ORs content words with stopwords dropped.
- **Retention compares SQLite datetime text.** `ended_at` is `datetime('now')` (UTC,
  `YYYY-MM-DD HH:MM:SS`); the cutoff is built in the same shape so a plain `<` works. A
  meeting with no `ended_at` (still running, or the app died mid-meeting) is never purged.

## Meetings

- **Assistance mode is fixed at Start.** `meetings.assistance_mode` is written once by `createMeeting`;
  moving a meeting to another job later does not change it. The prompt/context builders take the mode as an
  optional parameter and omitting it means `interview` (the legacy behaviour), so any new caller must pass
  the meeting's mode (read via `getMeetingGrounding`). The v17 backfill marks an old meeting interview only if
  it kept practice, a resume snapshot or a profile snapshot; an old meeting with an explicit Interview choice
  and no resume is backfilled as work because that choice was never stored.

- **Startup closes meetings stranded by an earlier process.** Before IPC can start a new
  meeting, main gives every non-live row with no `ended_at` an end based on its last persisted
  segment (`started_at + max(t_end_ms)`), or its start when no segment made it to disk. This
  keeps a crash or dev reload from leaving an un-stoppable row that merge will reject.

- **The meeting clock is audio received, not wall time and not transcript time.**
  `sendAudioChunk` counts the PCM it accepts (`audioMsReceived`), and it accepts a chunk
  only while a session exists. That count is exactly what the WAV holds, so the clock, the
  recording and every timestamp main stamps itself (suggestions, a resumed session's
  `startOffsetMs`) describe the same position in the audio, and a pause does not advance it.
  Do NOT use the provider's last transcript time as the cursor: it only moves on a final
  result, so pausing during silence would rewind the clock and the resumed session would
  overlap what was already stored.
- **Reconnect offsets follow the PCM stream, never finals.** `stt/deepgram/deepgram-session.ts` counts
  every PCM byte handed to `sendAudio` (including queued backoff chunks) and freezes each
  socket's offset at the cursor where its first transmitted chunk started, applied to finals,
  interims, endpoint, utterance-end and VAD alike. Live times therefore stay on the WAV clock after
  a reconnect. The old "offset = last final's end" rule drifted earlier after silence; do not
  reintroduce it, and do not use the socket-open time, last final or wall clock. Queued backoff
  audio replays at its original position, never through recording or main audio ingress.
- **A lost connection pauses, it does not error.** The Deepgram session retries with backoff
  on its own; when those are exhausted or the audio buffer fills it reports, and main turns that
  into a pause so the meeting row survives. The UI shows the reason and a Resume button.
- **A recording merge could not delete is reported, not swallowed.** `mergeMeetings`
  returns `recordingsLeftBehind` and the job view says so instead of opening the merged
  meeting. Retention collects the file later.
- **An orphan is a recording no meeting POINTS AT — not one whose row is gone.** Merge
  clears the survivor's `audio_path` and deletes the other rows, so a WAV it could not
  unlink is left referenced by nothing while its row may still exist. Matching on row
  existence would miss exactly that case, so `retention.orphans()` diffs the audio folder
  against `meetings.audio_path` (normalised — Windows paths compare case-insensitively).
  Orphans have no age, so they are always due, and `previewRetention` counts them or the
  Clean-up button would sit disabled with files to collect.
- **Merging deletes every part's recording**, the kept one included, and clears the
  meeting's `audio_path`. No single WAV covers a merged span, and re-diarization reads that
  WAV and replaces the WHOLE transcript — so keeping one would let a later pass silently
  reduce a merged meeting back to a single part. Merge also refuses a meeting that is still
  being summarised or re-diarized (`services/meetings/status/post-processing.ts`), since those
  rewrite the row underneath it.
- **Merging renumbers speakers into blocks, on purpose.** Diarized numbers are assigned per
  connection, so part one’s S1 and part two’s S1 are not knowably the same person. Merge gives
  each part its own block and leaves the judgement to the listener, who collapses them with
  “merge into…” in the meeting view. Merging is irreversible — the other rows are deleted once
  their segments, suggestions and names have moved.
- **Resume opens a NEW STT connection**, so diarized speaker indices can be renumbered across
  the pause exactly as they can across an internal reconnect. New mono speech receives fresh
  meeting-local IDs. A prior pin requires confirmation before automatic answers/coaching resume;
  Answer now remains available. Correcting an earlier voice does not dismiss the new-voice cue.
- **Resume must use the same capture topology.** The WAV header and the provider's channel
  mapping were both fixed when the meeting started, so main refuses a resume whose channel
  count differs (loopback can fail on any attempt, turning This-PC stereo into mono).
- **Meeting lifecycle calls are serialized and sessions are generation-stamped.** Start,
  pause, resume and stop all mutate module state across awaits; without the queue two
  resumes open two sessions, and without the generation a dying session's late transcript
  lands on its successor.
- **Unsent reconnect audio is bounded to 30 seconds.** Provider-owned FIFO replay preserves
  capture positions and sends oldest-first. Overflow pauses with an explicit buffer-full message,
  never drops an internal slice and pretends the stream is contiguous. A successful socket send
  is not acknowledgement: audio handed off before failure may still be absent from live text.
  Replay does not reconstruct the unfinished pre-reset assistance turn.
- **No audio is accepted before BOTH the STT session and the recording are ready.** The
  session is opened, the WAV is opened, and only then is the session published to
  `sendAudioChunk` — so the provider, the file and the clock all begin on the same chunk.
  Publishing the session first would transcribe and count the audio that arrived while the
  file was still opening, leaving the WAV short of the opening words and a later
  re-diarization free to drop them from the transcript.
- **A recording lost mid-meeting is not re-diarized from.** `lostRecordings` remembers it in
  memory, because the disk that killed the WAV can also fail the write that clears
  `audio_path` — and re-diarization replaces the WHOLE transcript, so a truncated file
  would silently cut the meeting down to the part that reached disk.
- **A recording that will not open does not take the meeting down.** It is opt-in and not
  what the meeting is for, so `startMeeting` stays live and returns the reason in
  `MeetingState.error` — silence there would leave the user believing a WAV exists to
  re-diarize and export from.
- **A file stream fails ASYNCHRONOUSLY, and an unhandled `error` on one kills the main
  process.** `createWriteStream` returns before the file is open, and a disk-full write
  fails long after it was accepted. So `startRecording` awaits the open before it claims
  success, and a later failure drops the recording and calls back instead of throwing:
  the meeting keeps running, `audio_path` is cleared (a half-written WAV must not be taken
  for the meeting's audio), and the file becomes an orphan for retention. Patching the
  header on stop is wrapped too — a meeting must be able to end even if its file cannot.
- **The renderer holds the capture in a local until main confirms the meeting.** If
  `meeting.start` or `meeting.resume` rejects after `startCapture` succeeded, nothing else
  references the mic/worklet — both stop whatever they have not handed to `micRef`.
- **Anything that writes to a meeting in the background must mark it**
  (`services/meetings/status/post-processing.ts`, a COUNT so concurrent writes don't clear each
  other). Four things outlive the call that started them: summarising on stop, summarising
  on demand from the meeting view, re-diarization, and an unfinished suggestion — Claude is
  still streaming when Stop returns, and the answer ends in an insert against that meeting.
  **Merge and delete both refuse a marked meeting**, because otherwise the late write lands
  on a row that has been folded away or deleted (a foreign-key failure, and the work lost).
- **Delete also refuses the meeting main is RUNNING** (`services/meetings/status/live-meeting.ts`).
  Merge gets this for free — `planMerge` rejects a meeting with no `ended_at` — but delete
  needs its own guard, and it cannot import the orchestrator to ask, hence the small module
  whose only writer is the orchestrator.
- **Nor a write inside a TIMER callback.** Same rule, no catch above it either: the
  retention sweep and the overlay bounds save both run from timers and both wrap their
  writes. Retention still throws when the user runs it from Settings, where there is
  someone to tell.
- **A DB write inside a provider callback must not throw.** `handleTranscript` runs on the
  Deepgram socket listener and `onRecordingLost` on the file stream's; an exception escaping
  either ends the main process. Both are wrapped, and the realistic cause is the same one —
  a full disk, which breaks the WAV and the SQLite write together. A line that cannot be
  stored still reaches the screen and the prompt window, and the user is told once.

- **Cancellation epochs: invalidate BEFORE awaiting socket shutdown.** Pause/stop must bump the
  assistance epoch first, or a boundary or final arriving during the shutdown handshake starts
  work for a meeting that is ending. Reconnect resets and pin changes bump it too, discarding the
  unfinished turn and pending automatic work. An answer already streaming still finishes and
  persists after Stop.
- **Two clocks in assistance.** Grace periods and cooldowns use receipt time
  (`performance.now`); ordering of speech uses provider audio time; stored suggestion times use
  `audioMsReceived`. Do not mix them.
- **Channel is not speaker.** In stereo, ch0 = user, ch1 = others, anything else = unknown. In
  mono the user must pin their voice or coaching never starts. Unknown identity never coaches,
  and `pinSpeaker` throws for stereo meetings.
- **The job reference doc is not in the system prompt (A2, 2026-12-01).** Its identifiers are
  derived at Start (`assistant/relevance/reference-gate.ts`); a request whose own exchange names
  one gets the WHOLE document in its user turn, any other request gets none of it (no section
  ranking: a ranked subset dropped mapped facts, e.g. 71:853's drift-7200). Consequences: the
  post-meeting summary no longer sees the doc at all; a request's `sourcePull` record is a fresh
  object per build, so speculative equality compares it by JSON (`promptMismatchCategories`
  reports `source-pull`), never by identity; More detail replays its source prompt and has no
  `sourcePull` of its own.
- **The reference doc opens only on its own identifiers (A2 gate (c), 2026-12-01).** Shared
  vocabulary never opens it: the exchange must name an identifier derived from the doc at Start
  (`relevance/doc-identifiers.ts`), minus the committed stoplists in `identifier-terms.ts`
  (generic tech words, the job's platform names ATLAS/WPC/Work Package Creator/work standards,
  and the job's own name and company line). Traps: a new doc can derive a generic word as an
  identifier (the proper-noun rule picked up "Center", "Story", "Basic"); add it to
  `GENERIC_TERMS`, and re-freeze `scripts/eval/relevance/a2-identifiers.json` (the A2 report
  flags drift). Derived camelCase is strict: "filePath" never matches "file path", only curated
  terms join on a space. Identifiers match whole tokens only: meeting 72's STT token "NxApigee"
  does not name Apigee, which keeps that meeting closed; a transcription that splits it would
  open the doc. Negation masks 3 words ("not about writeback" names nothing).
- **Past-meeting evidence opens on a shared identifier, never on shared vocabulary.** A past
  passage reaches a prompt only when the request's exchange (its own text plus the last 3 finals,
  `exchangeText` in `source-pull.ts`) names an identifier (AS9, 7200, Basic Auth) AND the passage
  names the same one (`past-meeting-gate.ts`). The old lexical score (`GATE_THRESHOLD`) is gone:
  platform words every meeting says opened it. The worker's FTS query is capped, so the gate reads
  `RetrievalQuery.identifiers`, not the query; do not gate on the query again. Traps: (1) a bare
  capitalised glossary word is an identifier only when the reference doc writes it (or it is
  shaped: a digit, separator or internal capital), because a speaker's name ("Sam, can you share
  your screen?") would otherwise open the gate; a job with no reference doc therefore loses bare
  capitalised glossary product names as identifiers (shaped terms and phrases still count). (2)
  Subject words rank passages but never open the gate; they are weighed by rarity in the job's own
  past transcripts (`history/live/subject.ts`), so a word every meeting says carries no weight.
  (3) Typed requests and Next point wait for the retrieval (25 ms / 10 ms freeze, then continue
  without evidence); the typed lane holds the hotkey lane busy meanwhile (`canRequest`), and a new
  Start, a relabel, a context change or a preemption cancels the wait. (4) Meeting 72 (the
  off-topic control) must stay at 0 past-meeting pulls: re-run the sweep after touching the gate.
  (5) An identifier named only in the trailing finals (not in the request's own text) counts
  only when that final says it within 10 words of one of the request's own subject words
  (`policy.ts` `sameSubject`); a passing mention otherwise drags in unrelated history (72:878).
- **Past-meeting retrieval budget traps.** (1) Never compile a RegExp per request in the live path:
  a fresh Unicode pattern costs ~1 ms, and a RegExp structured-cloned to the worker arrives
  uncompiled every time; match subject words by tokens (`subject-match.ts`) and use the
  worker's pattern cache. (2) Statements go through `prepared()` in `db/repos/history/live.ts`;
  segment counts through `history-stats.ts` (cached until `historyVersion` changes, so an edit
  to an ended meeting's text keeps old weights until then). (3) Worker work done in one message
  blocks every query behind it and the 250 ms stall timer recycles the worker: long warm-up work
  goes in small `setImmediate` steps (`worker.ts`). (4) Timing on Valhalla is noisy; compare
  runs only on an idle machine and report the spread. (5) A thread that wakes after ~50 ms idle
  runs 3-4x slower at normal priority (hybrid CPU, slow core): a windowless driver measures
  that, not the query. The app raises itself only while `live` (`platform/live-priority.ts`);
  set the same priority in a timing driver (`os.setPriority`) or say which you measured.
  (6) The evidence cache (`live-evidence.ts`) keys on the full query: change what
  `liveRetrieval` returns and the signature follows; never key on the text alone.

- **Vitest in CI has no Electron binary** (`npm ci --ignore-scripts`): main-process tests must mock any module that imports `electron` (directly or transitively), or they fail on Linux while passing on Windows. Check with `node_modules/electron/path.txt` temporarily renamed.

## Running it

- `npm run dev` needs a real terminal. Driven from a non-interactive shell (an agent, a
  CI step, anything whose stdin is closed) electron-vite starts Electron and then tears it
  down again within seconds, exiting 127 with nothing useful on stdout. Nothing is wrong
  with the app: `npm run build` followed by
  `./node_modules/electron/dist/electron.exe out/main/index.js` launches the same code and
  stays up. Use that when you need the window without a human at the keyboard; you lose
  hot reload and gain a launch that survives.
- **One instance at a time** (`app.requestSingleInstanceLock`). A second launch focuses the
  first and exits, so a leftover process from an earlier attempt looks exactly like a
  crash. Check for a running `electron.exe` before concluding anything.
- **Native checks without touching the owner's data:** an unpackaged run accepts
  `--dev-user-data=<absolute dir>` (ignored when packaged; a relative path throws "Path must be
  absolute" at load and leaves an error dialog holding the process), e.g.
  `electron.exe out/main/index.js --dev-user-data=C:\...\.tmp\native\profile --remote-debugging-port=9333`.
  A different userData also means a separate single-instance lock, so it can run beside the
  installed app — but its global shortcuts then fail to register (the installed app owns them).
- **A packaged Sanas ignores `--user-data-dir` and `--dev-user-data`: an "isolated" packaged launch opens
  the owner's REAL profile** (`%APPDATA%sanas`). `configureUserData` (`src/main/lifecycle/user-data.ts`) uses the
  real path unless `--smoke` + `--smoke-user-data=<dir>` (any build) or `--dev-user-data=<dir>` (unpackaged only)
  is passed. On 2026-12-15 a v0.1.30 post-install check launched the installed exe with `--user-data-dir` and ran
  the v17->v18 migration on the real DB. Isolate a packaged run only through
  `scripts/release/smoke/profile-guard.ps1` (`Get-IsolatedSanasArguments` always redirects and refuses the real
  profile); `profile-guard.test.ts` fails on any script using `--user-data-dir` or starting `Sanas.exe` without a
  redirect (a deliberate real-profile run needs a `# REAL-PROFILE:` marker, as `overlay-steering.ps1` has).
- **You cannot screenshot the overlay from the OS:** content protection omits it (a
  `CopyFromScreen` of its rectangle shows what is underneath). Use CDP
  `Page.captureScreenshot` on the `overlay.html` target. Electron's CDP has no `Browser`
  domain, so window state (minimize/restore) needs Win32 (`ShowWindow`/`IsIconic`) scoped to
  your own process id — the installed Sanas also has a window titled "Sanas".
- **Overlay preview scenarios:** `npm run dev:web`, then `overlay.html?scenario=<name>`
  (idle, listening, answer, history, code, streaming, detail, warning, paused, error,
  capturing, capture-failed, rejected). They set state directly through `mockDriver` and must
  wait for the overlay to render the meeting before emitting answers or transcript, or the
  overlay drops them as another meeting's.

## APIs

- An Anthropic SDK error's `message` is the HTTP status plus the raw response body (a mid-stream
  error has the body and `type` but no status). Never send it to a renderer: map it with
  `assistant/provider/user-error-message.ts` and log the original (dk-2a9e3f26).

- **Anthropic request options reject unusable values even when they look absent.** In particular,
  passing `timeout: undefined` fails with "timeout must be an integer". The provider seam's
  `requestOptions` includes `timeout` only for a finite positive value and rounds it to an integer;
  summary deadlines must remain integer milliseconds.

- **Deepgram WS idle timeout:** the socket closes after ~10 s without audio. Send
  keepalive messages (or continuous silence frames) during pauses, and implement
  auto-reconnect with transcript continuity.
- **Turn boundaries are acoustic, and messy.** `speech_final` can arrive with empty text,
  duplicates, or late; UtteranceEnd can arrive after speech already resumed. Neither means the
  sentence is finished semantically — hence the continuation grace (150 ms since 2026-11-04;
  350 before) and a boundary older than observed speech being rejected. The grace is a latency
  tradeoff: every boundary-completed turn waits for it, and speech resuming after it starts a new
  turn. Since the grace (150) is shorter than the boundary tolerance (250), zero-latency STT (the
  scripted rehearsal provider) can never cancel a boundary with new speech: it must withhold the
  boundary instead, as Deepgram does when speech resumes within 600 ms (see Rehearsals).
- **A speculative answer must never flash.** It runs before the classifier agrees, so the runner
  holds it unpublished (`SuggestionRunner.speculate`): no `start`/`delta`/`error` event and no
  persistence until `promote()`. The older `cancel()` deliberately ignored streamed answers
  ("never withdrawn once started"), so reusing `start` would have leaked rejected answers to the
  screen; `cancel()` now discards an unpublished run and stays a no-op once published. A discarded
  run settles `discarded` (Mock drops it from per-question requests). The lane is freed by `cancel()` or the run's `finally`, whichever comes first (the lane token
  makes the second a no-op and stops a late callback from freeing a newer owner); only the meeting
  hold is released exactly once, in `finally`, and an unpromoted held result is discarded at the request deadline.
- **Promotion compares the whole prompt, not the verdict.** `speculative-answer.ts` rebuilds the
  ordinary request at verdict time and publishes only an identical one (userContent, system,
  context, grounding id/revision, carried turns, model, budget). A new final, a hotkey answer
  adding a told story, or changed carried questions make it a mismatch and the
  ordinary request replaces it. Do not loosen this to "the verdict is a question".
- **Candidate evidence has to terminate.** Null meeting snapshots must terminate queued/ready candidates. Classified rejections
  retain candidate identity until dependent runs settle; `candidateTerminal` distinguishes
  the single final outcome from discarded attempts. Missing categories are `unknown`,
  never inferred as policy. `sessionId` separates process/tracker lifetimes in copied logs.
- **Provider timing means SDK dispatch.** Provider `request-start` is SDK stream dispatch; `attempt` counts actual fetch calls,
  including SDK retries. `first-protocol` is the first stream event, not text or reasoning.
  Absent provider timing/usage (including canned runs) is unknown, not zero.
- **Visibility is a proxy.** Renderer `frame-after-commit` is an rAF callback after a React content commit, received
  on main's clock. It is a visibility proxy, not compositor/physical paint. Hidden windows
  and unselected answers are separate states, excluded from visibility duration claims.
  Late acknowledgements use a bounded 64-run retention window; absent acknowledgements
  are missing evidence. A hidden renderer need not run frame callbacks.
- **Calibration measures the capture graph, not physical sound.** Main brackets worklet
  frontier probes without assuming symmetric IPC delay. Only endpoints inside retained
  anchors with at most 1 s uncertainty produce calibrated lower/upper durations. Stalls,
  missing metadata, reset and history expiry remain unavailable; never substitute zero.
  Pre-activation chunks cannot establish recording zero; stale generations are rejected.
  Replay keeps original sample positions and cannot refresh timing from STT receipt.
  Suspend/loss requires fresh capture. `audioCursorGapMs` remains a separate proxy.
  Identity changes (`pinSpeaker`) do NOT expire anchors: a pin relabels speech, it does not
  change which sample sits at which main-clock time. Only STT reset, pause/resume, loss and
  discontinuity do (large-p2-round plan, section 5).
  Device/browser input latency and STT endpoint accuracy are outside this measurement.
- **Endpoint is 600 ms.** 300 and 450 fragment the 600 ms multipart continuation fixture.
  Synthetic boundaries prove assembly behavior only; real STT may differ. The
  grace is 150 ms and the fallback is 1,800 ms.
- **Monotonic and audio clocks have different origins.** Latency durations use the monotonic
  receipt clock (`ingressAt`, observer `at`); STT/WAV time and `audioCursorMs` are on the audio
  clock. Never subtract one from the other; `audioCursorGapMs` is a labelled proxy only.
- **Tolerant verdict parsing needs canonical evidence.** `classifier-verdict.ts` accepts messy
  but unambiguous replies ("Verdict: ROOM, QUESTION."); evidence and rehearsal store the canonical
  verdict (`formatVerdict`), and a rejected reply only as a shape (category, length bucket, token
  order, flags). Never store or log the reply text. Hedge/negation words (not, or, maybe, ...) must
  keep failing closed.
- **Latency evidence reads typed flags, never reason text.** `classified` events carry `accepted`
  (the coordinator's own decision: it will answer this verdict. False for `none`, a failure, a
  stale/dropped candidate, and a verdict turned down by policy such as `question other` without
  Answer every question), `speculation-discarded` events carry `discard` (a `DiscardCategory`,
  assigned in `speculative-answer.ts`), and every event that ends a candidate without an answer
  (`classified` turned down, `not-classified`, `not-generated`, `superseded`, `invalidated`)
  carries `turnedDown` (a `TurnedDownCategory`; `policy` = addressee/cooldown/no key/suspended).
  `latency.ts` must not re-parse `reason`, and finishes each candidate in exactly one record: a
  new way to end a candidate must emit `turnedDown`, or it leaks into `overflow`.
  A new verdict or discard reason is added to `classifier-verdict.ts` / `DiscardReason` so the
  compiler finds every mapping.
- **Missing provider usage is unknown, not zero, and cache fields are never summed twice.**
  `ProviderUsage` fields stay separate; total input = inputCount + cacheReadCount +
  cacheWriteCount (Anthropic reports cache reads/writes apart from uncached input). Field names
  avoid "token" because the main log (`lifecycle/main-log.ts`) redacts any key containing it.
- **The stall watchdog relies on Results during silence.** `ResultWatchdog` treats 9 s without any
  Results (even empty ones) while audio was sent in the last 2 s as a stall. Whether Deepgram sends
  Results through sustained silence is unverified live; owner acceptance check (long silence must
  not reset the socket).
- **Latency clocks differ by origin.** Assistance/run observers stamp their own receipt clocks
  (rehearsal: harness `now()`; Mock: its `now`); turn timing in `live-assistance` is receipt time
  (`performance.now`); provider and STT timestamps are audio time. Mock's `firstVisibleLatencyMs`
  starts at the STT final's receipt, `spokenVisibleLatencyMs` at TTS playback finishing (closest to
  speech end). "Visible" is the main-process broadcast, not paint. Never subtract across origins.
- **The classifier fails closed.** An Anthropic outage or slow call silences automatic answers
  for that turn only; 3 consecutive failures (`CLASSIFIER_SUSPEND_AFTER`; a success resets) suspend classification for 30 s with the unavailable banner. "Answer now" always works. Effort is not sent to Haiku or
  unknown model IDs (only Opus/Sonnet 5.x), so the classifier's "low effort" is a no-op on it; its
  budget is protected by the short-budget no-thinking rule instead (see the thinking gotcha below).
- **Interim vs final results:** interims mutate/replace; only persist finals or the
  transcript in SQLite will accrete duplicates.
- **Claude prompt growth:** a long meeting's transcript exceeds sensible prompt sizes —
  always window the transcript (recent N tokens) + optionally a rolling summary;
  never send the whole thing per suggestion.
- **The ambient cooldown is a cost and distraction guard.** It was originally fixed at
  20 seconds to avoid a Claude call for every nearby question. It is now a 0–60 second
  Settings value (default 5) and the trigger reads it when each candidate fires. Lowering
  it makes nudges faster but can increase API usage and on-screen churn.
- **The ambient lane carries questions, not just the newest.** `admit()` still keeps one
  candidate, but every admitted question also enters `QuestionLedger`; the next request lists
  the uncovered ones (cap 3, 30 s). Carried questions skip the classifier (only the newest is
  classified), so the prompt tells Claude to answer each listed one. If an answer is in flight
  the uncovered ones wait in the ledger and ride the next request. Don't "fix" this back to
  newest-only or cover questions on classification: only the published request
  removes its actual members. Answer now never clears unrelated pending questions.
- **Suggestion concurrency has two lanes, not one global lock.** One ambient nudge and one
  requested answer may stream together; each lane still caps itself at one. A requested
  answer must never be dropped just because an ambient nudge owns the provider. Each request
  separately marks/clears post-processing, and the overlay disables “Answer now” only while
  the requested lane is occupied. Smart/Points ambient calls time out after 25 seconds;
  Full ambient and requested answers after 60 seconds.
- **Whisper history follows the latest answer by default.** It stays put only after the owner
  navigates to an older item or scrolls within the current answer, and then shows “New answer”.
  Selecting Latest or navigating forward to the end resumes following. A hotkey/“Answer now”
  request always selects the answer it started.
- **Claude effort is not portable across models.** The provider sends
  `output_config.effort` only to Claude Opus/Sonnet 5.x IDs. Haiku and custom model IDs use
  the base request shape so selecting an unsupported model does not fail on that parameter.
- **Anthropic keys come in two kinds.** A key created inside a Console workspace just
  works. An org-level key (created without picking a workspace) is rejected with
  `400 … not scoped to a workspace` unless every request carries `anthropic-workspace-id`
  — Settings has an optional Workspace ID field for that; the Claude client adds the
  header only when it's set. Prefer workspace-scoped keys; the field is the escape hatch.
- **Gmail SMTP wants an App Password, not the account password** — and App Passwords
  only exist once 2-step verification is on. "Username and Password not accepted" with
  correct credentials almost always means this. Port 465 is implicit TLS (`secure`);
  587 must NOT set `secure` (it upgrades via STARTTLS) — the transport derives it from
  the port, so don't add a separate toggle.
- **On-stop summary vs re-diarization race:** the summary uses the in-memory live
  window; re-diarization rewrites segments concurrently. That's fine — Regenerate reads
  the stored (post-diarization) transcript if the stop-time summary looks off.

## Product/legal

- **Recording consent:** some jurisdictions are two-party consent for recording.
  Transcription-without-audio-retention is lighter but not automatically exempt.
  Sanas records/transcribes only on explicit start; audio saving is a global Settings toggle (on by default).

## Moved from the old backlog

- Mic capture + AudioWorklet downsample to 16 kHz mono linear16 (static worklet file — CSP)
- Main-process log to a file: `electron-vite dev` does not forward the Electron child's
  stdout, so `console.log` from main is invisible outside DevTools
- The on-screen clock keeps counting until main confirms a pause, so it can include the
  WebSocket shutdown handshake after capture already stopped. Stored timestamps and the
  WAV are unaffected — this is display only.
- Visual QA in the real Electron window — the browser preview cannot show the frameless
  overlay at 380×460, transparency, or the Windows title bar

## Overlay shell

- **The overlay is a permanent two-pane split** (`OverlayShell`): Suggestions above the
  divider, Agent chat (thread + composer) below. Both panes are always mounted and visible;
  there are no workspaces or tabs to hide them. Context, pins, preferences, status and the
  capture menu are popovers over the split.
- **Overlay controllers live in `OverlaySession`, not in views.** Drafts, the image attachment,
  history selection and capture status are composed once above both panes, so a popover or a
  pane re-render never drops them. Meeting-owned state resets on a meeting change, and async
  replies (chat send, attach, More detail, audience) are dropped when they land after the
  meeting changed.
- **`scrollbar-color`/`scrollbar-width` disable `::-webkit-scrollbar` styling in current
  Chromium** (and bring back arrow buttons). The overlay layer uses only the webkit pseudos.
- **`overlayWhisperRatio` now means the Suggestions pane's share above the split divider.** The
  name is kept for settings compatibility; it always meant "the answer's share".
- **Vitest configures the `@shared` alias** (`vitest.config.ts`), so renderer tests may import
  runtime `@shared/...` modules directly; only Electron imports still need mocks.
- **Open Sanas must not route or reload the main renderer.** The Live and Mock pages own
  microphone capture sessions and stay mounted across tab switches. Reloading the renderer
  would interrupt capture. `MainWindowShow` is parameterless and only restores/shows/focuses.
- **Meeting context is text only.** The overlay's Context and the Live page's
  `MeetingContextEditor` share `lib/meeting/context/meeting-context-draft.ts`; main refuses any Apply
  payload that still carries a `deck` (an old renderer must not have it silently ignored).
- **Overlay CSS must not import `base.css`** — its opaque `body` background would cover the
  transparent window. `overlay.css` imports `tokens.css` and `controls.css` plus the scoped
  `overlay-*.css` layers.

## Meeting context (presentation mode retired 2026-11-04)

- **The version-0 deck row is not presentation data.** Every new meeting still writes
  `meeting_deck_versions (id, 0)`: `meeting_context_revisions` and
  `suggestion_grounding_contexts` have foreign keys to it. Do not "finish the cleanup" by
  dropping that insert, and never treat that row as a sign of slides (`hasLegacySlides` looks
  at actual `meeting_slides`/`meeting_slide_events` rows only).
- **Pre-Start context is saved in the creation transaction**, as revision 0 at t=0, before
  assistance and STT start. A failed insert rolls the meeting back. The Live draft is local page
  state: it survives tab switches, job changes and a failed capture/Start, is disabled while
  Start is pending, and is cleared only when Start is confirmed live. It is lost on app
  restart by design (no localStorage for meeting text). Whitespace-only text is not sent.
- **Merge and context.** Any nonempty initial text or any applied revision (a later clear
  included) counts as context. Only one merged part may have it; moving it shifts revisions by
  +1 and time by the part's offset, and the part's suggestions' `context_revision` must shift
  with them or More detail/stale-context marks point at the wrong text. Legacy slide meetings
  stay unmergeable.
- **A context Apply restarts coaching, not answers.** It cancels a buffered Next point, clears
  coach thresholds and stamps later requests with the new revision; classifiers and streaming
  answers keep their captured context. The renderer clears coach cards on a revision change
  (`whisper-history` action `context-changed`).
- **Retired settings keys.** Saved `presentationPrevHotkey`/`presentationNextHotkey` are dropped
  by `loadSettings` (unknown keys ignored) and vanish on the next save. Ctrl+4 and Ctrl+5 in the overlay
  are deliberately unbound (the live transcript is the main window's Live page); Context stays Ctrl+6.
- Shortcut Settings shows attempted startup accelerators and registration failures. Saved changes need restart; duplicates, unavailable combinations and invalid accelerators are visible.
- Historical slide markers survive re-diarization and are never transcript evidence.

## Live-control boundaries

- Transient suggestion IDs key streaming cards; only storedSuggestionId from successful completion can identify a source for More detail. Failed, coach, audience and detail cards cannot be sources. Legacy rows without saved grounding cannot be expanded.
- CompactSuggestion deliberately drops extra prose. Detail must use SuggestionContent/DetailedSuggestion in both overlay and history; model output remains React text, never HTML.
- Typed requests work without capture or transcript and while paused. Busy/rejected admission must retain the draft. Current-window finalized speech is required for audience questions.
- Composer activation may precede renderer startup: retain the intent until readiness. Passive reveals and streaming/context/navigation events never focus the window. Native Windows focus behavior still requires owner acceptance.
- Screen capture: bounds are DIP (negative on monitors left/above the primary); encoding limits apply to the returned image's actual pixels, since Electron does not guarantee the requested thumbnail size. Match displays by `display_id`, never by source order. Windows can return an empty or black capture (locked desktop, protected content, remote session) while reporting access as granted: surface the failure, never disable overlay content protection as a workaround.
- Image attachments: the OS file picker is an ordinary window, so it CAN appear in a screen share (warn first, `IMAGE_PICKER_SHARE_WARNING`). Window tokens live 60 s and only until the next list; an expired token or a closed window fails with "That window is no longer available", never a capture of something else. Files are checked from the header (PNG/JPEG, 20 MiB, 50 MP) before decoding. The image is never persisted: it rides one provider call (`maxRetries: 0`) and the draft is consumed only once that send is accepted. The attachment channels are overlay-only; Capture screen and capture status stay callable from any window (the hotkey path).
- Dense 4K screens can be unreadable at the 1,568 px limit; the prompt asks the owner to enlarge and recapture instead of guessing.
- A screen answer is stored as `manual_kind = 'typed'` with a `[Screen capture]` request-text marker (no schema change). Only `db/repos/` encodes/decodes it via `db/repos/suggestion/manual-kind.ts`; a raw SQL reader sees "typed". The typed question of a screen capture (`sendWithDraft`) is private: it reaches the provider as `privateInput` and is never in `request_text`, `prompt_window` or an export (the stored marker has no text after it). A chat message sent with an image is different: it is stored and exported as chat text (see the Agent Chat storage rule below); the image bytes, pins and steering are not.
- Capture admission is checked before acquisition only. A requested answer that starts while a capture is being taken wins; the capture then reports busy. A composer send with a stale draft token is refused (`attachment-expired`), never sent as text alone.
- v7 migration and repository behavior need disposable Electron-ABI checks; mocked unit tests do not establish SQLite foreign-key/rollback guarantees. See the live-controls plan for native acceptance assertions.

## Agent Chat

- **Private chat text must never reach `requestText`, `promptWindow` or a log.** The message,
  earlier exchanges, the output contract and the steering block ride `privateInput`
  (`suggestion/run-input.ts`), which the provider sees and the database never does. Validation
  errors in `ipc/live-controls/chat-validation.ts` never echo the text. A new chat path that
  builds a prompt must go through `run-input.ts`, not string-concatenate into `userContent`.
- **Chat is stored as text with the meeting, in a table apart from suggestions** (`meeting_chat_messages`, repo `db/repos/meeting/meeting-chat-messages.ts`, v18). Never write image bytes or base64 into it (an attachment is `{source,label}` JSON), never a streaming partial (`MeetingChat.update` stores a reply once, when the turn settles; `end()` keeps a still-streaming reply as `partial`), and never copy chat text into `suggestions.request_text` or `prompt_window`. Writes go through `chat/chat-store.ts` and are best-effort: a failed write logs and never breaks the chat. Capped at 400 rows per meeting; extra rows are silently dropped.
- **Only a positively framed suggestion is a suggestion.** A chat completion's text before the
  `<<<REPLY>>>` separator is published and stored; output without the separator is reply-only
  (overlay thread, partial turn) and never reaches suggestion IPC or history. So a chat card
  appears only once the separator arrives, not token by token.
- **A typed or chat request waiting on past-meeting evidence holds the hotkey lane in the
  runner** (`SuggestionRunner.reserve`), and its dispatch starts on that hold. Answer now,
  capture and coaching see the lane busy meanwhile; do not add a second, session-side "pending"
  check that other callers can miss.
- **The steering revision never resets,** not even between meetings (one `LiveSession`, and so one
  `Steering`, lives for the whole app run; the browser mock matches). Code that compares revisions may assume a
  higher one is newer; resetting it to 0 would let a stale card pass as current.
- **Chat events are overlay-only.** Use `sendToOverlay`, never `broadcast`: the library and
  interviewer windows must not receive private chat. `sendToOverlay` never creates or shows the
  window, so content protection and passive reveal are untouched.

## Releases, upgrades and recovery

- Vitest runs on Linux in CI, so PowerShell-dependent tests must be Windows-guarded; the Windows build job still runs the packaged smoke.
- The release workflow's `version` job runs with NO `npm ci` (only node-setup): `version.mjs` and everything it imports (`github.mjs`, `repo.mjs`) may use only `node:` builtins and relative modules. A `js-yaml` import in `repo.mjs` broke every release from 2026-11 until fixed (run 46547875773); `version.test.ts` now scans for it. The `verify`/`build`/`publish` jobs do install dependencies.
- Never hard-code the schema version in release scripts/tests: smoke.ts reports `expectedSchemaVersion` (from db/migrations/index.ts) and smoke.ps1 compares `schemaVersion` to it (a literal 8 broke Release when v9 landed).
- Dev and installed Sanas share APPDATA/sanas. Close both before owner installation/backup; never run
  an older schema build after an upgrade. Future-schema startup fails instead of replacing data.
- Before migration, backups go under APPDATA/sanas/backups with unique names. SQLite backup includes
  committed WAL data. A failed backup aborts migration; a failed later migration can leave earlier
  versions committed. Exit all Sanas processes and preserve the current directory before deliberately
  restoring a backup. Do not copy an old database over live WAL/SHM files.
- A native binding existing on disk is insufficient: package-check checks unpacking/metadata; packaged
  --smoke really opens SQLite, probes a row and checks integrity in a unique temporary userData. It
  skips the instance lock, windows, settings, providers, audio, retention and updater. Only its temp
  directory is removed; reports remain under the worktree .tmp/smoke directory.
- Install backup manifests are siblings of the 32-hex directories under
  the owner's NAS share (user environment variable `SANAS_BACKUP_SHARE`), or the profile's `AppData/Roaming/sanas-backups`
  when the variable is unset, names a folder retention would not prune (not `SanasBackups`/`sanas-backups`, or a redirected path; logged, also in `-DryRun`), or writing or reading the share fails at any step (a changed source or hash mismatch aborts the install); retention keeps 3 in the folder used. Any file the NAS adds
  inside a backup (e.g. `@eaDir`) makes retention keep it. Retention skips redirected roots and reparse points.
  Migration and job-deletion copies live separately in `sanas/backups`.
- Unsigned installers can trigger SmartScreen. Update SHA-512 integrity is not publisher identity;
  win.verifyUpdateCodeSignature is false explicitly. No tokens ship in the public updater feed.
- Restart is explicit and blocked by live/paused meetings or any background meeting write. Ordinary
  quit never installs. The trimmed design does not guard queued lifecycle work or prevent new work
  after the synchronous click-time check; avoid starting work while restarting.
- npm prepare assumes .git is a directory and fails with ENOTDIR in linked worktrees. Use
  --ignore-scripts for local installs and rebuild native dependencies separately when needed. This
  branch does not change hook installation. Hosted full checkouts run npm ci with lifecycle scripts.

- Packaged smoke uses an explicit .NET process object to retain a reliable GUI exit code in Windows
  PowerShell. Schedule `app.exit` after the readiness continuation returns, and do not remove
  Electron's active userData while it is running: either teardown ordering mistake can leave its
  Network Service child holding the main process open. The wrapper owns and removes the isolated
  directory after exit, allows 60 seconds, then kills only its own process and fails. A successful
  report alone is never a pass: the executable must also exit successfully before the timeout.

- **Tools run from the Claude desktop app see a virtualized `%APPDATA%`.** Claude is an MSIX package, so processes it spawns (agents, shells, a dev Electron launched from a session) get a per-file merged view of `AppData\Roaming`. On 2026-11-03 `sanas.db` resolved to a stale Sep 10 shadow under `AppData\Local\Packages\Claude_pzs8sxrjxfjjc\LocalCache\Roaming\sanas\`, while `-wal`/`-shm` resolved to the real profile. That mismatched set read as "malformed" even though the real database was healthy. Before diagnosing or copying the owner's DB from such a process, check each file's final path (`GetFinalPathNameByHandle`), or copy raw bytes via `\\localhost\C$\Users\<user>\AppData\Roaming\sanas\`. Never open SQLite over that share, and never restore from a set assembled through the virtualized view.

## Rehearsals

- Keep runner helpers that import meeting/DB services dynamically loaded after isolated
  userData and provider setup in `diagnostics/rehearsal/run.ts`; eager imports can initialize normal
  settings before the rehearsal profile exists.
- Product plan screens are validated fixture IDs. Shared interview/dashboard PNGs live
  only in `services/mock-interview/fixtures/`; scenario paths resolve relative to their JSON.
- The live CLI tier is retired. Use the normal **Mock interview** tab with saved app keys;
  scripted/audio tiers below remain isolated. Built-in product plans are not scripted scenarios.
- Mock capture requires stereo. Headphones still feed digital loopback; speakers feed the raw
  mic too (`echoCancellation: false`), potentially counting the interviewer as an owner reply.
- Only local OS speech voices are accepted; no network voice or PowerShell fallback. Missing
  voices/playback errors end the mock. Actual output/loopback needs owner Windows acceptance.
- Owner silence uses received candidate speech, not provider audio time, and only counts after the
  candidate (user role) has spoken: an interim or final starts the answer; raw VAD only extends it.
  Interviewer finals never start it (guard is role, not volume). Interim text never enters the
  conversation or persistence. No loopback final means missing evidence, not proof of hearing.
- Result first-visible is the main broadcast proxy, not renderer paint. Late answers may update
  results for 65 seconds after End. Manual screen requests have no guessed question association.
- Live and Mock pages must remain mounted across navigation; unmounting stops the device owner.
  Losing the library renderer ends the mock. Closing the interviewer ends its normal meeting too.
- The shared fixture stays inside the interviewer window; put the protected overlay on that
  display before Screen capture. Do not disable overlay content protection.
- Practice is a v8 flag, not a title convention. Retrieval/list filters belong in repos.
  Retention/recovery still include practice; summaries can run, but auto-email is skipped.
  Node SQLite tests establish SQL constraints; they do not establish Electron ABI packaging.

- Use `scripts/rehearsal/run.ps1`, never the owner's userData. Dependencies must already exist;
  the runner does not install or download them. Isolated profile/DB/recording artifacts remain
  in `.tmp/rehearsal/`; logs and assertions are in `.tmp/owner-runs/`.
- Canned runs prove wiring, not model quality. Summary policy still requires five final lines;
  audio silent-channel injection can erase evidence and legitimately fail summary expectations.
- Scripted long utterances must advance activity until their final. A lone future-dated interim
  makes the 1.8-second silence fallback split retimed bursts early; the harness now emits ongoing
  activity at replay time without changing production turn assembly.
- Scripted STT emits a final at utterance end with no endpointing latency, so it must model
  endpoint _suppression_: a final gets no boundary when the scenario resumes speech on that
  channel within `ENDPOINTING_MS` (600, in `stt/endpointing.ts`, used by `stt/deepgram/deepgram-stream-url.ts`). Without it, short
  assembly gaps (rapid-qa, stacked pairs) split into separate turns once the grace is shorter
  than the 250 ms boundary tolerance. Its `fromFinal` latencies therefore exclude the acoustic
  600 ms that live speech pays.
- Existing WAVs must be 16 kHz linear16 mono/stereo with valid RIFF chunks. Speech synthesis
  must fit each declared duration; enlarge timing instead of truncating words.
- Offline speech is voice-dependent. Mock/rapid slots were retimed from measured speech with
  a 250 ms rounded margin; rendering reports every overrun in the WAV's `.timings.json` sidecar.
  Keep short assembly gaps and enough silence before replies/Stop when changing timing.
- Work-area capturePage pixels do not fill the entire display thumbnail. Map actual content
  DIP bounds once (including negative monitor origins); never stretch over the taskbar or
  multiply scale factor again. A correct fixture can otherwise fail the overlay oracle.
- Batch word lists span the whole recording. Grouping only by speaker joins speech across
  minutes of silence; batch now splits at gaps of at least two seconds as well as speaker
  changes. Streaming grouping is unchanged; this is transcript granularity, not answer loss.
- Real captures require an unlocked, unobscured target display. Colour/DPI/protected-content
  differences can fail pixel comparison; never disable overlay protection to make it pass.
- The owner-run template in `scripts/rehearsal/` is canonical 1.0.0, copied verbatim. The older
  `scripts/owner/owner-run.ps1` is a different local API; this change does not migrate its callers.
- Vitest now DOES configure the `@shared` alias in `vitest.config.ts`; the older overlay note
  above saying otherwise is stale. Electron imports still need mocks in CI.

- A remembered job is assistance context only. Unsorted clears the remembered job; late job loading must not replace a newer selection. Filing an ended meeting changes organization only, never saved grounding. Live corrections use Apply.

- This PC assumes counterpart speech arrives on captured system output. Check Teams/Zoom output against the captured default device. For another-device calls, end and restart as Elsewhere, then pin your voice; Resume cannot change topology. Brief system sound is not proof of counterpart capture. Batch logs distinguish mono pins carried from user/other segment counts.
- Classifier failures remain fail-closed. Only allowlisted category (provider, timeout, `connection`, ...), error class name (`errorName`), HTTP status, request ID, model and elapsed time enter diagnostics; never raw exception messages, prompts, keys or bodies. The library and overlay show the 30-second suspension (only after 3 consecutive failures; a single timeout just skips its turn) with Answer now as the recovery path.

- Re-diarization regression tests use migrated in-memory SQLite and the real batch service/repositories: empty batches preserve rows; insert/name failures roll back deletion; a 22-row replacement commits atomically. These establish ordinary transaction behavior, not recovery of a corrupt reconstructed DB or completeness of a nonempty provider batch.

## Candidate facts (job resume → meeting snapshot)

- The resume is saved on the job and only an explicit **Save resume** stores it; the job
  header's Save does not. Import is a draft. Never read `job_resumes` for a running or past
  meeting: prompts, summaries, STT (streaming, reconnect, batch), history, More detail and the
  merge guard read the meeting snapshot through `getMeetingGrounding` only.
- Start resolves the job resume in main (`resolveStartGrounding`) with no await before
  `createMeeting`, so the snapshot is exactly what was saved at Start. No job selected
  (Unsorted) resolves to no resume, and `resolveStartGrounding` never touches the bucket job
  (`startMeeting` files the meeting under `jobId ?? ensureDefaultJob()`), so call order no
  longer matters; `setJobResume` also refuses a resume on the bucket. Mock reaches the same path;
  neither Start accepts a renderer resume any more.
- Live is always mounted. Its "job has a resume" flag is re-read when the page is shown again
  (`useJobHasResume`), and only counts for the job it was read for, so a resume saved on the
  Jobs page counts on return and a stale reply cannot flip a newer selection. The Interview
  override resets on job change and after a successful Start, never on a same-job refresh.
- The practice-only “No resume or profile” cue means both meeting snapshots are empty, not
  whether arbitrary job notes contain biography. Keep it on both fetched and broadcast
  meeting state across pause/resume, and clear it for the next ordinary meeting.
- Open behavioural stories need the 80-word compact allowance, not the screening
  15–40-word target. Missing biography must produce a plausible answer with ⟨…⟩-marked filler, not a
  limitation notice or “let me pick one”; prompt assertions cannot establish actual model
  compliance.
- The filler marker ⟨…⟩ must be stripped by anything that is not the safe suggestion renderers
  (`suggestionPlainText` in `src/shared/suggestion/filler-marker.ts`): export, remembered headlines, any new
  copy/summary path. Rendering goes through `FillerText`; never show the raw characters.

- Resume drafts never go in localStorage or settings. The meeting's copy is immutable, even if the job's resume is later edited or removed. Filing the meeting under a _different_ job is the one exception: it clears the resume and profile snapshot (`moveMeetingToJob`, guarded by `meeting_snapshot_clear`; v12 triggers). Never UPDATE those columns anywhere else.
- The one frozen system prompt carries the resume block. A context Apply must never remove candidate facts or reread a changed attachment. Escape markup before surrounding resume text with delimiters; framing mitigates injection but cannot guarantee model behavior.
- Merge rejects resume-bearing meetings so candidate identity/history is not silently discarded (moving a meeting to another job removes its snapshots, which unblocks merging). Resume content is background for summaries, not evidence that the candidate spoke those facts.
- STT hints are heuristic, bounded and potentially incomplete. A glossary and resume together must stay within the provider budget, including after pause/resume and batch re-diarization.
- A glossary is not STT-only: its terms and notes also feed assistant prompts, the reference-doc identifier gate and past-meeting relevance. A boosted spelling becomes the transcript's spelling (and the cards'), so seed only verified spellings, and re-check relevance after a large seed. Live speaker names are per meeting: diarization indices restart each meeting, so names never carry forward.

- `unpdf` 2.x is ESM-only: keep its dynamic import externalized in the main build so PDF.js/decoder assets resolve within the installed dependency. Its current PDF proxy releases through `pdf.loadingTask.destroy()`, not `pdf.destroy()`. Node >=24 is declared upstream; Node 22 synthetic extraction passes here, but this does not establish packaged Electron compatibility.

## Interview profile

- The editable Settings value is not live grounding. Resolve it once in main at Start and read
  the meeting snapshot thereafter, including summary regeneration and batch transcription.
  Mock always applies it; explicit Live Interview=false must win even with a resume. Omitted
  choices default to the job's saved-resume presence at Start. Never infer interview intent
  from a job name or notes.
- The legacy noResume IPC field now means a practice meeting has neither resume nor profile.
  The cue reads “No resume or profile”; whitespace-only profiles count as empty. Settings edits
  during practice cannot change the cue or STT hints. Ordinary meetings have no cue.
- Escape profile delimiters with the same function as resume data. Include it in the system
  prompt and persisted grounding, or context changes/More detail will lose the story. Prompt
  assertions prove wiring and instructions only, not model quality or injection resistance.
- v10 adds an immutable profile column and v11 the `job_resumes` table. Disposable migration
  tests that reconstruct v7/v8/v9/v10 from the latest schema must drop `job_resumes` and the v10
  trigger and column before rerunning migrations.
- Hint normalization must use /\s+/ (whitespace), not /s+/: the latter silently corrupts
  employer and technology names. Profile hints share the corrected resume/glossary helper.
- Short-output model calls never think: `claude.ts` turns thinking off whenever `maxTokens <= 600` (`SHORT_BUDGET_MAX_TOKENS`, module-private; classifier 64, points 220, coach 220, interviewer 220, smart 500, audience 600; full answers at 1200 keep the model default). The rule lives only in the provider; callers do nothing. **The off value is per model and the API 400s on the wrong one** (live probes 2026-11-03): Haiku 5.5 takes `{type:'disabled'}` (`between_tools` 400s); Sonnet 5.5 takes `{type:'between_tools'}` plus `output_config.effort` (`disabled` 400s; effort alone still emits a thinking block); Opus 5.5 rejects both ("use thinking.type.adaptive and output_config.effort"), so it gets no thinking param; unknown/custom ids get none. A wrong value fails every automatic answer. Haiku 5.5 sometimes emits a thinking block first, spends the whole budget on it, and returns no text (stop_reason max_tokens); the provider throws `TokenBudgetError` with no HTTP status, so every classification failed closed and automatic answers stayed suspended while Answer now (large budget) still worked. Diagnostics now log `errorName` and a `connection` category. Opus thinking cannot be turned off and counts against `max_tokens`, so a short cap on a model that may be Opus (audience runs on the answer model) needs headroom: at 200 the answer was cut off mid-text with no retry (retry fires only on empty text).
- The overlay (and mock interviewer / shared-screen window) is a BrowserWindow, so `window-all-closed` never fires while one exists: closing the main window used to leave Sanas running (2026-11-04, v0.1.13). The main window's `closed` handler now calls `app.quit()` (`windows/main-window.ts`; `before-quit` still ends a running mock first). A live non-mock meeting is not stopped on quit; its finals are already persisted and `closeDanglingMeetingsAtStartup` closes the row next launch. Stopping a meeting hides the overlay (`stopMeeting` -> `hideOverlay`); pause does not.

- **Live job picker.** `LiveMeetingPage` stays mounted while hidden (App keeps it for live state), so it reloads jobs when `visible` flips true; a mount-only fetch hid jobs created on the Jobs page. The `Unsorted` job row (made by `ensureDefaultJob` for jobId-less meetings) is filtered out of the picker (`lib/meeting/job-choices.ts`) because the blank "Unsorted" option already maps to it. Mock setup keeps the row (it needs a job id).
- **The Unsorted name is reserved** (`shared/jobs/unsorted.ts`). The bucket is found by name, so `createJob`/`updateJob` and application import refuse `Unsorted` for any other job and refuse renaming the bucket; before this a user job named Unsorted was silently the bucket and hidden from the picker. Match the bucket with `isUnsortedJob`, never a string literal.

- **Answer-context window needs line timing.** The current-exchange split uses `tStartMs`; untimed lines before the exchange count as background, and if no line is at/after the question start the section reads "(only the question below so far)". Answer now anchoring depends on turn assembly: backchannel under 3 words never counts as the question and one older than 90 s (`ANSWER_NOW_QUESTION_MS`) is dropped, falling back to the rolling 6,000-char window. Told stories are in-memory per meeting (cleared at begin, not rebuilt from the DB on resume) and live inside `userContent`, so a story added during classification makes a speculative answer fall back to the ordinary path.

- **The topic-switch eval is noisy at one sample.** The same prompts moved corrected carryover 1 / 2 / 4 of 10 and factual-over-40 2 / 2 / 1 across three single-sample runs (2026-11-04); judge a prompt change on `-Samples 3`, not one run. The automatic lane (Sonnet) is the stubborn one: "recently" pulls it to the most recent role. The scorer reports a strict count (bare employer name included) and a corrected one (technology/story terms only; terms from the exchange a question refers back to are exempt).

- **Job deletion and resumes packs (2026-11-06).**
  - Practice meetings are excluded by `listMeetings`; deletion counts query every table directly (`db/repos/job/job-deletion.ts`). Never reuse `listMeetings` to count what a job holds.
  - Unsorted is name-resolved, not guaranteed to be ID 1. Both ID 1 and the row named `Unsorted` are protected (`isProtectedJob` and the trigger), so a legacy ordinary job at ID 1 is also undeletable.
  - The database backup does not include WAV recordings, and file deletion is not atomic: a partial deletion keeps the job and reports what is gone. The confirmation says recordings cannot be recovered.
  - Never `DELETE FROM jobs` for a job that has meetings: the v13 `jobs_delete_guard` trigger refuses it. Meetings must go through `services/meetings/records/remove.ts` first (it deletes the WAV), then `deleteJobRow`.
  - Resumes CLI failure (missing script, non-zero exit, timeout) is not fatal: the picker shows "Couldn't refresh from resumes" and lists the packs already on disk. The producer is not built yet, so this is today's normal state. Only a sanitized first stderr line (max 160 chars) is ever shown, never stdout.
  - The persona limit is 20,000 characters everywhere (`JOB_PERSONA_MAX_CHARS` in `shared/jobs/limits.ts`, widened from 2,000); do not re-hardcode it.
  - A pack's `contentHash` can be missing or reused; refresh change detection also compares Sanas's own pack fingerprint (sha256 of normalized content excluding `contentHash`/`updatedAt`).
  - Draft-at-import sends notes, project scope and company/role/companyInfo to the provider but never the resume. Keep it that way; refresh must never draft.
  - `listPackFiles` tests use the injectable `maxFiles` bound; creating 500 real files is slow on Windows.

## Job memory and retrieval

- A dirty editor must keep its original revision and proposal identity across polls. Updating
  the revision alone would turn a stale draft into an authorized overwrite.
- Validate source fingerprints both before displaying approval and transactionally on approval.
  Pending proposals are never input to another rewrite. Approved text is never auto-erased.
- JavaScript timeouts cannot interrupt synchronous SQLite. Live SQL runs only in the worker;
  a deadline drops evidence, while the worker watchdog recycles stalled queries.
- Worker readiness is explicit: querying during native-module startup can otherwise cause
  repeated watchdog recycling and zero useful hits. The bundle lives at out/main/history-worker.js;
  the client lives in a generated chunks file and resolves one directory up.
- Windows timer scheduling can exceed a nominal deadline. Retrieval reports budget wait and
  scheduling excess separately and rejects replies received after the budget.
- New migrations require disposable older-schema tests to drop memory tables and summary FTS
  triggers/table before resetting user_version.

## Assistance memory

- Answer identity is an occurrence plus exact normalized final evidence, not semantic similarity.
  Same words in a later occurrence and expanded partial questions remain eligible. Unanchored
  Answer now keeps its rolling-window behavior. No fuzzy duplicate detection is promised.
- Reservations precede history awaits; lifecycle callbacks belong to the runner, never diagnostic
  observers. Keep them outside request equality: every prompt/provenance field still compares.
  Reselection carries an existing card snapshot and never inserts another saved suggestion.
- Coach coverage is incomplete evidence, not a boolean assertion of delivery. Local matching
  misses paraphrases. Quotes may negate or contradict a point; keep them whole. Long passages
  are omitted, not truncated into claims. Current-topic restrictions still win over job priorities.
- Reconfirmation alone retains historical confirmed speech. Actual unpinning retracts only that
  speaker's evidence. Re-pinning reconstructs only available current-window finals. Shown cards,
  approved memory and notes are never themselves proof the user said anything.
- The pre-commit typecheck is the fast working-tree `npm run typecheck` (~typecheck time), so the hook first refuses the
  commit when any tracked `.ts`/`.tsx` has unstaged changes or any untracked `.ts`/`.tsx` exists: otherwise an unstaged import
  fix masks a broken index (915bd31 landed that way). Stage or stash them. Hooks are copies in the shared `.git/hooks`; after
  editing `scripts/git-hooks/pre-commit.sh`, re-run `npm run prepare`.

## Unit tests must not import `electron` unmocked

CI runs `npm ci --ignore-scripts`, so the `electron` package has no binary path and `require('electron')` throws. Importing `db/index` (or `config/settings`) pulls it in, so suites `vi.mock` the db singleton or `electron`. `vitest.config.ts` aliases `electron` to `src/main/test-support/electron-stub.ts`, which throws, so a missing mock fails locally too. Versioned DDL lives in `db/migrations/` and must not import from `db/repos/`.

The job reference doc's file reader (`services/jobs/reference-doc/import-file.ts`) must stay reachable only from the IPC import handler (a structural test in `ipc/jobs/reference-doc/` enforces it): no timers, watchers, startup or meeting-start reads. For live suggestions, `pullSources` appends the frozen reference document to the user turn only when the current exchange passes `referenceGate`. The document stays out of the cached system prompt. In a work meeting, Project scope and Glossary follow the same rule (`indexJobBackground`), and a prior answer's supporting line that names a reference identifier is left out of the already-suggested list while the gate is closed (`toldFor`). Older transcript text in typed requests is not gated and can still carry the subject.

## Chunked main build: never use `__dirname` for sibling output dirs

Rollup splits shared main code into `out/main/chunks/`, so `join(__dirname, '../renderer')` resolved to `out/main/renderer` in the packaged app (renderer failed with ERR_FILE_NOT_FOUND in v0.1.22) while working in dev. Resolve build outputs from the app root via `outPath()` (`src/main/paths/build-output.ts`, `app.getAppPath()` + `out/`).

## Answer now must never silently no-op

A press re-shows the question's existing card only while it streams or within 10 s of finishing (`ANSWER_NOW_REUSE_MS`); a later press starts a fresh answer on the current window, because re-selecting a card Me is already reading looked like a dead button (meeting 71, 2026-12-01). Every press logs one `[sanas] answer-now {"outcome":...}` line and returns the outcome to the overlay, which shows "Still answering, try again when it finishes" for `busy` (Detail and typed Ask share the `hotkey` lane). A new early return in `AnswerNow.run()` needs an outcome, not a bare `return`.

## App icons are generated

`build/icon.*` and `assets/app-icon.png` come from `scripts/icons/make-icons.mjs`; edit the script, not the binaries. `build/` is electron-builder's buildResources (kept out of the asar), so the runtime window icon lives in `assets/`.

## CI on ANU

- **One runner slot, Git Bash only.** Workflows run on `[self-hosted, Windows, X64, sanas-ci]` with
  `shell: bash`; the runner resolves bash from its own `.env` PATH (otherwise the WSL launcher in System32
  wins). Do not add `pwsh`/`windows-latest` steps without checking the runner has the tool pinned in
  `scripts/owner/anu-runner/toolchain.json`.
- **`npm ci` (release build) runs `electron-rebuild` for better-sqlite3.** It normally downloads a prebuilt
  Electron binary; if that fails it falls back to node-gyp and needs ANU's machine Visual Studio Build Tools
  and Python 3. A native-build failure there is an ANU toolchain problem, not a Sanas bug. CI and
  verify jobs use `--ignore-scripts` and never build it.
- **Run-store keys.** `publish` reads `needs.build.outputs.key`; a re-run attempt gets a new key, so
  re-running only `publish` after the build folder expired (3 days) fails with "run store has no
  release-candidate". Re-dispatch the release instead.
- **The packaged smoke is a manual pre-dispatch step** (`scripts/release/smoke/smoke.ps1` after
  `npm run dist`, on Valhalla); no workflow runs it.

## Pre-rewrite git mirrors

The original mirrors moved to the owner's NAS; see the repo-hygiene dk-0dfdf2be manifest.
