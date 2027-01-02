# Backkit 0.3.0 Remediation Independent Review

- **Date:** 2027-01-02
- **Reviewer:** Independent, read-only review of the F-01/F-02 remediation
- **Branch:** `fix/backkit-0.3.0-audit-medium-findings`
- **Base / HEAD:** `origin/main` / `HEAD` at `ff66bd3383cac2644be0c030c283f5f8917b3449`
- **Package under review:** `@plughub_/backkit@0.3.0` (held changeset, not activated)
- **Remediation scope:** F-01 and F-02 from `docs/backkit-0.3.0-release-readiness-audit.md`
- **Remediation report reviewed:** `docs/backkit-0.3.0-release-readiness-remediation.md`
- **Write scope:** only this review document was added to the repository. The ten modified tracked files, existing untracked files, held changeset, manifests, and package versions were left untouched. No commits, staging, pushes, merges, publishes, deployments, or changeset activations were performed. Temporary probes and test logs were kept outside the repository under `/data/data/com.termux/files/usr/tmp/opencode/`.

## Executive Verdict

**Pass**

**No actionable defects remain within the F-01/F-02 remediation scope.**

Both MEDIUM findings from the release-readiness audit are correctly and narrowly remediated:

- **F-01:** The generated HTTP timeout now claims the Hono response context with the `504 request_timeout` response and resolves the timeout before aborting provider work. Abort-reactive services that reject with `EmailError('aborted')`, reject with a generic error, or resolve successfully on abort all produce `504`; late rejection/resolution does not overwrite the timeout response or create unhandled rejections; concurrency slots remain held until provider work settles; client abort remains distinct with `408 aborted` and the client abort reason.
- **F-02:** A root metadata update failure now rolls back the completed scaffold. Forced targets are restored from the retained backup (preserving user files, `.env` content/mode, and original target metadata); fresh targets are removed; the CLI fails with a clear, documented error (`METADATA_WRITE_FAILED`, or the preserved existing `CliError` code/hint if root metadata changes concurrently); rollback failure is reported with the backup/target path; and retries succeed without stale target/root metadata.

### Independent Verdicts

| Area                                     | Verdict                                | Basis                                                                                                                                                                                                          |
| ---------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remediation correctness (F-01 + F-02)    | **Pass**                               | Code inspection, focused unit/CLI tests, and independent runtime/CLI probes reproduced and verified both fixes.                                                                                                |
| F-01 timeout lifecycle/HTTP contract     | **Pass**                               | `504` wins for abort-reactive and uncooperative services; no unhandled rejections; slot retention preserved; client-abort `408`/reason distinct. See details below.                                            |
| F-02 metadata rollback/data preservation | **Pass**                               | Forced restore, fresh removal, backup retention, retries, error codes/hints, and `filesCopied` verified. Direct non-atomic root writes are an acceptable documented limitation.                                |
| Regression-test quality                  | **Pass**                               | Tests reproduce the original defects and failure/race paths, check user-data preservation, retention, recovery, and unhandled rejections. Minor optional coverage gaps are listed below; they are not defects. |
| Architecture/scope integrity             | **Pass**                               | No canonical Email API or published Email package changes, no package version/manifest changes, no held changeset movement/activation, no unrelated architecture changes, no weakened security guardrails.     |
| Merge readiness                          | **Ready to merge**                     | F-01/F-02 remediation is merge-ready after normal maintainer review/commit. Do not include unrelated pre-existing untracked files.                                                                             |
| Release readiness                        | **Pass for the remediation gate only** | Remediation removes the two MEDIUM defects. This review **does not recommend activating the held 0.3.0 release**; activation remains a separate, deliberately held maintainer/release-process action.          |

## Findings

**No actionable findings remain.**

| ID  | Severity                                   | File:Line | Evidence                                                                                                   | Recommendation                                                                                                 |
| --- | ------------------------------------------ | --------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| —   | None (0 Critical, 0 High, 0 Medium, 0 Low) | —         | No defect was found in the F-01/F-02 implementation, tests, or documentation within the remediation scope. | None required. Residual risks and optional follow-ups are recorded below as accepted limitations, not defects. |

The observations below are explicitly **non-actionable** for this remediation; they are either pre-existing behavior outside F-01/F-02 or optional future hardening:

