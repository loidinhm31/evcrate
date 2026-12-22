# Project and Execution Profile Discovery

This reference defines neutral discovery rules for project layout, toolchains, safe input identity, and execution profiles across any language or runtime.

## 1. Discovery Order and Target Resolution

Discover configuration, targets, and capabilities deterministically without pinning or upgrading tools:

1. **Target resolution priority:**
   - **Explicit target first:** User-specified module, target project path, or command target selector argument takes precedence.
   - **Tracked CI and config mapping next:** Inspect `.sonar-config.json`, `sonar-project.properties`, tracked CI workflows (`Jenkinsfile`, `.github/workflows`), or package/manifest scripts.
   - **Bounded candidate discovery only:** When no explicit target or tracked mapping exists, search for build manifests only within and up to the caller's approved directory. Never pick the first ancestor POM blindly, and never search outside that directory.
   - **Ambiguous targets block:** When multiple candidate reactor POMs, unmapped sibling service directories, or conflicting targets match without explicit configuration, halt discovery immediately with outcome `blocked/incomplete`. Prompt the user for explicit target selection; never guess or assume a default.
2. **Input manifests:** Inspect tracked repository manifests (`package.json`, `pom.xml`, `build.gradle`, `*.sln`/`*.csproj`, `go.mod`, `pyproject.toml`/`setup.cfg`, `Cargo.toml`, `CMakeLists.txt`). Verify applicable manifests exist as regular files; missing manifest blocks only applicable toolchains.
3. **Approved scripts, scanner configs, and tracked CI:** Treat discovered scripts as execution candidates until explicitly approved; discovery never grants execution permission.
4. **Installed tool help and versions:** Inspect local tool availability (`sonar --help`, `mvn -v`, `dotnet --version`, `node -v`, `pytest --version`, `go version`). Never install, upgrade, or alter global/local tool versions.
5. **Matching official vendor documentation:** Consult official scanner/analyzer docs for verified flag and parameter mappings.

Ask the user only for conflicting, ambiguous, or unresolved configuration, or materially different trade-offs.

<a id="2-safe-actual-input-identity"></a>
<a id="2-three-root-execution-context-and-identity-validation"></a>
## 2. Safe Actual-Input Identity and Execution Root Context

Execution context and input identity require deterministic discovery, canonicalization, and a plain-text report state.

### 2.1 Execution Root Identities

| Identity | Binding and use |
|---|---|
| `installed_skill_root` / explicit source skill root | Loaded skill location; resolve policies/helpers here, never from process cwd or a competing installation. |
| Per-target `execution_root` / `service_execution_root` | Explicit child-process cwd, possibly a monorepo service or nested repository. |
| `manifest_path` / `execution_manifest` | Approved regular manifest contained within the selected execution root; independently frozen with target context. |

1. **`installed_skill_root`:**
   - Path to the active extension installation containing skills and references (e.g., `<installed-root>/skills/sonarqube-test-quality`).
   - Resolves strictly from the loaded entrypoint file location (script path or command manifest).
   - **NEVER** resolve from process working directory (`process.cwd()`), a presumed parent repository, or an unselected competing installation root.
2. **`execution_root`:**
   - The per-target child process working directory (CWD) where native build, test, and scanner commands execute.
   - In monorepos or nested repositories, use the explicitly selected target directory directly.
   - `manifest_path`: Absolute path to the approved regular build manifest (for example, `<execution_root>/pom.xml`). Verify the manifest resolves to a regular file contained within the selected execution root and reject symlinks that escape it.
   - Do not execute Git or infer repository/branch identity.

`service_execution_root` and `execution_manifest` are names for the per-target `execution_root` and `manifest_path` in caller context. They must identify the same frozen paths, not competing roots or manifests. The caller's approved directory, installed/source skill root, and every target's execution root/manifest are independently resolved and forwarded; no one path is inferred from persistent terminal state.

### 2.2 Canonicalization and Path-Component-Aware Containment

1. **Canonicalize paths:** Resolve all paths to canonical, absolute normalized paths before comparison (`path.resolve`, `fs.realpathSync`) to handle symlinks, Windows backslashes, and case normalization, preventing path traversal (`../`) bypasses.
2. **Path-component containment:** Validate that the manifest is contained within `execution_root` using path-component boundaries. Verify the relative path from canonical `execution_root` to the canonical manifest does not start with `'..'` or become absolute. Naive string-prefix checks are prohibited (for example, `/repo-sibling` must not match `/repo`).

