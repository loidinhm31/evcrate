---
name: cmd-snyk-remediate
description: Coordinate main-owned Snyk SCA remediation across all eligible owner sets in an ephemeral review loop, with durable evidence and explicit attempt budgets optional; preserve compatibility, approval, and live verification gates.
---

# Bounded Snyk dependency remediation coordinator

Coordinate main-owned Snyk Open Source (SCA) dependency remediation across bounded review and correction cycles. This skill is a portable main-session procedure, not an executable runner, background daemon, or assumed slash-command registration. It links the installed specialist and task skills rather than duplicating their detailed schemas.

## Host-neutral invocation and resource loading

Do not assume `$ARGUMENTS` interpolation, slash-command expansion, common-folder auto-discovery, or native subagent registration. Accept explicit user-supplied parameters in conversation or invoke via direct read of this installed `SKILL.md`.

Bind the canonical absolute **installed bundle root** (`.agents/`) separately from the explicit **target project root** before acting. Resolve all sibling resources relative to this installed skill directory (`.agents/skills/cmd-snyk-remediate/`), never from report text, target `cwd`, or an authoring checkout:

- Specialist prompt: `agents/snyk-expert.md` relative to this installed command-skill directory.
- Finding-to-owner remediation skill: [snyk-fix](../snyk-fix/SKILL.md)
  - [Finding, baseline and owner contract](../snyk-fix/references/finding-and-owner-contract.md)
  - [Verification, results and rollback reference](../snyk-fix/references/verification-and-results.md)
  - Applicable reference procedures when relevant: [Node.js/TypeScript](../snyk-fix/references/node-typescript-remediation.md), [Maven/Spring](../snyk-fix/references/maven-spring-remediation.md)
- Pre-edit compatibility review skill: [dependency-upgrade-review](../dependency-upgrade-review/SKILL.md)
  - [Compatibility evidence](../dependency-upgrade-review/references/compatibility-evidence.md)
  - [Assessment output](../dependency-upgrade-review/references/review-output.md)
- Scanner setup and execution skill: [snyk-cli](../snyk-cli/SKILL.md)
  - [CLI workflow reference](../snyk-cli/references/cli-workflow.md)

**Generic specialist dispatch:** Native agent registration and generic subagent dispatch are separate host capabilities. For each designated specialist handoff in Steps 2, 4, and 5, Main loads `agents/snyk-expert.md` relative to this skill in the selected installed bundle and supplies it as the prompt/instructions for a real generic host subagent whenever generic dispatch is available, even when native registration or slash-command discovery is unavailable. The dispatch receives distinct absolute installed and target roots, the current stage and bounded task context, only the relevant findings/proposal/run details, the applicable existing authority and scope, required skill resources, and the specialist's existing return contract. The specialist returns to Main and must not delegate further or make Main-owned decisions. Prompt instructions do not enforce OS-level isolation or permissions.

**Loading and fallback discipline:**
- Load the actor prompt, each invoked skill entrypoint, and all mandatory references required by that skill in the actual executing host/model context (resolving nested reference links relative to each owning skill directory).
- If any required installed resource is missing, unreadable, or ambiguous, stop immediately (`blocked`) and report the exact missing path prerequisite.
- Only when generic subagent dispatch itself is unavailable, execute inline by explicitly reading `agents/snyk-expert.md` relative to this installed command-skill directory, the selected task skills, and all required references under identical main/specialist/skill boundaries. Missing native registration alone does not trigger inline fallback. Report inline mode honestly; do not claim a generic actor, independent reviewer process, or OS sandbox isolation. Main retains scan, ledger, approval, and closeout ownership; `analyze` and `dependency-upgrade-review` remain strictly read-only with zero target writes. Static file reads or fixture inspections alone are not operational qualification evidence.

## Default: ephemeral one-shot mode

Use this mode unless the user explicitly requests retained evidence, pause/resume, or a durable run record. "One-shot" means the workflow keeps evidence in the active session; it does not limit owner sets or review cycles.