- **Non-blocking observation O-1 (client abort with a cooperative/resolving custom service):** `apps/cli/src/lib/emailIntegration.ts:661-729` propagates client abort to the controller, and the middleware/route returns `408 aborted` when body reading observes the abort or the service rejects with `EmailError('aborted')`. An injected custom service that resolves successfully on client abort can still produce `202` (pre-existing), and a provider that ignores abort can hold the slot until timeout/settlement. This does not affect F-01's timeout-status contract or introduce a regression; the added client-abort regression covers the canonical `EmailError` path. Optional future hardening could race/claim incoming abort like timeout, but it is not required for merge.
- **Non-blocking observation O-2 (rollback-failure hint wording):** `apps/cli/src/commands/add.ts:148-171` reports a rollback failure with the underlying error and backup or target path, which is clear and actionable. The generic hint still says to fix root `backkit.json` permissions/filesystem and re-run; when rollback itself failed, the message is the authoritative recovery pointer (and troubleshooting already documents manual backup restore). Optionally tailor the hint for that rare branch in a future change.
- **Non-blocking observation O-3 (fresh-target rollback edge):** `apps/cli/src/lib/scaffold.ts:168-174` removes only the generated target and leaves an empty `backend/` parent, which is intentional to avoid deleting a potentially user-owned directory. Concurrent files placed inside a fresh target during the short scaffold/metadata window would also be removed; this narrow race is accepted and noted below.

## Independent F-01 Assessment

**Files inspected:** `apps/cli/src/lib/emailIntegration.ts`, `scripts/check-scaffolds.mjs`, `packages/email-hono/src/app.ts`, `packages/email/src/adapter.ts`, `packages/email/src/service.ts`, plus Hono `compose`/context behavior in the installed Hono versions.

### Implementation verification

- **Root cause confirmed:** The previous code called `controller.abort()` before resolving the `504` timeout promise and did not claim the Hono context. Hono's `compose` ignores a middleware response once the context is finalized, so an abort-reactive service could finalize `408`/`500`/`202` ahead of the timeout outcome.
- **New ordering (`apps/cli/src/lib/emailIntegration.ts:672-692`):** The timeout callback sets `timedOut = true`, constructs the documented `504 request_timeout` response, assigns it to `c.res`, resolves the timeout promise, and only then aborts the controller with `new Error('Request timed out')`. Assigning `c.res` finalizes the Hono context before provider abort listeners can settle downstream work; resolving before abort also orders the timeout result ahead of abort-triggered promise reactions.
- **Normal completion ordering (`:731-750`):** `Promise.race([settled, timeout])` plus `finally` clearing the timer and detaching the incoming abort listener prevents a late timer from overwriting a normal `202`/`400`/`413`/`408`/route response.
- **Unhandled rejection safety (`:731-743`):** `settled` handles both work fulfillment (slot release, abort-listener detach) and work rejection (slot release, listener detach, rethrow), while `void settled.catch(() => undefined)` prevents unhandled rejections if timeout wins the race and provider work later rejects.
- **Concurrency slot retention:** `releaseSlot()` runs only when the underlying `work` settles, not when the timeout response is returned. A provider that ignores abort retains the slot (second request gets `503 server_busy`), and settling later releases it for subsequent requests. A permanently hung provider can occupy a slot until restart; this is pre-existing, intentional, and covered by tests.
- **Timeout vs client-abort differentiation:** Timeout aborts with `Error('Request timed out')` and returns `504 request_timeout`; incoming client abort aborts with `incomingSignal.reason ?? new Error('Request aborted')` and returns `408 aborted` when detected during body reading, before dispatching, or when the service maps abort to `EmailError('aborted')`.
- **Signal/reason propagation:** `serviceWithSignal` injects the request controller signal via `AsyncLocalStorage` when the service is called without explicit options, preserving explicit options when supplied. The signal is aborted with the timeout or client reason before/at settlement.

### Independent runtime probe

To avoid relying solely on the remediation report or existing fixture output, I generated a fresh HTTP app from the current source via `buildEmailScaffoldPlan`, compiled it with TypeScript against npm-installed public packages in the external fixture (`@plughub_/email@0.1.0`, `@plughub_/email-hono@0.1.0`, `@plughub_/provider-email-smtp@0.3.0`, `hono@5.0.8`), and ran an independent probe:

- Abort-reactive services rejecting `EmailError('aborted')`, rejecting a generic `Error`, and resolving a result on abort all returned `504` with `{ error: { code: 'request_timeout', message: 'Request exceeded the configured timeout' } }`; the observed service signal was aborted with reason `Request timed out`; a subsequent request recovered with `202` and a second send call.
- An uncooperative provider that ignored abort returned `504` on timeout while holding the single concurrency slot; the next request returned `503 server_busy`; after releasing the provider gate, the following request returned `202`.
- A provider rejecting after timeout did not produce an unhandled rejection; the slot remained busy until rejection, then recovered.
- Client abort during an in-flight `EmailError('aborted')` service propagated a custom client abort reason (not the timeout reason) and returned `408 aborted`; recovery returned `202`; a pre-aborted request returned `408` without invoking the service.
- After all cases and a final wait, zero `unhandledRejection` events were recorded.

### Regression-test assessment for F-01

`scripts/check-scaffolds.mjs` now includes `abortReactiveCases` (`scripts/check-scaffolds.mjs:937-1005`) and a client-abort case (`:1008-1065`) in the generated HTTP guardrail script, plus the existing uncooperative-provider, late-rejection, chunked-abort, concurrency, and unhandled-rejection checks (assertion at `:1120`). These tests exercise the actual generated app on a built fixture, check exact `504`/JSON/signal/reason/recovery behavior, distinguish `408`/non-timeout reason for client abort, and verify slot retention and no unhandled rejections. No actionable gap was found; optional additions would be simultaneous timeout/client-abort race coverage, which is not needed to accept the fix.

## Independent F-02 Assessment

**Files inspected:** `apps/cli/src/commands/add.ts`, `apps/cli/src/lib/scaffold.ts`, `apps/cli/src/lib/metadata.ts`, `apps/cli/src/lib/errors.ts`, `apps/cli/tests/cli.test.ts`, `apps/cli/tests/scaffold.test.ts`, `scripts/check-scaffolds.mjs`, `docs/cli.md`, `docs/troubleshooting.md`, `docs/email-packages-migration.md`.

### Implementation verification

- **Root cause confirmed:** `add` scaffolded/overwrote the target first and then called `updateProjectMetadata` without a failure handler. A root metadata write failure escaped as `INTERNAL_ERROR`, leaving the new target/backup on disk while root metadata still named the old provider.
- **Rollback primitive (`apps/cli/src/lib/scaffold.ts:157-174`):** `rollbackScaffold(result)` uses the existing backup/restore path when `result.backupDir` exists: removes the regenerated target and copies the backup back recursively. It leaves the backup directory intact for manual recovery. Without a backup (fresh target), it removes only the generated `result.targetDir`.
- **Failure handler and error mapping (`apps/cli/src/commands/add.ts:144-173`):** `updateProjectMetadata` errors are caught; metadata error text is preserved; an existing `CliError` code and hint are preserved (for example `INVALID_PROJECT_METADATA` if root metadata is concurrently malformed when re-read), otherwise the code is `METADATA_WRITE_FAILED` with an actionable permissions/filesystem hint. Rollback is attempted for both forced and fresh scaffolds. Rollback failures are caught and included in the error message together with the backup path (or target path when no backup exists). `backkit.json` is appended to `filesCopied` only after a successful root update; failures throw before any JSON success output.
- **Error code/type:** `METADATA_WRITE_FAILED` is added to `CliErrorCode` (`apps/cli/src/lib/errors.ts:15`) and documented in the CLI error-code list.
- **`metadata.ts` unchanged:** Root metadata is still updated via direct `writeFile` after reading/merging; validation before scaffold and error propagation are unchanged.

### Forced-target restore and data preservation

- The backup contains the complete prior target (including user files and `.env`). Independent probe verified after a failed forced Resend → SMTP switch:
  - Root `backkit.json` remained byte-identical, including custom fields and original `createdAt`.
  - Target provider reverted to `resend`; `.env` content was restored with mode `0600`.
  - Nested user file and empty user directory were restored; failed switch artifacts (`.env.bak`) were removed.
  - Exactly one sibling backup remained, mode `0700`, retaining the user data.
  - Retrying `--force` succeeded, updated target/root metadata, preserved custom root fields, and included `backkit.json` in `filesCopied`.

### Fresh-target removal and safe retries

- With no existing target and an unwritable root metadata file, `add email` exited `1` with `METADATA_WRITE_FAILED`, left root metadata unchanged, removed `backend/email`, created no backup, and left the intentionally retained empty `backend/` parent. Retrying succeeded and merged `email` into the existing `installed` map without disturbing unrelated entries.
- The same fresh-target rollback was independently verified for the legacy Storage S3 `add` path (shared `add` handler), confirming no regression to non-Email scaffolding.
- Malformed root metadata still fails upfront with `INVALID_PROJECT_METADATA` and creates no target/backup.

