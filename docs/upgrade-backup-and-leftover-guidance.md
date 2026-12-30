# Pre-Upgrade Customization Backup Warning & Legacy Leftover Guidance

This document specifies the operational guidance and architectural invariants for upgrading `evcrate` across all supported targets, accounting for the hard cutover to unified `evc-*` resource naming and `AGENTS.md` canonical instructions (Phase 08).

---

## 1. Pre-Upgrade Managed-Customization Backup Warning

### Critical Ownership Policy
- **Recorded Ownership Controls Deletion**: Deletion of obsolete artifacts during publication is governed strictly by recorded ownership markers (`managed_paths` in publication markers), **not** by file modification timestamps, checksum divergence, or content freshness.
- **Edited Managed Files Will Be Deleted**: If a user locally edited an owned legacy file (for example, a command under `.claude/commands/`, `.omp/commands/`, `.agents/skills/`, or a document like `CLAUDE.md`), that file **will still be deleted** during upgrade because its legacy identifier is obsolete and absent from the new release plan.
- **Mandatory User Backup**: Users and automation systems must back up any local customizations made to managed files **before** running `publish --apply`, `distribute publish`, `distribute all`, or the automated platform installer scripts (`install.sh`, `install.ps1`).
- **No Automatic Rollback**: Publication uses **publish, or clean and republish** (`ownership.json` v4 + transient `intent.json` v1). Interrupted publishes do not roll back or create `recovered-<id>/` backups; run `evcrate publish --clean` (or `evcrate recover`) to adopt hash-matched writes and remove transient state, then re-run `evcrate publish --apply`. Obsolete owned files are deleted on commit.

### Whole-File Config Replacement (No Merge)
`publish --apply` replaces these projected user-config files instead of merging them. User keys and third-party hooks in them are lost on apply:

| Target | Replaced in HOME | Replaced in a project |
|---|---|---|
| `claude` | `.claude/settings.json`, `.claude/.evcrate.json`, `.claude/.evcrateignore` | Same paths |
| `codex` | `.codex/config.toml`, `.codex/hooks.json`, `.codex/.evcrateignore` | `.codex/config.toml`, `.codex/hooks.json`, `.codex/.evcrate.json`, `.codex/.evcrateignore` |
| `antigravity` | `.gemini/config/hooks.json`, `.gemini/config/.evcrate.json`, `.gemini/config/.evcrateignore` | `.antigravity/hooks.json`, `.agents/hooks.json`, `.antigravity/.evcrate.json`, `.antigravity/.evcrateignore` |
| `pi` | `.pi/.evcrate.json`, `.pi/.evcrateignore`, `.pi/agent/evcrate/.evcrateignore` | Same paths |
| `omp` | `.omp/agent/.evcrate.json`, `.omp/agent/.evcrateignore`, `.omp/agent/evcrate/.evcrateignore` | `.omp/.evcrate.json`, `.omp/.evcrateignore`, `.omp/evcrate/.evcrateignore` |
| `copilot` | `.copilot/.evcrate.json`, `.copilot/.evcrateignore`, `.copilot/evcrate/.evcrateignore` | Same paths |
| `vscode` | `.evcrate-vscode/.evcrateignore`, `.evcrate-vscode/evcrate/.evcrateignore` | Same paths |

Exceptions:
- Copilot `settings.json` and Pi `agent/settings.json` merge only declared `managed_keys`.
- `.codex/.evcrate.json` is preserved in HOME (`preserve_paths`), but replaced in a project.
- VS Code gets no `.evcrate.json` from a publish, so one you made in `.evcrate-vscode/` stays as it is.

Back up these files before apply. After apply, restore user keys and hooks into the new files and re-apply local `.evcrate.json` and `.evcrateignore` edits. The next publish overwrites restored content again.

---

## 2. Universal Unmanaged Collision Protection

### Collision Refusal Across All Targets
During publication planning across all active targets (`claude`, `codex`, `antigravity`, `pi`, `omp`, `copilot`, and `vscode`), any unmanaged file located at a new unified resource destination is detected as a collision via `isMigratedDestination`:
- **Unified commands**: Any flat file or skill directory prefixed with `evc-cmd-` (e.g. `.claude/commands/evc-cmd-code.md`, `.agents/skills/evc-cmd-code/SKILL.md`, `.omp/agent/evcrate/commands/evc-cmd-code.md`).
- **Unified agents**: Any agent file or directory prefixed with `evc-` under target agent locations (e.g. `.claude/agents/evc-planner.md`).
- **Target-specific unified extensions**:
  - Copilot: `skills/evc-*`, `styles/evc-style-*`
  - VS Code Local: `skills/cmd-*`, `agents/evc-*`