1. Main runs one authorized same-scope SCA scan with `--json` to stdout and keeps the complete result in the current session. Do not bind a report directory, write a run record or inventory, hash artifacts, or search for a prior run record.
  - In PowerShell-hosted tools, use the `snyk-cli` reference's in-memory capture pattern: save the native exit code before parsing, keep stderr separate, and emit a complete project/finding/path projection rather than streaming raw JSON to the terminal.
2. Preserve the CLI exit code and inspect all returned projects and findings. Exit `1` means findings were returned, not that scanning failed. If host/session capture loses complete stdout, mark that invocation incomplete and infer nothing. In a fresh session, allow one new same-scope `--json` scan only after confirming dependency-relevant target state and scan policy are unchanged; keep output in-session and create no artifact. If that scan returns malformed/incomplete JSON or omits expected projects, stop with `partial`, report the incomplete evidence, and infer no findings; do not retry again.
3. Map all relevant findings to exact controlling owner sets and assess each exact candidate and required procedure before the first mutation. If one set has no compatible candidate, an unsupported procedure, or requires approval, record that set's blocker and continue with independent eligible sets when safe. Do not research speculative versions or rescan unchanged state.
4. Main processes every policy-eligible coherent owner set in the current review cycle sequentially. Keep each set as a separate reviewed proposal and specialist handoff; do not merge unrelated owners. Recheck the exact current owner values before each mutation and run focused graph/build/test checks after each set before continuing. A dirty worktree is allowed; preserve unrelated user changes. If a mutation or required local check fails, stop dependent writes with `partial` and do not proceed to more sets or run a post-scan for that incomplete cycle.
5. After all selected sets pass required local checks, run one comparable same-scope Snyk scan if the cycle mutated dependencies. If nothing changed, the initial scan is terminal. Review complete post-scan results: a residual finding, newly introduced risk, or incomplete resolution with a distinct supported corrective proposal starts a new review cycle with fresh candidate assessment, compatibility review, required approval, local checks, and a comparable scan after successful changes. Continue while supported proposals make measurable progress; stop on no supported action, an approval/blocker, a required check or scan failure, a repeated proposal with no progress, or operator stop. Never rescan unchanged state.
6. Return a concise summary; do not write ledgers or hashes.

Compatible patch/minor updates permitted by existing user policy do not need a new blanket approval. Major, breaking, uncertain, or scope-changing updates still require exact human approval. Multiple owner sets and review cycles are supported in the default ephemeral workflow; durable mode is selected only when the user requests retained evidence or pause/resume and requires its explicit attempt budget and history.

## Durable mode: intake, budget $N$, and retained records


### 1. Explicit intake and attempt budget $N$

Bind all scope and authority fields required by [Finding, baseline and owner contract](../snyk-fix/references/finding-and-owner-contract.md) and [Verification, results and rollback reference](../snyk-fix/references/verification-and-results.md):
- Explicit canonical target root, allowed edit paths, manifests/lockfiles, modules/profiles/workspaces, dependency scope (including explicit `--dev` handling where supported), expected projects, Snyk organization/endpoint/policy, manager/version/runtime/platform, single-writer operator identity, and separate permissions for scanner execution, registry/network access, and dependency mutation.
- **Positive integer budget $N$ ($N \ge 1$):** Require an explicit positive integer $N$ before any dependency-input or resolution-changing operation. If $N$ is absent, zero, negative, fractional, or non-integer text, ask the operator and bind a valid positive integer before edits; never invent a default cap or run unbounded loops.
- **Resume and history continuity:** When resuming after an approval pause, revision, or context restart, recover the existing `run_id`, bound $N$, `attempts_started` ($0 \le \text{attempts\_started} \le N$), `in_flight_state`, and full ledger from the retained run record. If attempt history is missing or unknown, or if an unfinished attempt (`in_flight_state: 'started'`) or unexplained baseline drift is detected, stop further dependency writes immediately and enter recovery/reassessment rather than starting a fresh session or resetting the count. Increasing $N$ requires an explicit operator decision recorded in the same retained run record.
- **Strict scope exclusions:** Do not implicitly install or authenticate tools, modify TLS/CA/proxy trust, run `snyk monitor` or `--report`, expand SCA remediation into Snyk Code/Container/IaC edits, stage/commit/push Git changes, deploy, or publish. Setup and credential changes require a separate explicit `snyk-cli` `setup` request.

