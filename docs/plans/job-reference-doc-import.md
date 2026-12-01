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