### Error messages, recovery guidance, and rollback failures

- Normal metadata failure: JSON error has code `METADATA_WRITE_FAILED`, message includes `Could not update root backkit.json: ...` and the rollback outcome (`Restored the previous target from ...` or `Removed the newly generated target ...`), hint advises fixing root metadata permissions/filesystem and re-running. Tests assert the code, message, and hint, and verify retries.
- Concurrent malformed root metadata: the code preserves `CliError` code/hint (`INVALID_PROJECT_METADATA`) by inspection; no deterministic test exercises this narrow post-scaffold race (optional coverage note).
- Rollback failure: code reports the rollback error and backup/target path rather than swallowing it; there is no automated failure-injection test for rollback failing mid-restore (optional coverage note, not a defect). As noted in O-2, tailoring the hint for this rare branch would be optional polish.
- Docs accurately describe rollback, retention, the new code, and retry guidance in `docs/cli.md:138,166`, `docs/troubleshooting.md:145`, and `docs/email-packages-migration.md:174`.

### Concurrent/partial metadata writes and the non-atomic limitation

`apps/cli/src/lib/metadata.ts:112-136` performs a non-atomic read-modify-write via direct `writeFile`. A mid-write filesystem failure (for example disk full) could leave root `backkit.json` empty/partially written, and concurrent `add` invocations could lose an update. This is pre-existing behavior, intentionally unchanged by the remediation, and documented as a remaining risk in the remediation report. On the next run, `validateProjectMetadata` fails with `INVALID_PROJECT_METADATA` and a fix/remove-file hint before touching targets.

**Judgment:** Direct non-atomic root metadata writes are an **acceptable limitation for this remediation**. The remediation fixes the target/root inconsistency that F-02 identified without expanding scope into atomic-write/locking semantics; the residual failure requires a rare filesystem write failure or concurrent CLI writers, leaves the previous target recoverable from retained backup on forced runs (or removes a fresh target), and is surfaced clearly. If stronger transactional guarantees are desired later, a temp-file + fsync + atomic rename with re-read/merge would be a follow-up improvement, not a merge blocker.

## Regression-Test Quality Assessment

### Coverage quality

- **F-01 guardrails (`scripts/check-scaffolds.mjs:937-1065`, `:1120`):** Reproduce the audit's defect with abort-reactive services that reject with canonical `EmailError`, reject generically, or resolve on abort; assert exact `504` status/body, service signal passed/aborted with timeout reason, next-request recovery, and client-abort `408` with non-timeout reason. Existing tests still cover uncooperative provider slot retention, late rejection, concurrent slot bounds, slow/chunked body timeout/abort, and `unhandledRejection` capture. These are genuine behavior tests against the generated app, not mocks of the middleware internals.
- **F-02 unit tests (`apps/cli/tests/scaffold.test.ts:535-579`):** Verify forced rollback restores provider/user file/`.env`, removes `.env.bak`, and retains backup; verify fresh rollback removes the target.
- **F-02 CLI end-to-end tests (`apps/cli/tests/cli.test.ts:272-397`):** Exercise the real CLI via `chmod 0444` root metadata on forced and fresh paths; assert exit code/stdout/error JSON/message/hint, root preservation, target restoration/removal, backup retention/content, and successful retry. `scripts/check-scaffolds.mjs:1416-1537` repeats forced/fresh/metadata-retention/retry through the built CLI. The root-user skip guard (`skipIf`, `getuid() === 0`) is a reasonable platform limitation for permission-based tests.
- **Defect reproduction vs optional coverage:** All primary F-01/F-02 defects and the critical user-data/retry paths are covered. Optional additions only: deterministic injection of a rollback failure (restore/removal error), deterministic concurrent `INVALID_PROJECT_METADATA` between validate and update, and client-abort with a custom service that resolves on abort. None indicates a known defect.

### Timing/flakiness risk

- Guardrail tests use short real timers (`40-80 ms` timeouts, `20 ms` settle waits) with `3 s` deadlines; abort-reactive settlement is synchronous on abort and microtask ordering makes the assertions deterministic, but extreme event-loop stalls could theoretically affect fixed-timer tests. Independent probes on Node 26/Termux passed repeatedly.
- CLI tests spawn `tsx` subprocesses with a 30 s `spawnSync` timeout and 60 s test timeout. In my focused run of `tests/scaffold.test.ts` + `tests/cli.test.ts` (26 tests), **25 passed** and one **pre-existing, unrelated** test (`prints package-manager-appropriate commands detected up the tree`) failed once with `status 143` after timing out under load; an isolated rerun of that same test passed in 7.58 s. All new F-01/F-02 CLI/unit tests passed, and no flakiness was observed in the new guardrail/probe cases. This is an environment/load sensitivity of the existing subprocess suite, not a remediation regression or blocker.