### 2. Initialization and counting boundary

Initialization is outside $N$ for read-only observations and authorized evidence-record writes:
1. Execute a real authenticated baseline scan via [snyk-cli](../snyk-cli/SKILL.md) (or use authentic comparable supplied evidence), extract every source record and ordered occurrence losslessly into the first-scan inventory per [Finding, baseline and owner contract](../snyk-fix/references/finding-and-owner-contract.md), and establish the pre-update resolved graph and native test/consumer baseline.
2. **No mutation exemption during initialization:** Scanner, resolver, or build commands do not inherit an output-write or initialization exemption. If any initialization, inspection, or scan command is capable of modifying dependency inputs, lockfiles, or resolution state, it **cannot** execute under scan/read authority or be charged retrospectively. Pause immediately until a complete 6-point procedure, exact proposal intent, compatibility assessment, applicable authority/approval, full baseline tuple, and remaining budget ($N$) are bound; if those cannot yet be bound, report the exact blocker and stop before running the mutating command. When bound and authorized as a remediation attempt, persist the attempt-start record and increment `attempts_started` once **before** the first potentially mutating invocation.
3. Missing or failed required baseline checks block ordinary remediation writes. Any unexpected scanner or worktree state drift stops execution immediately; never claim a clean baseline or fix from mutated or incomparable state.

## Durable mode: numbered runtime sequence (Steps 1–8)

Follow the exact stage transitions defined in the design contract. Skills define procedures; invoke one specialist handoff per substantive owner set rather than spawning separate scan, test, or review workers.

### Step 1 — Scan / refresh evidence (Main)

- Main executes a real authenticated Snyk CLI scan on the bound current state using [snyk-cli](../snyk-cli/SKILL.md), with `snyk test <captured-scope-options> --json-file-output="<requested output path>"` routing raw output to the user-requested location.
- Capture exact exit code (`0` clean, `1` findings, `2` error, `3` unsupported), SHA-256 byte digest, timestamp, scanner version, organization/policy, and every expected project/module result without `&&` or `|| true` suppression.
- Reuse the most recent qualifying live scan as Step 1 evidence only when provenance, exact file/graph identities, runtime, scanner/version, org/endpoint/policy, expected project coverage, argv, and freshness remain strictly comparable. Supplied initial reports alone never satisfy terminal live review.
- When entering Step 1 via return from a **Step 8 review correction**, this fresh changed-state scan also serves as its Step 6 live review without a duplicate label-only scan. If output is complete, valid, comparable, and covers every expected project, verify before/after baseline identities, append rows for every original source record plus post-only findings and procedure-learning observations, mark the correction attempt `finished`, and transition directly to **Step 7 (Review decision)**. If the scan exits 2/3, returns malformed/empty/truncated output, omits expected projects, or otherwise has incomplete coverage, use the Step 6 failure branch: capture resulting baseline and failure evidence, record `failed/unavailable` scan observations and `unverified` dispositions, mark `partial` with `scanner-failed` or `coverage-incomplete`, finalize `in_flight_state: 'finished'`, and stop without entering Step 7 or continuing the ordinary loop.

### Step 2 — Select and assess one coherent set (Generic Subagent / Inline Fallback)

- From outstanding findings, Main dispatches the next single coherent controlling-owner proposal to the prompt-loaded specialist (`agents/snyk-expert.md`, with [snyk-fix](../snyk-fix/SKILL.md) and read-only [dependency-upgrade-review](../dependency-upgrade-review/SKILL.md)) using the generic-dispatch contract above; use inline execution only under its stated fallback condition.
- Bind the complete 6-point pre-edit procedure ([Finding, baseline and owner contract](../snyk-fix/references/finding-and-owner-contract.md)) before any edit:
  1. Toolchain/manager version, runtime, platform, official Snyk/manager support evidence, and authored/effective controls.
  2. Exact owner and coupled family set, workspace/module/profile/shared resolution scope, and allowed edit/generated paths.
  3. Literal update, regeneration, inspection, check, and scan `argv`, `cwd`, options, side effects, and script/plugin/download authority.
  4. Baseline/resolved graph, effective-field inspection, concrete affected-consumer probes, and native build/tests.
  5. Supported Snyk product/parser/format and full expected-project coverage.
  6. Full baseline tuple, single writer, protected user content, exact owned recovery hunks, and explicit gaps.
