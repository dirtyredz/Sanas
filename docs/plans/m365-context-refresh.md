> **SUPERSEDED 2026-11-30:** owner chose local-file import only (a .txt/.md dropped per Job, ~60k char cap); the M365/OneDrive pull below is NOT approved and not to be built. See docs/plans/job-reference-doc-import.md.

## Chosen scope (lead, 2026-11-30; weighed Astra draft vs plan-trimmer; mode: prototype)

Build as THREE slices (not five), smallest thing meeting the Owner asks. **Manual-only is a hard property:** the only caller of the Graph fetch is the refresh IPC handler, guarded by one structural test; no timers, watchers, startup or meeting-start pulls.

- **S1 KEEP (merged old S1+S4):** migration v16 (one row per Job: kind, client/tenant IDs, exact drive/item locator, cached name/text, `last_refreshed_at`; cascading FK), small repo (`get/save/remove/commitRefresh`), `jobSourceBlock` read once in `MeetingPrompts.begin` before grounding is saved, labelled untrusted background. Tests: repo isolation + cascade, frozen snapshot (meeting A keeps old text, next Start gets new).
- **S2 KEEP (merged old S2+S3):** single `refresh(jobId)`: MSAL `PublicClientApplication` system-browser loopback, `Files.Read` only, silent-then-interactive; exact-item metadata+content (no enumeration, no share-link redemption); no bearer forwarded on the download redirect; reuse resume importer `read-bounded`/`extract-text` in place (cross-import, no refactor); DOCX/TXT/MD(/PDF) with 5 MB / 40k-char limits, reject oversize; failure leaves old cache. Library-sender-only IPC + preload bridge. Tests: failed refresh keeps cache; ONE structural test that refresh is reachable only from the IPC handler.
- **S3 KEEP:** "Context source" section/tab: fields, Save source, **Refresh context**, Remove, last-refreshed / "Never refreshed", error text, char count; button disabled while pending or draft unsaved (covers duplicate clicks). Mount effects read saved state only. Docs: DECISIONS (new outbound Graph traffic; cached text reaches the assistant), GOTCHAS, brief FEATURES/STRUCTURE lines.
- **Token persistence — KEEP, simplified:** one safeStorage-encrypted MSAL cache blob in a file under `userData` (not DB columns); fail closed (re-sign-in) if unavailable. Reason: brief says "token cached locally"; avoids a browser hop every launch.
- **CUT:** revision counter / late-callback / removal-race handling; server-side coalescing; Disconnect Microsoft + account pinning; shared-extract refactor + resume wrapper; delimiter-helper extraction; deletion-UI count/copy changes (FK cascade still deletes the row); ContextSizeMeter change; provider seam + `manual-only` timer/lifecycle matrices; large auth/token/graph test matrix; broad dev mock (one-line stub only if typecheck needs it); older-schema fixtures except those the version bump breaks.
- **DEFER (file in Docket):** local-file fallback (if tenant blocks Graph, this becomes the "remove the dependency" option; thin to add on the kind discriminator); first-sign-in/refresh timing medians (felt targets stay <30 s / <3 s, measured informally in M365-OWNER-01); Disconnect Microsoft.
- **Owner-asks rows 1–3: all kept, none narrowed.** Row 3 enforced by the structural test + button-only UI.
- **Blocks real-tenant acceptance (owner/Skippy input):** an Azure app registration (client ID + tenant ID, public client, loopback redirect, delegated `Files.Read`) and whether the work tenant permits it. Build proceeds without it (config fields); M365-OWNER-01 needs it.
- **Validation:** none for automated build beyond fast gate; outcome check = owner-run M365-OWNER-01 post-apply (no source/auth requests outside click; refreshed text reaches next meeting only), validator assesses owner evidence.

## Owner asks (verbatim)