## Verification Performed

| Check                                                                                                                                                                                                                                                           | Result                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read `docs/backkit-0.3.0-release-readiness-audit.md` and `docs/backkit-0.3.0-release-readiness-remediation.md` completely; inspected full `git diff origin/main` and changed source/tests/docs/scripts                                                          | Completed                                                                                                                                                                                           |
| Focused Vitest run: `tests/scaffold.test.ts` + `tests/cli.test.ts` (26 tests)                                                                                                                                                                                   | 25 passed; 1 existing unrelated package-manager test failed once with status 143 during a load timeout; isolated rerun passed in 7.58 s; all new tests passed                                       |
| Independent F-01 probe: fresh HTTP app generated from current source via `buildEmailScaffoldPlan`, compiled against npm-installed fixture packages (`@plughub_/email@0.1.0`, `@plughub_/email-hono@0.1.0`, `@plughub_/provider-email-smtp@0.3.0`, `hono@5.0.8`) | Pass: abort-reactive `504` cases, signal/reason, slot retention/`503`, recovery, client-abort `408`/reason, pre-aborted `408`, zero unhandled rejections                                            |
| Independent F-02 probe: built CLI (`apps/cli/dist/index.js`, verified to contain the changed rollback/error logic) in disposable projects outside the repo                                                                                                      | Pass: forced restore preserving root/user data/`.env`/mode/backup; fresh removal; legacy Storage S3 fresh rollback; retries; error codes/messages/hints; malformed metadata rejection before writes |
| `pnpm --filter @plughub_/backkit exec tsc --noEmit`                                                                                                                                                                                                             | Pass                                                                                                                                                                                                |
| `node scripts/sync-release-metadata.mjs --check`                                                                                                                                                                                                                | Pass (7 public packages and 3 provider manifests)                                                                                                                                                   |
| `node scripts/check-canonical-email-boundaries.mjs`                                                                                                                                                                                                             | Pass                                                                                                                                                                                                |
| `git diff --check origin/main`                                                                                                                                                                                                                                  | Clean                                                                                                                                                                                               |
| Full workspace build/test/scaffold/package matrices and isolated 0.3.0 release simulation                                                                                                                                                                       | Not re-run in this read-only review (would write build artifacts or require release simulation); CI/release process remains responsible for those matrices                                          |

## Scope and Architecture Verification

- **Git state:** Branch `fix/backkit-0.3.0-audit-medium-findings`; `HEAD` equals `origin/main` at `ff66bd3383cac2644be0c030c283f5f8917b3449`. All remediation changes are uncommitted and unstaged (`git diff --cached` empty). Exactly ten tracked files are modified:
  - `apps/cli/src/commands/add.ts`
  - `apps/cli/src/lib/emailIntegration.ts`
  - `apps/cli/src/lib/errors.ts`
  - `apps/cli/src/lib/scaffold.ts`
  - `apps/cli/tests/cli.test.ts`
  - `apps/cli/tests/scaffold.test.ts`
  - `docs/cli.md`
  - `docs/email-packages-migration.md`
  - `docs/troubleshooting.md`
  - `scripts/check-scaffolds.mjs`
- **No canonical/published package changes:** `packages/`, `registry/`, provider sources, package manifests, lockfiles, and package versions are untouched. `@plughub_/backkit` repository version remains `0.2.0`. `node scripts/sync-release-metadata.mjs --check` (the `pnpm check:release-metadata` check) passed for 7 public packages/3 provider manifests, and `node scripts/check-canonical-email-boundaries.mjs` (the `pnpm check:canonical-email-boundaries` check) passed.
- **No changeset movement/activation:** `.changeset/held/backkit-email-package-glue.md` and `.changeset/config.json` (with `"ignore": ["@plughub_/backkit"]`) are unchanged; no release/version/publish action was taken.
- **No unrelated architecture changes and no weakened guardrails:** The F-01 edit only changes timeout response ordering/context claim inside the generated template. The F-02 edits are localized to rollback/error handling, the new error code, tests, and docs. Warning strings, loopback default, body/timeout/concurrency/shutdown guardrails, SEC-02 warnings, and generated security guidance are unchanged; guards were only added to tests.
- **Out-of-scope findings remain out of scope:** F-03 (`init` partial scaffold behavior), F-04 (`.env` mode doc mismatch; `docs/cli.md:96` still says existing mode preserved while implementation normalizes to `0600`), F-05 (no generated `.gitignore`), F-06 (in-process → HTTP `.env` upgrade keys), and SEC-02 are unchanged as intended by the remediation scope.
- **Working tree preservation:** Pre-existing untracked files (`AGENTS.md`, existing `docs/*.md` reports/ADRs/guides, `gtm-research/`) were not modified. Only this new independent review document was added by this review.