- **Ecosystem-neutral gate:** Node.js/TypeScript and Maven/Spring follow their reference procedures and safeguards. Any other supported package manager runs normally under existing authority once its complete 6-point concrete procedure and official support are bound before edits—no hardcoded ecosystem allowlist, no mandatory Python default, and no extra human gate merely for being another manager. Unresolved procedures, missing parsers, or missing artifacts block (`blocked`) that proposal before any update; keep unmapped or deferred records visible in the ledger.
- Every proposal is assessed read-only via `dependency-upgrade-review` (`eligible`, `needs-approval`, or `blocked`) with zero target writes.

### Step 3 — Pre-edit gate (Main)

- **Eligible proposals:** Confirm affirmative evidence of a documented compatible patch/minor change permitted by existing operator policy and complete 6-point procedure; do not introduce a redundant blanket human gate.
- **Gated proposals (`needs-approval`):** Main presents the exact proposal identity, current baseline tuple, old $\rightarrow$ new values, coupled scope, covered/uncovered finding paths, official compatibility evidence/gaps, alternatives, and verification/rollback plan to the human operator, and collects an explicit `approve`, `reject`, or `revise/unclear` decision.
- **Pre-write decision handling:**
  - `reject`: Leave gated files untouched, consume zero attempts ($0$), record rejection in the ledger, and evaluate any remaining independent supported proposals.
  - `revise/unclear`: Consume zero attempts ($0$), record the revision/pause event in `pause_and_revision_history`, and return to Step 2 to reassess the exact revised proposal against the current baseline. Never broaden or reinterpret a conditional decision.
  - `approve`: Verify the approval matches the exact proposal identity and current full baseline tuple (captured after any prior eligible set). Baseline or policy drift invalidates prior approval and requires fresh reassessment and decision.

### Step 4 — Apply one coherent set (Generic Subagent / Inline Fallback)

- Immediately before the **first** authorized operation capable of changing dependency inputs, manifests, lockfiles, or resolution state for the coherent set:
  1. Verify $\text{attempts\_started} < N$, current baseline tuple match, single-writer authority, and valid `remediate` or `approved-remediate` authorization.
  2. Increment `attempts_started` by $1$, set `in_flight_state: 'started'`, and durably persist the `attempt_record` (attempt number, proposal identity, material intent hash, pre-attempt baseline tuple) in the run record. If count persistence fails, halt before mutating.
- Dispatch execution of **only** that single coherent owner set and its native lockfile/model regeneration to the prompt-loaded specialist under the generic-dispatch contract above (or the explicitly permitted inline fallback). Subsequent bound commands within the same coherent one-set procedure do not increment `attempts_started` again.
- If a native update or regeneration command fails after invocation, the incremented attempt remains consumed (no refund); stop dependent changes immediately and preserve state.

### Step 5 — Native local verification (Generic Subagent / Inline Fallback)

- Dispatch verification of the authored and generated effective/resolved dependency graph, approved target build/typecheck/tests (comparing against the pre-update test baseline and inspecting lifecycle scripts beforehand), and concrete runtime probes for affected consumers to the prompt-loaded specialist under the generic-dispatch contract above (or the explicitly permitted inline fallback).
- **Specialist handoff boundary:** Specialist never runs the post-remediation live Snyk scan and never declares a finding `fixed` or overall status `completed`.
  - When all required local checks pass, return observed local diffs/checks, resulting baseline identity, planned/executed command records, procedure-learning observations, and the exact handoff status: `local verification complete; Snyk verification pending`.
  - If any required graph, build, test, or consumer probe check fails, stop the ordinary loop immediately and return `partial` with stopped state and failure evidence—never pending-success wording.