### 2.3 Plain-Text Execution State

Do not execute Git commands, inspect `.git`, or validate repository identity for remediation. The selected target directory and the maintained Markdown report are the only execution state:

1. **Target resolution:** Use the explicit target path as `execution_root`. For nested repositories, accept the nested target directly; no outer workspace or Git top-level match is required.
2. **Markdown state:** Record target path, round, stage, modified files, test/build results, review verdict, target/server/selector, pending task ID, findings, and next action in `sonar-report.md`.
3. **Resume:** Parse only the maintained Markdown report. Never infer repository state, commit state, dirty files, or branch identity from Git commands.

### 2.4 Context Freezing and Forwarding

1. **Freeze context:** Freeze absolute `installed_skill_root`, `execution_root`, `manifest_path`, approved launcher, literal argv, target set, branch/PR selector if supplied, and nonsecret invocation context.
2. **Forward to delegates:** Forward these frozen absolute paths to every child process, subagent, and evidence actor. Pass `cwd: execution_root` and explicit `-f <manifest_path>` where applicable.
3. **Re-check on launch:** Re-check the explicit execution-root and manifest paths on each child launch. Persistent terminal state does not substitute for an explicit child CWD.

### 2.5 Safe Actual-Input Identity and Storage

Capture target and input identity while strictly preventing credential leakage:

- **Target identity:** Record the target path and resolved selector. Resolve as explicit PR, explicit branch, existing report selector, then host/editor current checked-out branch. Do not execute Git identity checks or prompt for a branch during ordinary local remediation.
- **Manifests and effective configuration:** Record tracked and untracked manifest paths and nonsecret effective scanner configuration.
- **Secret safety:** Never hash, inspect, or log secret-bearing files (such as `.env`, credential stores, keystores, or token files). Redact secret-valued properties (such as `sonar.token`, `sonar.login`, `sonar.password`) when capturing effective scanner configurations; secret values must never be stored, logged, or hashed.
- **Source and report mappings:** Record source roots, test roots, exclusions, module boundaries, and report-to-source mappings in the Markdown report.
- **Working state:** Preserve unrelated files. Record modifications and test/build inputs directly in plain text; do not run Git status or compare repository state.
- **Storage location:** Parent alone maintains the private `sonar-report.md`. The default is `<execution_root>/.sonar-evidence/sonar-report.md`; an explicit private path outside the target may also be used. API JSON remains transient; native build/test/coverage/scanner outputs remain native tool artifacts.

### 2.6 Two-Factor Report Freshness Verification

Treat report timestamps as necessary but insufficient evidence. Valid freshness requires:
1. **Temporal verification:** The report must be newer than the newest modification time across all tested source files, test files, nonsecret configuration, and generated inputs. When timestamp resolution is ambiguous (<=2 seconds), require explicit plain-text input provenance in the report.
2. **Provenance binding:** Record the target path, producing command, execution run session, tested files, and generated-input source in `sonar-report.md`. Do not use Git data for this binding.

<a id="3-applicability-and-requirement-separation"></a>
## 3. Applicability and Requirement Separation

Separate explicit requirements from runtime observations:

| Category | Allowed States | Behavioral Impact |
|---|---|---|
| **Requirement Level** | `required`, `optional`, justified `not-applicable` | Preflight contract. Justified `not-applicable` requires explicit preflight approval. |
| **Observation State** | `available/passed`, `available/failed`, `unsupported`, `unavailable/misconfigured` | Execution reality. Required unsupported or unavailable capability blocks success. |

- **Test execution:** Applicable required tests must actually run and pass. Never force Maven, XML, or a nonzero test count for justified no-test profiles.
- **Coverage calculation:** Unsupported branch coverage cannot be treated as implicit N/A. Zero denominator is not 100%. Stale or malformed coverage reports are rejected.
- **Toolchain boundaries:** Never transplant historical corporate hostnames, keys, issue counts, or coverage thresholds into defaults.

## 4. Execution Profile Shape

A data-only execution profile maps:

```text
Target State (plain-text target path, branch/PR if supplied, manifests, nonsecret config)
  → Execution Context (installed_skill_root, execution_root, manifest_path)
  → Discovered Toolchain (OS, shell, native runner, tool versions, dependencies, profiles, approved launcher, literal argv)
  → Test Commands (focused selectors, full verification, smoke commands)
  → Coverage Specification (native format, report path, counters, denominators, thresholds, operators, import parameters)
  → Requirement Contract (tests: required/optional/N/A; coverage: required/optional/N/A)
  → Ordered Lifecycle Stages (preparation → instrumentation → build → test → coverage → import/upload → submission tracking → finalization)
  → Verification Strategy (mandatory uninstrumented native verification if scanner mutates build semantics)
```