- **Canonical instructions**: Root and target `AGENTS.md`, `.github/copilot-instructions.md`, `.agents/rules/evcrate-antigravity.md`, and `.agents/hooks.json`.

### Fail-Closed Behavior
- **Zero Data Loss**: Unmanaged files are never overwritten or clobbered.
- **Conflict Action**: Publication planning flags the colliding destination with `action: 'conflict'`.
- **Atomic Abort**: Invoking `publishApply` throws `ControlPlaneError` with code `PUBLICATION_FAILED` (exit code 5) before executing any filesystem mutations. Users must relocate or remove colliding files before re-running publication.

---

## 3. HOME and Project Retired Binding Reconciliation

When upgrading an older publication and selecting Antigravity:
- **Owned Predecessor Sweep**: `reconcileRetiredBindings` plans deletion only for exact recorded Gemini predecessor files: `.gemini` leaves in HOME/project scopes and owned `GEMINI.md` in project scope. Existing active-binding pruning handles obsolete owned leaves such as `.claude/CLAUDE.md`.
- **Safe Predecessor Retention**: Untracked files and inherited Codex `.agents` residuals are preserved; there is no generic sweep of arbitrary old bindings.
- **Convergent Application**: Retired deletions run directly via `unlinkSync` after `assertBefore` snapshot checks (never recursive delete). Once `ownership.json` v4 commits, settled legacy `release-marker.json` and retired `legacy_ownership` entries are removed.
- **Scope Boundary**: HOME and project each maintain isolated `ownership.json` v4 / `intent.json` v1 state. Project cleanup cannot mutate HOME publication state.

---

## 4. Untracked Legacy Leftover Reporting & Manual Review

### Preservation of Untracked Artifacts
- **Byte-Identical Preservation**: Untracked legacy artifacts (such as legacy commands or agents created manually by users, or present prior to marker tracking) are never deleted automatically.
- **Additive Reporting**: Following every successful publication apply (`publish --apply`) or dry-run, evcrate executes `detectLegacyLeftovers` to perform a bounded, read-only inspection of known resource locations for unmanaged legacy artifacts.

### Leftover Record Structure
The reported records classify leftovers into five canonical kinds:
- `'command'`: Legacy unmanaged commands (e.g. `commands/code.md`, `cmd_code/SKILL.md`).
- `'agent'`: Legacy unmanaged agents (e.g. `agents/planner.md`).
- `'skill'`: Legacy unmanaged skills.
- `'style'`: Legacy unmanaged style rules.
- `'instruction'`: Legacy instruction documents (e.g. project-level `CLAUDE.md`, `GEMINI.md`).

### Machine and Human Interfaces

#### Machine JSON Interface (`--json`)
Both `PublishApplyResultPayload` and `PublishDryRunResultPayload` include an optional `legacyLeftovers` array sorted deterministically by `target`, `path`, and `kind`:
The following is the optional payload field excerpt, not a complete result envelope:
```json
{
  "legacyLeftovers": [
    {"target": "claude", "path": "agents/planner.md", "kind": "agent"},
    {"target": "claude", "path": "commands/code.md", "kind": "command"}
  ]
}
```
Ordinary dry-run/success uses the validated resource-control v1 result envelope;
the publication payload has exactly one harness phase. Failure is the ordinary
error-only envelope, without a publication payload or fabricated phase record.

#### Human TTY Output
Standard TTY output prints the `published` (or `preview` on dry-run) status followed by human-readable warnings:
```text
published
Warning: Preserved untracked legacy artifacts detected:
  - [claude] agents/planner.md (agent)
  - [claude] commands/code.md (command)
Manual review recommended: these unmanaged files were preserved and not deleted. Review and back up any customizations before manual removal.
```

---

## 5. Recommended Operator Upgrade Workflow

1. **Back up customizations**: Copy any locally modified files in `.claude/`, `.omp/`, `.agents/`, `.codex/`, `.antigravity/`, `.pi/`, `.copilot/`, or project root instructions to an external backup location, including the whole-file config files in [section 1](#whole-file-config-replacement-no-merge).
2. **Execute dry-run**:
   ```bash
   evcrate publish --dry-run
   ```
   Verify that all planned changes show expected `create`, `update`, `delete`, or `skip` actions, and confirm there are no `conflict` actions.
3. **Resolve collisions**: If any unmanaged collision is detected (`conflict`), move or rename the offending file.
4. **Apply publication**:
   ```bash
   evcrate publish --apply
   ```
5. **Restore config**: Re-add user keys and hooks from the backup into the replaced config files (see [section 1](#whole-file-config-replacement-no-merge)).
6. **Review leftovers**: Check human warning output or `legacyLeftovers` in JSON. Manually migrate any needed customizations from preserved untracked files into the new `evc-*` resources, then delete the obsolete files.