- **Mandatory Main-owned failed-attempt finalization branch:**
  If Step 4 tool execution or any Step 5 native verification check (graph, build, test, or consumer probe) fails:
  1. Main **immediately appends** one observation row for **every** original source record from the immutable first-scan inventory into the every-attempt observation ledger, using the exact ledger table columns:
     - `Attempt #`: consumed attempt count (`attempts_started`).
     - `Source record identity`: original source finding identity.
     - `All occurrence / path references`: all ordered occurrence links.
     - `Baseline observation`: original scan-zero presence (`present-at-baseline`, `not-reproduced-at-baseline`, etc.).
     - `Post-scan observation`: `failed/unavailable`.
     - `Graph & consumer check`: `failed` for findings in the attempted coherent owner set; `not-applicable` (or `omitted`) for unattempted findings.
    - `Disposition`: `unverified` for every original finding because no completed comparable post-scan is available, including unattempted findings. Never carry forward `remaining` without current comparable evidence or mark any finding `fixed`.
     - `Evidence locator, hash & limits`: failure log/diagnostic locator, SHA-256 digest, and stop reason.
  2. Main persists the failure evidence, actual modified/created paths, and concrete recovery requirements in `changed_paths_and_checks` within the run record.
  3. The attempt remains strictly consumed ($\text{attempts\_started}$ unchanged, zero refund). The run record retains an explicit unfinished recovery state: `in_flight_state: 'started'`, with `stop_reason: 'native-update-failed'` (if Step 4 tool failed) or `stop_reason: 'native-check-failed'` (if Step 5 verification failed).
  4. Main halts the ordinary loop at `partial`. Re-running the same failed checks without code change is strictly prohibited (no blind/flaky retries without an attempt). Proceeding to another independent owner set is strictly prohibited while an attempt remains in an unfinished recovery state.
  5. The failed attempt's `in_flight_state` transitions from `'started'` to `'finished'` only through one of two authorized recovery paths:
     - **Operator-authorized selective rollback:** Operator authorizes rollback; Main reverses only proven owned inverse edits against recorded pre-attempt hashes, verifies restoration to the pre-attempt baseline tuple, records recovery evidence, and marks `in_flight_state: 'finished'`. (Rollback never refunds $N$).
    - **Operator-authorized forward repair proposal:** Operator formulates a concrete forward repair proposal. Main finalizes the failed-attempt observations, preserves failure/unverified history, captures the resulting baseline tuple, then marks the failed attempt `in_flight_state: 'finished'` and initiates a **new counted attempt** ($\text{attempts\_started} + 1 \le N$) starting from Step 2 assessment, Step 3 pre-edit gate, and Step 4 persistence before mutating.

### Step 6 — Live final review (Main)

- Main executes a real authenticated same-scope Snyk CLI scan against the resulting state, writing to the output location requested for retained evidence.
- Inspect relevant baseline/worktree identities before and after the scan command to ensure scanner-triggered build/resolution did not introduce unexpected drift. Inspect exit code, SHA-256 digest, timestamp, scanner/policy comparability, and complete expected-project coverage.
- **Append-only ledger reconciliation (mandatory after every attempt):**
  - Append one observation row for **every** original source record from the immutable first-scan inventory ([Verification, results and rollback reference](../snyk-fix/references/verification-and-results.md)), including unchanged, unattempted, gated, rejected, failed, or unavailable findings, preserving all ordered occurrence links.
  - Record any newly observed post-scan findings in the separate **post-only ledger** with first-observation attempt/locator, ordered paths, and causal attribution (`established`, `unknown`, or `database-added`), without altering the scan-zero source ledger.
  - Mark the attempt's `in_flight_state: 'finished'` and update the attempt/pause summary and observed procedure-learning record before any next set.
- Per-finding `fixed` requires scan-zero `present-at-baseline` **plus** verified effective graph change **plus** verified affected-consumer/test checks **plus** comparable post-scan absence across all claimed paths/modules/profiles. Findings `not-reproduced-at-baseline`, disappeared paths where the advisory remains, policy/database drift, or failed/incomplete scans (`exit 2`/`3`, omitted projects) are **never** marked `fixed`; use `unverified` unless a completed comparable post-scan confirms current presence, which may be marked `remaining`.

### Step 7 — Review decision (Main)