## 5. Labeled Offline Scenario Traces

These scenario traces demonstrate policy compliance without requiring live network access or real credentials:

### Scenario D-TR-01: Non-Java local-only remediation
- **Context:** Python/TypeScript project with Sonar findings reported via offline file.
- **Discovery:** Manifests show `package.json` with Jest or `pyproject.toml` with pytest. No `sonar` CLI session active.
- **Behavior:** Local source remediation and native test execution proceed directly. No Sonar authentication or remediation round budget N (a global maximum on entered fix rounds) is required for ordinary local fixes.

### Scenario D-TR-02: Justified no-tests vs missing required tests
- **Case A (Justified N/A):** Static documentation or schema-only repository where preflight confirms `tests: justified not-applicable`. Zero test count is accepted without forcing test runners.
- **Case B (Missing required):** Application codebase where tests are configured in CI but the local test runner is missing or misconfigured (`tests: required`, observation: `unavailable`). Pipeline blocks immediately; failure is not masked.

### Scenario D-TR-03: Stale, malformed, or zero-denominator coverage
- **Case A (Stale):** Coverage artifact timestamp precedes the newest tested file mtime or fails plain-text provenance binding to the recorded target/source state. The report is rejected as stale; fresh clean-suite execution is required.
- **Case B (Zero denominator):** Module contains zero executable lines/branches. The calculation yields `0/0` (undefined/empty), which must never be reported as `100%`.
- **Case C (Unsupported branch):** Language toolchain provides statement-only coverage. Branch metric is recorded as `unsupported`, not implicitly satisfied.

### Scenario D-TR-04: Scanner altering native build semantics
- **Context:** C/C++ build-wrapper or .NET `begin` step modifies compiler invocation or Roslyn analyzers.
- **Behavior:** Instrumented build passes, but a separate uninstrumented native build and test run must execute to verify clean native semantics.

### Scenario D-TR-05: Conflicting project or branch identity
- **Context:** The host/editor current branch is `feat/login`, but `.sonar-config.json` specifies `branch: main`.
- **Behavior:** Discovery halts; the tool requests user confirmation when the target selector is ambiguous or conflicting, instead of assuming a default branch or overwriting remote branch history.

### Scenario D-TR-06: CI-only scanner capability
- **Context:** Project lacks local Sonar scanner binary; scanning only occurs in Jenkins CI.
- **Behavior:** Discovery marks local scanner as `unavailable`. Local remediation stops before submission and hands off to the separately authorized CI route. It does not auto-push to Git.

### Scenario D-TR-07: Monorepo service directory
- **Context:** Monorepo service at `/workspace/repo/services/api/` with `pom.xml`.
- **Discovery:** The explicit target resolves to `execution_root: /workspace/repo/services/api`.
- **Behavior:** The manifest is regular and execution proceeds in `services/api`. No repository top-level or nested-repository check is performed.

### Scenario D-TR-08: Delegated execution CWD mismatch and context freezing
- **Context:** Delegated subagent or terminal CWD is `/workspace/repo`, but target service is `services/order-service`.
- **Behavior:** Subagent does not rely on terminal directory state. It uses frozen absolute `execution_root: /workspace/repo/services/order-service` and passes explicit `cwd` and `-f /workspace/repo/services/order-service/pom.xml` to child launches.

### Scenario D-TR-09: Explicit nested target directory
- **Context:** A workspace contains an outer directory, and the explicitly selected target is `/workspace/outer/INDO/service` with `pom.xml`.
- **Discovery:** The target is selected directly as `execution_root`; no `.git` or repository ownership check is performed.
- **Behavior:** The target path and manifest are regular and contained as selected. Execution proceeds and all round state is written to the plain-text Markdown report.

### Scenario D-TR-10: Ambiguous Maven reactor POM candidate discovery
- **Context:** Repository contains two sibling modules `services/user/pom.xml` and `services/payment/pom.xml` with no root reactor POM and no target argument provided.
- **Behavior:** Bounded candidate discovery finds multiple POM candidates. Because no explicit target or CI mapping exists, discovery halts immediately with `canonical_outcome: "blocked/incomplete"`, requesting user clarification. It never blindly selects the first discovered POM.

