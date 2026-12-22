---
name: snyk-cli
description: Verify Snyk CLI installation, manage operator-authorized setup and authentication, configure safe troubleshooting, and execute scoped Snyk Open Source (SCA) and Snyk Code (SAST) scans with stdout JSON by default and saved artifacts on request.
---

# Snyk CLI setup and scanning

Manage Snyk CLI verification, operator-authorized acquisition, secure authentication, and scoped vulnerability scanning. This skill executes `setup` and `scan` operations; dependency analysis, proposal review, and remediation belong to sibling skills.

## Load locally

Read the bundled reference in this execution context before executing:

- [CLI workflow reference](references/cli-workflow.md)

Read installed sibling [snyk-fix](../snyk-fix/SKILL.md) and [dependency-upgrade-review](../dependency-upgrade-review/SKILL.md) for dependency handoffs. Resolve links from this installed skill directory, not target cwd or authoring checkout. Explicitly read required references even if the host loads bodies; record actual loading/fallback, not common-folder native-discovery claims.

## Operations and execution boundary

- `setup`: Verify CLI presence, inspect version and help, perform operator-authorized installation or updates, coordinate interactive browser OAuth or non-interactive token injection, manage safe troubleshooting (distinguishing proxy from CA trust without TLS bypass), and bind organization/endpoint configuration. Setup can alter machine configuration (global tools, system PATH, configuration files) only when separately and explicitly authorized by the operator.
- `scan`: Execute bound Snyk Open Source (`snyk test`) or Snyk Code (`snyk code test`) scans against the designated target root. By default, return JSON on stdout; write JSON/SARIF/HTML artifacts only when the user requests retained output. Scans must never mutate target dependencies, manifests, lockfiles, or source code.

Execution boundaries and authority:
- **PowerShell capture:** Use the CLI workflow's in-memory stdout capture pattern to preserve the Snyk `$LASTEXITCODE` before parsing. Use the bundled `scripts/parse-snyk-json.mjs` helper for root-level single-project and multi-project JSON; do not assume every result has `projects[].issues[]`.
- **Default ephemeral output:** For a scan without a saved-artifact request, use `--json` and keep stdout in the active session. Do not create an evidence directory or require report-write authority. Preserve the exact exit code and inspect complete JSON/project results. If host/session capture loses complete stdout, mark that invocation incomplete and infer nothing. In a fresh session, one new same-scope stdout scan is permitted only after confirming dependency-relevant target state and scan policy are unchanged; do not save an artifact for this retry. If the fresh CLI output is malformed, incomplete, or missing expected projects, stop with `partial`, report the incomplete evidence, and infer no findings; do not retry again.
- The Scan table's output path is required only when saved artifacts are requested; default stdout JSON needs no report destination.
- Host permissions, process isolation, network access, and single-writer ownership are supplied by the parent. Prompt text is not an operating system sandbox.
- **Requested saved output:** When retained files are requested, use the requested output location and report the actual path and any write failure. Saved output does not authorize publication, dependency mutation, or scanner-policy changes.
- State and count gates: Scanner/native resolver effects must be separately bound and inspected around execution. Output placement does not exempt a command capable of changing dependency inputs/resolution from N/authority/baseline gates: count once per coherent attempt before its first potentially mutating operation, not once per command. Main-owned evidence-only appends alone do not stale relevant approval/scan scope; unexpected effects stop for reassessment.
- Scanning commands may trigger code execution through package manager or build tool dependency resolution (e.g., npm/yarn/pnpm lifecycle hooks or build plugins). Execute only within authorized environments.
- Source transmission: Snyk Code may upload application source for analysis. Require explicit parent source-transmission authority distinct from SCA dependency-data transmission.
- Reporting boundary: `snyk monitor` or `--report` publish snapshots and create ongoing project monitors in the Snyk web UI. These actions are never implied by a scan request and require separate operator authorization.
- Secret safety: Never inspect/dump credentials or expose token values in argv, stdout/stderr, reports or tracing. No debug logs by default; diagnostics need separately authorized secure retention.

## Relationship to snyk-fix and Snyk Code analysis lane

- `setup` and `scan` belong to `snyk-cli`.
- Dependency `analyze`, `remediate`, and `approved-remediate` belong to `snyk-fix`.
- `snyk-cli` provides original scan evidence, scanner identity, and discovery limits to `snyk-fix`.
- Snyk Code (SAST) is a distinct static analysis lane: captures source locations (file, line, column), rule identifiers, and taint dataflows (source -> propagation -> sink). Snyk Code findings are strictly separated from dependency SCA findings and are NEVER routed to automated dependency remediation or automatic source code edits.

