## Owner asks (verbatim)

| #   | Owner's words                                                                                                                                     | How satisfied                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | "my sanas doesnt always have the most up to date info to give the best answers" (2026-11-30)                                                      | Per-Job reference doc the owner re-imports; frozen into the next meeting's context.                            |
| 2   | "it would need to be a button that refreshes context from the file that i click not somethign that runs automatically" (2026-11-30)               | Import happens only from an explicit button + native file picker; no watcher/timer/auto-read.                  |
| 3   | "Sanas: skip the M365/OneDrive pull. Build local-file import only (I drop a .txt/.md per job), with the doc-size cap at ~60k chars." (2026-11-30) | Local .txt/.md import only, cap 60,000 chars. Supersedes docs/plans/m365-context-refresh.md (do not build it). |

Mode: prototype. Supersedes the M365 plan. Light work, one developer-light, fast gate only.

## Scope

Per-Job "Reference doc": owner picks a .txt/.md file (native picker in main, like the resume importer), text stored in SQLite with source file name and imported-at time, shown in a Job tab with Import/Replace/Remove, char count and "Imported <time>". Cap 60,000 chars (reject larger with a clear error; do not truncate). UTF-8 only; strip BOM.

Prompt: `MeetingPrompts.begin` reads the stored text once and appends a `<job_reference>` block (labelled untrusted background reference, not instructions) to the static system prompt, placed BEFORE the job notes/talking points/glossary block so the larger stable doc leads the prompt-cached prefix; frozen with the meeting grounding, so re-import affects the next Start only. Escape delimiter like existing candidate/memory blocks.

Model the work on the existing job resume feature (docs/plans/job-resume.md; `db/repos/job/job-resume.ts`, `ipc/jobs/resume/`, `services/jobs/resume/`, `app/jobs/resume/`, resume tab in JobDetail). New table `job_reference_docs` (job_id PK, cascade FK, name, text, imported_at) via the next migration version.

Out of scope: any network/M365, auto refresh, folder import, PDF/DOCX, deletion-UI count changes, meter changes.

## Acceptance

- Import button picks a .txt/.md, saves, shows name/char count/time; Replace and Remove work; >60k rejected.
- Nothing reads the file except the click handler (one structural test: the picker/import is only reachable from the IPC import handler).
- New meeting's system prompt contains the `<job_reference>` block ahead of notes; an existing meeting keeps its snapshot.
- `npm run gate` + vitest on affected paths pass.
- Validation: none (no outcome claim beyond behavior covered by tests; owner checks on a real Job after install).

## Validation

Outcome is measurable only on the installed app with the owner's real doc, so this takes the post-apply exception (not "none"). Baseline (pre-change SHA 7c5e93f, measured by reading the code, no data needed): there is no Reference doc tab, no `job_reference_docs` table and no `<job_reference>` block; the Constellation system prompt contains only notes, talking points, glossary and facts. **Named post-apply check REFDOC-OWNER-01 (installed build, real Constellation job; item stays open until it passes):**

1. Before import: start a meeting; the frozen system prompt has no `<job_reference>` block (baseline preserved).
2. Click Import, pick `as9-doc-extract.md`: tab shows name, char count (~57k, under the 60,000 cap) and "Imported <time>"; nothing is read without the click (no import on launch, tab open, or meeting Start).
3. Start a new meeting: the system prompt contains the `<job_reference>` block ahead of the notes; an already-running meeting keeps its original snapshot; re-import affects the next Start only.
4. Ask a question only the doc answers (e.g. Apigee-only auth since PR 119999); the suggestion uses it. Cache reads (`cacheReadCount`) > 0 on request 2+ of a meeting.
5. Over-cap (60,001 chars) and wrong-extension files are rejected with a clear error; Remove clears it.
   Pass = all five on the installed SHA. Owner-run steps are scripted/driven by the lead where possible (steps 1–3 and 5 verifiable from the DB and logs without the owner); step 4 is a live Q&A check.

## REFDOC-OWNER-01 progress (2026-11-30, installed v0.1.23, SHA a023da5)

Steps 1, 2, 3, 5 verified by the lead from DB + code; step 4 (live Q&A, cacheReadCount > 0) is OPEN and owner-run.

- 1 baseline: the system prompt built without a doc has no `<job_reference>` block.
- 2 import: doc imported to Constellation (job 3) through `importReferenceDocFile` + the `setJobReferenceDoc` SQL: 57,125 chars, under the cap. The UI Import click itself was not driven.
- 3 ordering: prompt built from the real job 3 data with the doc: block at char 4,980, ahead of notes (62,398); length 17,118 -> 74,723. Snapshot-at-Start behaviour is covered by tests; a real Start's grounding row is still to be read after step 4.
- 5 rejection: 60,001-char file rejected "Reference doc exceeds 60,000 characters."; `.pdf` rejected "Choose a .txt or .md file."; 60,000 accepted.
- Also: v0.1.22 shipped a blank window (renderer path via `__dirname`, regression from 2026-11-09); fixed in 7625b24, installed 0.1.23 renders the Live page.