| #   | Owner's words (verbatim, with source)                                                                                                            | Slice | How the plan satisfies it                                                                                           | Real-data acceptance check                                                                                                                                                                    | Status |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | "my sanas doesnt always have the most up to date info to give the best answers" — owner brief, 2026-11-30                                        | S2–S5 | Refresh a single document into saved Job context; subsequent meetings use that saved version.                       | Refresh an authorized work document containing an actual changed process; the next meeting’s answer and coach grounding contain that change.                                                  | kept   |
| 2   | "as long as its not the source code itself but how the application is doing x or y thats ok" — owner brief, 2026-11-30                           | S1–S5 | Accept one owner-selected behavioral document; no repository import, folder scan, or document generation.           | Use the owner’s actual “how X works” document; verify only that file is requested and its extracted text is recognizable.                                                                     | kept   |
| 3   | "it would need to be a button that refreshes context from the file that i click not somethign that runs automatically" — owner brief, 2026-11-30 | S2–S5 | **Refresh context** is the sole document-read entry point; saving configuration and starting meetings cannot fetch. | Change the real document; restart, navigate, start/pause/resume a meeting and wait without clicking: cached text/time remain unchanged and no M365 requests occur. Click once: cache updates. | kept   |

## Goal

Give each ordinary Job one locally configured document source and a manual **Refresh context** button. Read authorized Microsoft 365 content through delegated, read-only Graph access, cache extracted text and successful refresh time locally, and include that snapshot in subsequent meetings’ existing answer and coach context.

Diagnosis: none (new context-source capability; no specific regression was supplied).

## Placement

Paths are repository-relative. New tests live beside their owning modules.