## Remaining Risks and Accepted Limitations

1. **Rollback failure cannot be made fully atomic:** If restore/removal itself fails (permissions, disk space, I/O error), the target may be partially restored, missing, or remain fresh-generated/partial. The CLI catches and reports the rollback error with the backup path (forced) or target path (fresh), and retains the backup. Manual recovery from backup may be required. This is documented and accepted; no test injects this error path.
2. **Concurrent user changes during rollback:** A forced rollback restores over the target, and a fresh rollback removes the generated target; files changed/created concurrently in that target during the short scaffold→metadata window could be overwritten/removed. Backup retention mitigates forced-target cases; the window is narrow and this is documented as accepted.
3. **Direct non-atomic root metadata writes:** As assessed above, mid-write failure can corrupt root `backkit.json`, and concurrent `add` processes can lose updates. Accepted limitation for this remediation; atomic rename/locking is optional future work.
4. **Uncooperative/permanently hung provider slot retention:** `F-01` correctly preserves slot retention until provider work settles. A provider that never settles keeps its concurrency slot until process restart; this is pre-existing, intentional, and tested (busy `503` until release).
5. **Client-abort nuances for non-cooperative/resolving custom services:** Pre-existing behavior noted in O-1; canonical abort path is tested and timeout fix does not regress it.
6. **Backup retention/cleanup:** Backups contain full prior targets (including `node_modules`/`dist`) and are not automatically pruned; repeated forced runs/failed retries can accumulate backups. This is pre-existing operational behavior, unchanged.
7. **Review verification limits:** To preserve the repository read-only, I did not re-run the full repository-wide build/test/scaffold/package matrices or an isolated 0.3.0 release simulation; I independently ran focused CLI/unit tests, external generated-app HTTP probes, independent F-02 CLI probes, and read-only metadata/boundary/typecheck/diff checks. CI and the separate release process remain responsible for the full matrix at merge/activation time.
8. **Release activation remains held:** No changeset activation or publishing was performed, and this review does not recommend activating the held 0.3.0 release. Package versioning, release workflow execution, and post-publish consumer checks remain separate deliberate steps.

## Working Tree Status Report

At review completion:

- **Modified tracked files:** the ten files listed in Scope and Architecture Verification (pre-existing remediation changes, uncommitted/unstaged).
- **Added file by this review:** `docs/backkit-0.3.0-remediation-independent-review.md`.
- **Staged changes:** none.
- **Untracked files preserved:** `AGENTS.md`, `gtm-research/`, and pre-existing `docs/*.md` files including `docs/backkit-0.3.0-release-readiness-audit.md` and `docs/backkit-0.3.0-release-readiness-remediation.md`.
- **Repository source/manifests/changesets:** untouched; no commits, pushes, merges, publishes, deployments, or changeset activations.
- **Temporary artifacts:** all probe/test artifacts created by this review remain outside the repository under `/data/data/com.termux/files/usr/tmp/opencode/backkit-review/`; pre-existing reference artifacts under `/data/data/com.termux/files/usr/tmp/opencode/backkit-audit/` were not modified.

## Final Direct Answer

**Are F-01 and F-02 correctly remediated with no actionable defects remaining?**

**Yes.** F-01's timeout outcome reliably wins for abort-reactive and uncooperative services while preserving slot retention, client-abort differentiation, reason propagation, and rejection safety. F-02 restores/removes the target on root metadata failure, preserves user data and backups, maps errors clearly, and supports safe retries; remaining non-atomic root metadata write behavior is an acceptable documented limitation.

**Merge recommendation:** The remediation changes are **ready to merge** after normal maintainer review/commit, excluding unrelated untracked files. **Release-activation recommendation:** This review does **not** recommend activating the held 0.3.0 release; it independently verifies only the F-01/F-02 remediation and leaves release activation to the documented, separate maintainer process.