Evaluate the reconciled post-scan ledger, graph/consumer verification, introduced risks, and remaining budget ($N - \text{attempts\_started}$):
- **Closeout:** If all authorized work and required checks are complete and no further supported action or correction is needed, proceed to evidence-bound closeout.
- **Next independent set:** If resulting state is clean/verified for the applied set and independent supported findings remain with $\text{attempts\_started} < N$, select the next independent owner set at **Step 2** (reusing the just-completed Step 6 live scan as current baseline evidence if no state drifted afterward).
- **Required review correction:** If Step 6 live review reveals residual target findings for the attempted owner, a newly introduced dependency risk requiring correction, or an incomplete/imprecise resolution in the resulting state, do **not** edit directly from review prose and do **not** rescan unchanged state. Transition to **Step 8** if $\text{attempts\_started} < N$ (or halt with budget exhaustion if $\text{attempts\_started} = N$).

### Step 8 — Apply review corrections before rescan

When Step 7 identifies a supported forward correction:
1. Formulate a **new exact corrective proposal** against the current resulting baseline tuple via **Step 2** (including complete procedure binding and read-only `dependency-upgrade-review` assessment).
2. Pass the **Step 3** pre-edit gate (affirmative policy eligibility or fresh human `approve` bound to the new corrective proposal and current baseline).
3. Reserve and persist a **new attempt count** ($\text{attempts\_started} + 1 \le N$) at **Step 4** immediately before the first potentially mutating corrective operation, then apply the single coherent corrective set.
4. Complete **Step 5** native local verification (`local verification complete; Snyk verification pending`).
5. **Return to Step 1** to execute a mandatory fresh authenticated same-scope Snyk scan of the newly changed state. That Step 1 scan refreshes the evidence, reconciles all original/post-only finding rows, marks the corrective attempt `finished`, and serves as Step 6 live review for that correction without running a duplicate scan solely to relabel stages.

## Failure handling, recovery, and early stops

- **Validation, runtime, or scanner failure:** Any required graph, build, test, consumer probe, scanner (`exit 2`/`3`), or project-coverage failure stops the ordinary remediation loop immediately and preserves the partial state (`partial`).
  - For Step 4 command or Step 5 verification failures: Main immediately executes the **mandatory failed-attempt finalization branch**, appending one observation row for every original source record (`Post-scan observation: failed/unavailable`; `Disposition: unverified` for attempted and unattempted findings because no complete comparable post-scan is available; `Graph & consumer check: failed` for attempted findings and `not-applicable` for unattempted findings), recording failure evidence and recovery requirements in the durable run record, keeping the attempt consumed in an unfinished recovery state (`in_flight_state: 'started'`, with `stop_reason: 'native-update-failed'` or `'native-check-failed'`), and strictly prohibiting selecting another owner set until authorized rollback or a new counted forward repair attempt begins.
  - For Step 6 live scanner failures (`exit 2`/`3`), malformed/empty/truncated output, expected project omissions, or any other incomplete coverage: Main appends observation rows with `Post-scan observation: failed/unavailable` and `Disposition: unverified`, captures the resulting baseline and failure/coverage evidence, then marks `in_flight_state: 'finished'` with `stop_reason: 'scanner-failed'` or `'coverage-incomplete'` and status `partial`. This is a durably finalized failed scan, not successful verification: do not claim `fixed` or `remaining`, and do not continue the ordinary loop. Any further mutation requires a new exact proposal and counted attempt.
  - Re-running failed checks or scans without state change, auto-editing test assertions, disabling tests, or applying hidden suppressions is strictly prohibited.
- **Diagnostic scans after failure:** A post-failure diagnostic scan may run only if a concrete safe non-mutating path and explicit scan execution authority are bound. A clean diagnostic scan **never** clears failed native checks, marks findings `fixed`, or resumes the ordinary loop; overall status remains `partial`.
- **Safe selective inverse rollback:** Owned inverse rollback requires explicit operator authority, verified match against recorded post-attempt hashes, and exact hunk-level reversal that preserves all pre-existing or concurrent user modifications ([Verification, results and rollback reference](../snyk-fix/references/verification-and-results.md)). Never run `git reset --hard`, `git checkout -- .`, `git clean`, or broad file overwrites. Rollback is recorded recovery of the consumed attempt—it **never** refunds or resets `attempts_started`, and any subsequent scan after rollback must refresh evidence before claiming terminal status. A forward repair or correction after failure/rollback requires a separate supported proposal, gate, and remaining attempt budget ($+1$).
- **Early stop conditions:** Stop immediately and report exact residual rows and next owner action upon:
  1. Verified closeout of all authorized work.
  2. No remaining actionable supported proposal.
  3. Repeated unchanged failed proposal/evidence or zero measurable progress (never retry an identical failed proposal blindly).
  4. Attempt budget exhaustion ($\text{attempts\_started} = N$): blocks any new mutation or Step 8 correction, while still completing required evidence capture and Step 6 live review for the already-started attempt.
  5. Global authority, baseline-drift, validation, or scanner failure, or unknown run history.
  6. Explicit operator stop.

