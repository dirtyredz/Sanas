# Push batch: NAS name scrub and header fix (dk-1b60c18d, dk-5c3ccc49)

## Owner asks (verbatim)

| Owner's words (source)                                                                              | Item | Status |
| --------------------------------------------------------------------------------------------------- | ---- | ------ |
| "We have tokens to burn, review other active projects for work to be done." (Skippy dispatch brief) | both | kept   |

No other verbatim owner line is recorded for either item. Their asks are the Docket text below.

## Plan

| Item        | Goal (Docket)                                                     | Acceptance                                                                                                                                                                                                                                     | Out of scope            |
| ----------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| dk-1b60c18d | Remove the NAS host name before the next push; no history rewrite | No tracked file names the host. The install backup keeps its behaviour: the share now comes from the user variable `SANAS_BACKUP_SHARE`, local fallback when unset. A configured destination that retention would not prune is not written to. | History rewrite         |
| dk-5c3ccc49 | Header must not slide under the caption buttons                   | At widths 900 to 1300, idle and crowded, no header control passes the caption area and no nav label wraps                                                                                                                                      | Anything but the header |

Fast gate: `npm run gate`, touched-area vitest, `scripts/release/install` tests.

## Validation

- **dk-1b60c18d:** none (scrub and script configuration).
- **dk-5c3ccc49**
  - Metric: pixels by which the rightmost header control passes the caption-button area; count of wrapped nav labels.
  - Method: hidden Electron window (`show:false`, same title-bar options as `src/main/windows/app-window.ts`), renderer on the mock bridge, isolated temporary userData, widths 900, 1000, 1060, 1100, 1140, 1180, 1240, 1300, idle and crowded (meeting pill). Same driver on both SHAs. Never show a window.
  - Runs: one per SHA (deterministic layout).
  - Baseline: `eff9eee`. Candidate: `5b00435`.
  - Target: candidate has zero overlap and zero wrapped labels in all 16 cases; baseline shows the fault in at least one.