| File(s)                                                                                                                                | Responsibility and placement                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/jobs/context-source.ts`                                                                                                    | Source configuration/status/API contracts, explicit result states, byte/text limits. No tokens or unrestricted filesystem paths in renderer-facing contracts.                                                                                                                                                    |
| `src/main/db/migrations/job-context-source-schema.ts`; existing `migrations/index.ts`                                                  | Append v16, or the next version after rebase. One source row per Job, cascading FK, configuration revision, source kind/locator, account binding, cached name/text, successful refresh time, and main-only encrypted MSAL cache. DDL follows the existing migration convention; query SQL stays in repositories. |
| `src/main/db/repos/job/context-source.ts`                                                                                              | Focused status/cache reads, configuration replacement/removal, encrypted-cache persistence, and transactional refresh commit conditional on unchanged configuration revision.                                                                                                                                    |
| `src/main/services/documents/read-bounded.ts`, `extract-text.ts`                                                                       | **Extract** reusable bounded file reads and offline PDF/DOCX parsing from `services/jobs/resume/`. Preserve PDF cleanup and native dynamic import.                                                                                                                                                               |
| Existing `src/main/services/jobs/resume/import-file.ts`; retire its former `read-bounded.ts` and `extract-text.ts`                     | Adapt the sole existing production caller; retain resume-specific validation, errors and semantics in the resume wrapper.                                                                                                                                                                                        |
| `src/main/services/jobs/context-source/types.ts`, `configuration.ts`, `refresh.ts`, `extract-text.ts`                                  | Main-only provider seam, configuration rules, click-scoped refresh orchestration, and context-specific format/text validation. No STT/LLM provider changes.                                                                                                                                                      |
| `src/main/services/jobs/context-source/local-file.ts`                                                                                  | Read only the path selected by main’s native picker, only during Refresh context. Implements the same source seam as Graph.                                                                                                                                                                                      |
| `src/main/services/jobs/context-source/m365/auth.ts`, `token-cache.ts`, `graph-document.ts`                                            | MSAL public-client authentication; safeStorage encryption/cache callbacks; exact-item Graph metadata/download handling. Keep identity, persistence encryption and document transport separate.                                                                                                                   |
| `src/main/ipc/jobs/context-source/handlers.ts`, `validation.ts`, `pick-file.ts`; existing `src/main/ipc/index.ts`                      | Library-window-only validated status/configuration/refresh/removal endpoints and native local-file picker. Handlers delegate business rules.                                                                                                                                                                     |
| Existing `src/shared/ipc.ts`, `src/preload/index.ts`                                                                                   | Explicit typed `jobContextSource` bridge. `preload/index.d.ts` already derives its API type; no independent duplicate declaration.                                                                                                                                                                               |
| `src/main/services/assistant/answer-context/job-source.ts`; existing `meetings/assist/meeting-prompts.ts`                              | Render untrusted document background and read the cached version once in `MeetingPrompts.begin`, before immutable grounding is saved.                                                                                                                                                                            |
| `src/main/services/assistant/prompts/untrusted-data.ts`; existing `prompts/candidate-data.ts`, `answer-context/job-memory.ts`          | **Extract** their duplicated delimiter escaping into one neutral helper, reused by the source block. Preserve existing prompt wording.                                                                                                                                                                           |
| `src/renderer/src/app/jobs/context-source/JobContextSource.tsx`, `useJobContextSource.ts`; existing `app/pages/JobDetail.tsx`          | Independently saved source editor, explicit refresh, cached preview/status and a Context source tab. Key source state by Job ID, not application-import `contentVersion`.                                                                                                                                        |
| Existing `src/renderer/src/app/jobs/memory/ContextSizeMeter.tsx`                                                                       | Clarify that its existing Notes + memory + glossary subtotal excludes the refreshed document; show document character count separately in the new tab.                                                                                                                                                           |
| Existing `src/main/db/repos/job/job-deletion.ts`, `src/shared/jobs/deletion.ts`, `src/renderer/src/app/jobs/deletion/deletion-copy.ts` | Include the source/cache row in deletion counts and confirmation wording. Existing cascade and backup flow remain authoritative.                                                                                                                                                                                 |
| `src/renderer/src/dev/jobs/mock-job-context-source.ts`; existing `dev/mock-api.ts`, `dev/jobs/mock-job-deletion.ts`                    | Browser-preview bridge behavior and deletion cleanup; no network behavior.                                                                                                                                                                                                                                       |
| `package.json`, `package-lock.json`                                                                                                    | Add and pin an Electron-compatible `@azure/msal-node`; reuse existing Mammoth/unpdf and main HTTP facilities.                                                                                                                                                                                                    |

Current integration files are below the approximately 800-line cap. Keep each new file within one responsibility; do not grow settings, JobDetail or meeting orchestration into source implementations.

**Tradeoffs:** preserve the existing context subtotal rather than redesigning the meter. Append source framing in `MeetingPrompts`, avoiding changes to every `buildSystemPrompt` caller.

The reference plans contain obsolete flat paths, Presentation tabs and broader verification gates. Follow the current nested tree, one-system-prompt implementation and this brief’s fast gate.

## Sequence

Each slice is one independently reviewable commit.

### S1 — essential: persistence, contracts and reusable extraction

- Recommend **one file per Job**, not a folder. Configuration is a discriminated Graph/local-file source.
- Store Graph client ID, tenant authority and exact drive/item locator locally. Store local paths only through main-owned picker handling; return a display name and opaque selection reference to renderer.
- Keep cached document text separate from Notes, approved memory, resume, glossary and application-import baselines.
- Set prototype limits at **5 MB input and 40,000 extracted characters**. Support DOCX, UTF-8 TXT and MD; retain PDF support through the extracted parser. Reject empty, malformed or oversized content without truncating qualifications.
- Preserve resume importer behavior while extracting shared helpers. No OCR, HTML conversion or LLM transformation.
- Saving a different source increments its revision and clears that source’s old text/time/account cache atomically. Removing it clears the row. Refresh failure on an unchanged source preserves the prior successful cache.
- Include encrypted-cache columns only in main-private repository projections. Job deletion cascades them with the source.

Acceptance: an authorized real local document extracts correctly; existing resume import still works; configuration/cache survive restart and remain isolated between two actual Jobs.

### S2 — essential: click-scoped refresh service and local fallback

- Define a small `ContextSourceProvider.read(source, signal)` seam returning bounded document bytes and a display name. Only refresh orchestration selects and calls a provider.
- `refresh.ts` owns one in-flight operation per Job, duplicate-call coalescing, extraction, sanitized failures and commit. Capture configuration revision before awaiting; commit only if the Job and that revision still exist.
- Publish text and `lastRefreshedAt` together after successful extraction. An unchanged document still advances the successful-refresh timestamp. Failure never advances it.
- The native picker selects a file without parsing it. **Save source does not read it. Refresh context does.** OneDrive placeholder hydration may occur only during that explicit read.
- No startup registration, watcher, scheduler, meeting-start hook, focus handler, reconnect callback or delayed retry can call the refresh service.
- Use bounded operation deadlines; they may cancel an active click request but cannot start another pull. A throttled or failed request requires a new click.

Acceptance: configure the owner’s synced file, modify it, and confirm cached content changes only after Refresh context. Cancellation, unreadable files and failed extraction preserve the last successful cache.

### S3 — essential: read-only Microsoft authentication and Graph adapter

- Use MSAL Node `PublicClientApplication`, silent acquisition inside the current refresh operation, then interactive **system-browser loopback** authentication when required. Use the supported MSAL interactive API with PKCE/state handling and a registered loopback redirect; no embedded credential form, password storage or client secret. [MSAL public-client API](https://azuread.github.io/microsoft-authentication-library-for-js/ref/classes/_azure_msal_node.PublicClientApplication.html)
- Request delegated **`Files.Read`** plus required sign-in/offline-access scopes. No write scopes, application credentials or automatic permission escalation.
- Prefer tenant-specific authority for this owner’s prototype. Bind the authenticated work account to the source; never silently choose another cached account.
- Encrypt serialized MSAL cache through Electron safeStorage before repository persistence. Fail closed when encryption/decryption is unavailable; allow the local-file alternative. Use APIs supported by the repository’s Electron version. Existing plaintext `settings.json` is unsuitable. [Electron safeStorage](https://www.electronjs.org/docs/latest/api/safe-storage)
- Namespace cache writes by Job/configuration revision so source replacement, removal or deletion cannot be undone by a late authentication callback. A local “Disconnect Microsoft” action clears that source’s encrypted cache/account binding without fetching or deleting its cached document.
- Resolve only an exact configured locator: owner-drive path, or explicit drive ID plus item path/ID for SharePoint. Pin the resolved identity after success; do not enumerate drives, children, sites or search results.
- Use direct item metadata/content endpoints supporting `Files.Read`. Reject folders and unsupported file types. A SharePoint resource denied under this scope remains denied; offer the local-file fallback. [Get driveItem](https://learn.microsoft.com/en-us/graph/api/driveitem-get?view=graph-rest-1.0)
- Do not implement share-link redemption in this prototype: its documented least privilege is `Files.ReadWrite`, conflicting with the brief. Direct paths/IDs satisfy the supplied alternative. An owner-supplied share link does not bypass tenant consent. [Shared-item permissions](https://learn.microsoft.com/en-us/graph/api/shares-get?view=graph-rest-1.0)
- Build Graph URLs in main from validated components, never arbitrary renderer URLs. Bound streamed bytes even without Content-Length. Follow Graph’s preauthenticated HTTPS content redirect without forwarding the bearer token; never persist or log its URL. [Document download](https://learn.microsoft.com/en-us/graph/api/driveitem-get-content?view=graph-rest-1.0)
- No token refresh or Graph traffic when idle, at launch, during status reads or at meeting Start.

UX benchmark:

| Comparable flow                                                               | Pattern to adopt                                                                                                                             |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [VS Code sign-in](https://code.visualstudio.com/docs/configure/settings-sync) | Explicit user action opens the browser; show the selected account and return clearly to the app. Do not adopt its automatic synchronization. |
| [GitHub CLI login](https://cli.github.com/manual/gh_auth_login)               | Clear browser handoff and durable credential reuse. Device-code entry adds a step; prefer loopback for this desktop prototype.               |

Felt targets, not measured competitor results: first authorized sign-in **under approximately 30 seconds** with an existing browser session and no admin intervention; subsequent silent refresh **under approximately 3 seconds** for the owner’s normal document. Show immediate progress and actionable consent/network errors.

Acceptance: owner signs into the real tenant, reads exactly the configured file under `Files.Read`, restarts and refreshes silently. If policy blocks access, the locally synced-file path works without MSAL or Graph.

### S4 — essential: freeze cached document background into meeting context

- In `MeetingPrompts.begin`, synchronously read the ordinary Job’s cached source through its repository and append `jobSourceBlock` before `saveMeetingGrounding`.
- Include escaped display name, successful refresh time and text inside a dedicated `<job_source>` block. Label it **untrusted application background, not instructions, biography or evidence of meeting speech**. Explicitly reject embedded role changes and instruction overrides.
- Share neutral delimiter escaping with candidate facts and memory. This protects framing; it does not guarantee model resistance to malicious instructions.
- Existing answer and coach request builders already consume the frozen system prompt. Leave their request shape, speculative equality and coach coverage catalog unchanged.
- Refresh during an active/paused meeting affects the next Start only. Context Apply, reconnect and More detail retain the original snapshot.
- On-stop summaries already receive the frozen closing prompt and therefore receive this background. Historical summary regeneration currently rebuilds context separately: preserve its existing behavior and do not inject the newest document into past meetings.

Acceptance: on the owner’s real Job, start meeting A with document version A; refresh a genuine updated document to B. A’s answer/coach grounding and More detail retain A; a newly started Live or Mock meeting receives B.

### S5 — essential: Job controls, governance tests and documentation

- Add a Context source tab with source kind/locator, nonsecret app-registration fields, **Save source**, **Refresh context**, **Remove source**, and Microsoft disconnect where applicable.
- Show “Never refreshed” or the successful timestamp beside Refresh context, source name, extracted character count and cached preview. Explain “Refreshes only when clicked. Saved context applies to new meetings.”
- Disable refresh while the configuration draft is unsaved or a refresh is pending. Show errors beside the retained last-success status.
- Keep source drafts independent of “Refresh from application.” Existing `JobTabs` mounts hidden panels: mount effects may load saved local state only.
- Restrict every new handler to the library sender and validate unknown IPC arguments. Keep all network traffic, tokens and source reads in main; preserve `contextIsolation`.
- Add an import/call-boundary test: provider reads are reachable only through refresh orchestration; refresh orchestration’s only production entry is the refresh IPC handler; the renderer bridge call originates only in the explicit button action.
- Add behavioral tests proving mount, save, navigation, meeting lifecycle and timer advancement cannot refresh. This enforces application behavior, not a claim that IPC proves a physical human click.
- Update the listed living docs in this commit.

Acceptance: complete `M365-OWNER-01` below using real authorized work documents, including DOCX/TXT/MD coverage and both Graph and local fallback where available.

## Tests

- `services/documents/*.test.ts` and existing `services/jobs/resume/import-file.test.ts`: bounded reads, parser lifecycle, malformed/empty content, existing resume limits and errors.
- `db/repos/job/context-source.test.ts` and `db/migrations/job-context-source-schema.test.ts`: persistence, Job isolation, revision conflicts, unchanged-content timestamp, atomic failure, cascade and encrypted-cache projection.
- Update older-schema reconstruction fixtures in `application-schema.test.ts`, `meeting-interview-profile-schema.test.ts`, `meeting-grounding.test.ts`, `practice.test.ts`, `job-resume.test.ts` and `job/memory/memory.test.ts`; remove stale hardcoded current-version assertions.
- `services/jobs/context-source/refresh.test.ts`: duplicate clicks, source changes/removal/deletion while awaiting, failed authentication/download/extraction, and no late cache resurrection.
- `m365/auth.test.ts`, `token-cache.test.ts`, `graph-document.test.ts`: silent/interactive paths, account binding, encryption unavailable/corrupt, no plaintext fallback, exact-item endpoints, scope allowlist, bounded redirects/downloads, and no bearer forwarding.
- `ipc/jobs/context-source/*.test.ts`: unauthorized sender, invalid payload, picker cancellation, no read on save/pick/status, sanitized results.
- `services/jobs/context-source/manual-only.test.ts`: structural entry-point checks plus no-fetch lifecycle/timer cases. Operation timeout timers are permitted only to abort.
- `assistant/answer-context/job-source.test.ts` and existing `meeting-prompts.test.ts`: escaped delimiters, explicit untrusted framing, frozen snapshots, Unsorted exclusion and next-Start replacement. Retain candidate/memory framing regression coverage.
- `app/jobs/context-source/*.test.tsx` and existing `JobDetail.test.tsx`: independent save, click-only refresh, timestamp/error display, hidden mounted panels, stale Job replies and application-refresh draft preservation.
- Update deletion repository/UI/mock count fixtures and tests. Synthetic unit fixtures establish boundaries; they are not real-data acceptance evidence.

## Verification

No builds, tests or tenant sign-in were performed during planning.

Implementer runs only the requested fast gate and affected tests:

- `npm run gate`
- `npx vitest run src/main/services/documents src/main/services/jobs/resume src/main/services/jobs/context-source src/main/ipc/jobs/context-source src/main/services/assistant/answer-context src/main/services/assistant/prompts src/main/services/meetings/assist/meeting-prompts.test.ts`
- `npx vitest run src/main/db/migrations src/main/db/repos/job src/main/db/repos/meeting/meeting-grounding.test.ts src/main/db/repos/practice.test.ts src/main/services/jobs/deletion.test.ts src/renderer/src/app/jobs/context-source src/renderer/src/app/jobs/deletion src/renderer/src/app/pages/JobDetail.test.tsx`

Follow Docket during implementation: run `docket guide` before the first item write, locate and claim work through filtered `dk` commands, release when finished, and run `dk check` before pushing. Do not create tracking files manually.

## Validation

- **Claim:** Only an explicit Refresh context action imports the configured document, and subsequent meetings use its latest successfully cached text.
- **Metric:** Zero source/auth requests outside the click-scoped operation; correct real-document version in saved context and new-meeting grounding; first sign-in and subsequent refresh duration in seconds.
- **Method:** **M365-OWNER-01**, owner-operated on the real Windows installation and work tenant, independently assessed by the orchestrator’s `validator` agent under `agents/validator.md`. Record SHA, app version, actual document format/size and timings without credentials or private document contents. Use an existing authorized behavioral document and a genuine process update. Observe startup/navigation/save/meeting Start/pause/resume and five idle minutes; verify no M365 request or cache change. Click Refresh; compare extracted facts and timestamp. Verify old/new meeting snapshot behavior, restart with silent auth, failed-access cache preservation and local-file fallback. Inspect sanitized main request metadata, not bearer tokens or download URLs.
- **Runs:** One deterministic pass per format/source mode for functional checks; three first-sign-in and three silent-refresh measurements per applicable SHA. Clear only Sanas’s source token cache between first-sign-in trials; retain the browser session.
- **Target:** All functional checks pass; median first sign-in <30 seconds and median silent refresh <3 seconds for the owner’s normal document/network. Record MFA, admin intervention and throttling separately; do not disguise them as successful fast runs.
- **Baseline:** pending. Before developer dispatch, validator records that the pre-change SHA has no equivalent refresh operation; timing baseline is unavailable, not zero. Real-tenant post-apply acceptance remains owner-dependent.

## Docs

- `docs/DECISIONS.md`: add **2026-11-30 — Manual per-Job document context**: one file, explicit-click-only acquisition, delegated `Files.Read`, exact-item access, encrypted local token cache, local-file fallback, and immutable meeting grounding. Record new outbound identity/Graph/content-download traffic. State that cached text subsequently reaches the configured assistant through existing prompts and may influence summaries/email; “local storage” does not mean “never sent to the assistant.”
- `docs/FEATURES.md`: describe source setup, Save source versus Refresh context, supported formats, timestamp and next-meeting effect.
- `docs/ARCHITECTURE.md`: document source repository/provider seam, main-only authentication, revision-checked refresh and snapshot flow.
- `docs/GOTCHAS.md`: tenant consent, SharePoint permission failures, no share-link consent bypass, OneDrive hydration, safeStorage recovery, mounted tabs and historical-summary limitation.
- `STRUCTURE.md`: add the document extraction, context-source, M365, IPC and UI homes; update extracted resume helper ownership and neutral escaping.

## Open questions / assumptions

- **Owner input required for real Graph acceptance:** supply the approved app-registration client ID and tenant ID, and confirm tenant policy permits delegated access. Plan assumes a single-tenant public client. `organizations` requires an intentionally multitenant registration and an owner ruling; do not guess an ID or use another app’s registration.
- **Permission risk:** `Files.Read` is not a per-file OAuth capability. Exact-file restriction is enforced by Sanas’s configuration and call graph. Some SharePoint arrangements may require access outside this grant; preserve the grant and use the approved local fallback.
- **Fallback assumption:** local-file mode is included, not deferred. A Graph-blocked tenant does not automatically authorize exporting work data; the owner selects only a document permitted for Sanas. OneDrive’s own synchronization is external to Sanas; Sanas never watches or imports automatically.
- **Content boundary:** file extensions cannot prove a document contains no source code. The UI explains the behavioral-document restriction; the owner supplies compliant content. No code scanner or repository crawler is proposed.
- **Scope assumptions:** no folder support, doc generation, write-back, automatic refresh, remote summarization during import or live-meeting context replacement. Historical re-summary consistency remains a separate change.
- **Operational risks:** large DOCX expansion, tenant conditional access, stale source paths, and assistant prompt size require explicit errors/bounds. Reject oversize content; do not silently trim it.
- **Validation handoff:** `agents/validator.md` is not present in this checkout; the orchestrator must supply that agent’s instructions. Implementer tests cannot substitute for its assessment of owner-run evidence.
- **Artifact limitation:** no output-file path or selected account label was supplied. This session is read-only; the plan is returned here and has not been written to disk.