## Procedure

1. **Bind authority:** Setup binds exact permitted machine/credential-state actions; no target/report is required just to inspect/login. Scan binds canonical target, product, manager/workspaces, org/endpoint/policy, executable/cwd/argv, transmission and any requested output location.
2. **Execute setup (if requested):**
   - Check local CLI presence with `snyk --version` and `snyk --help`.
   - If missing or outdated, request operator authorization for a pinned installation method (npm global, standalone binary, or system package manager). Never execute silent `npx snyk@latest` downloads. Package commands remain installer-only.
   - For interactive authentication, coordinate browser OAuth handoff (`snyk auth` default >= 1.1293). Setup may run version/help checks and initiate the command to print the auth URL, but must NEVER automate browser credential entry or drive headless browsers; the human operator performs browser login directly.
   - For CI, operator-controlled secret injection supplies `SNYK_TOKEN`; an authorized boolean presence check reveals no value and does not prove successful authentication.
   - Bind explicit `--org=<ORG_ID>` and operator-approved regional/runtime configuration before authenticating; no guessed endpoint flags or persistent-default changes.
3. **Configure and execute scan:**
   - Bind scan type: SCA (`snyk test`) for open source dependencies, SAST (`snyk code test`) for application source code.
   - Select ecosystem procedure: select supported ecosystem path (Node.js/TypeScript, Maven, or other supported manager) requiring deployed parser/product/manager support and actual expected-project results. No universal `--dev` assumption or missing-output waiver.
   - Select development dependency inclusion explicitly: JavaScript dev dependencies are excluded by default; confirm deployed `--dev` support/results per manager. Do not invent production-only flags.
   - Choose supported exact manifests or authorized workspace discovery. Bind any detection depth/exclusions explicitly; returned expected-project accounting, not flag presence, establishes coverage.
   - Default to JSON on stdout. Only when saved evidence is requested, route output to the requested location using (`--json-file-output`, `--sarif-file-output`, or native `--html-file-output`). Keep distinct baseline and post-remediation artifact paths and report actual output locations.
4. **Capture exit codes and project results:**
   - Capture exact exit code without suppression: distinguish `0` (clean / no findings) and `1` (vulnerabilities found, evidence captured) from `2` (execution error) and `3` (unsupported project).
   - Never chain commands with `&&` in ways that suppress results on exit 1, and never swallow failures with `|| true`.
   - Inspect `--all-projects` monorepo scans for per-project errors and omissions; record omitted projects as incomplete evidence.
5. **Reconcile artifacts and handle exceptions:**
   - Inspect every expected project in complete stdout JSON for one-shot scans. Preserve original bytes and secure SHA-256 identities only when saved artifacts were requested. `ok: false` may indicate findings rather than scan failure.
   - Version gate HTML generation: use native HTML output if CLI >= 1.1308 (verify via `snyk test --help`); for older CLIs, use operator-authorized `snyk-to-html` against JSON output.
   - Handle Snyk Code clean scan exception: `snyk code test` with zero findings may omit the JSON artifact; record the clean exit code 0 and stdout without fabricating an artifact, and retain files only when requested.
   - Maintain immutability: never modify severity thresholds (`--severity-threshold`), ignore rules (`.snyk`), or exclusion patterns to conceal findings.
6. **Return:** Report setup/scan authority, actual commands and secret-safe outcomes, products/scope, exits/coverage and precise next action. Include artifact locators only when saved output was requested. Pass dependency findings to snyk-fix; retain Code source findings in their separate read-only analysis lane.

## Hard stops and claims

- Stop immediately if credentials, tokens, or debug logs would be exposed.
- Stop if unpinned/silent CLI downloads are requested without operator authorization.
- Stop if Snyk Code scan is requested without explicit source code transmission authority.
- Stop if exit 2 or exit 3 occurs; do not treat execution failures as clean scans.
- Stop if findings disappear due to policy/threshold drift rather than actual dependency remediation.
- Stop if TLS bypass (e.g. `NODE_TLS_REJECT_UNAUTHORIZED=0`, `--insecure`) or unapproved proxy tampering is attempted.
- These documents define a procedure, not deployed tool registration or live scan proof. Record actual qualification limits; do not claim operational support from authoring checks alone.