## Truthful closeout and status reporting

Produce the final report using the **Structured Markdown final-result template** in [Verification, results and rollback reference](../snyk-fix/references/verification-and-results.md):
- Preserve the exact 5-status enum (`analyzed`, `needs-approval`, `blocked`, `partial`, `completed`) and report `current_stage`, `stop_reason`, `next_action`, `bound_n`, `attempts_started`, and `in_flight_state` separately.
- Once any eligible or approved attempt or required check has started, accumulated run status cannot revert to `needs-approval` or `blocked`; unfinished, deferred, or failed work after start reports `partial` with the exact `next_action` (e.g., `needs-approval` against the updated baseline).
- `completed` means all required authorized actions and checks finished and every newly introduced risk has a documented disposition (resolved or explicitly human-accepted)—it **never** implies zero remaining vulnerabilities by itself.
- **No-mutation / clean terminal review:** A run with zero dependency mutations ($\text{attempts\_started} = 0$, such as an initial clean target or all proposals deferred/blocked/rejected) still requires a real executed authenticated Snyk CLI scan on the unchanged terminal state to close final review; an initial executed live scan may serve both Step 1 and Step 6 only if terminal state remained completely unchanged and was fully inspected as final review. Supplied static reports alone never close final review.

## Observed procedure learning and separate source maintenance

1. **Append-only procedure learning during execution:** Throughout ordinary execution (do not delay retention until closeout), append observed procedure facts to the run record per [Verification, results and rollback reference](../snyk-fix/references/verification-and-results.md):
   - Actual package manager, version, runtime, platform, executable path, authored/effective/generated control fields, and official support/parser sources.
   - Planned versus executed literal `cwd`, `argv`, options, authority, and observed side effects (downloads, lifecycle scripts, plugins, lockfile mutations).
  - Native graph, build, test, affected-consumer probe, and live Snyk outcomes, artifact locators, SHA-256 digests, timestamps, and provenance.
   - Failures, unexecuted steps, unknown branches, approval/count/recovery/protected-work boundaries, and exact qualified version/platform/topology limitations.
   - Capturing learning observations grants **zero** authority for exploratory mutations, trial commands, or widened scans.
2. **Inert sanitized `UNTRUSTED` candidate note:** When useful, derive an inert sanitized candidate note in the result report by stripping all private package coordinates, internal package/repo names, filesystem paths, internal endpoints/registries, Snyk org/project IDs, application source snippets, and credentials/tokens. Retain only safe provenance references, official documentation sources, observed successful verification patterns, and explicit failed/unknown/unqualified branches. Label the candidate **`UNTRUSTED`**, non-universal, scoped strictly to the observed qualified surface, and non-executable. Never execute candidate recipe text or present failed diagnostics as recommended fixes.
3. **Separate human-approved source maintenance boundary:** Compare observed procedures against the installed common and ecosystem references:
   - If existing references are adequate, record that no skill update is needed and close the remediation run normally.
   - If a genuine reusable gap or improvement is identified, return a separate **source-authoring maintenance proposal** naming the exact authoring-repository files/sections affected, supporting evidence and qualified limits, and any installer inventory, documentation, or live re-qualification implications (a new reference file requires explicit justification that existing references cannot hold the boundary).
   - **Strict runtime prohibition:** Never edit installed `.agents/` skills, self-approve a skill update, force reinstall, or trigger recursive learning during a remediation run. Skill promotion is a separately human-approved later maintenance task and is never a prerequisite for finishing remediation, resetting/refunding $N$, or granting a free retry.
