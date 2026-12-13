# Phase 01 baseline

- Date: 2026-12-12. Branch: `feat/native-workflows-coordinator-bot`.
- HEAD after phase-01 commits: `9a514484d36135891b0b2359f5df0aa47ae1c23d` (parents: `c5ca330e` URL-fetch fix on `abe101ed`).
- Web-fetch fallback commit (phase 03 `restore-docs-seeker` replays it): `c5ca330e`.
- Rollback baseline `B=3614318cf~1` = `544f061b`.
- Tools: node v26.13.1, npm 11.20.0.
- Coordinating Run for this plan: none bound to the coordinator terminal at capture time.
- Orca: 0 active Dispatches. `ctx_499ae3780bd1` / `task_a2b1e329cf17` (failed, exited; follow-up plan review) released with owner OK. Retained rows for this repo are all `succeeded`.

## Canonical orca files at B: 6
`git grep -il orca 3614318cf~1 -- .evcrate/source/.claude`
```
.evcrate/source/.claude/skills/better-auth/references/oauth-providers.md
.evcrate/source/.claude/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.claude/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.claude/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.claude/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.claude/skills/ui-ux-pro-max/scripts/tests/fixtures/catalogs/google-catalog.json
```

Current (HEAD): 32 files (`git grep -il orca HEAD -- .evcrate/source/.claude | wc -l`).

## Baseline projection orca list: 40
`git grep -il orca 3614318cf~1 -- .evcrate/source ':!.evcrate/source/.claude'`
```
.evcrate/source/.agents/skills/better-auth/references/oauth-providers.md
.evcrate/source/.agents/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.agents/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.agents/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.agents/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.agents/skills/ui-ux-pro-max/scripts/tests/fixtures/catalogs/google-catalog.json
.evcrate/source/.antigravity/skills/better-auth/references/oauth-providers.md
.evcrate/source/.antigravity/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.antigravity/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.antigravity/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.antigravity/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.claude-projection/skills/better-auth/references/oauth-providers.md
.evcrate/source/.claude-projection/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.claude-projection/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.claude-projection/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.claude-projection/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.claude-projection/skills/ui-ux-pro-max/scripts/tests/fixtures/catalogs/google-catalog.json
.evcrate/source/.copilot/skills/evc-better-auth/references/oauth-providers.md
.evcrate/source/.copilot/skills/evc-docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.copilot/skills/evc-docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.copilot/skills/evc-pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.copilot/skills/evc-pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.copilot/skills/evc-ui-ux-pro-max/scripts/tests/fixtures/catalogs/google-catalog.json
.evcrate/source/.evcrate-vscode/skills/better-auth/references/oauth-providers.md
.evcrate/source/.evcrate-vscode/skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.evcrate-vscode/skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.evcrate-vscode/skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.evcrate-vscode/skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.omp/skills/better-auth/references/oauth-providers.md
.evcrate/source/.omp/skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.omp/skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.omp/skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.omp/skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.omp/skills/ui-ux-pro-max/scripts/tests/fixtures/catalogs/google-catalog.json
.evcrate/source/.pi/agent/skills/better-auth/references/oauth-providers.md
.evcrate/source/.pi/agent/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.pi/agent/skills/document-skills/docx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.pi/agent/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/pml.xsd
.evcrate/source/.pi/agent/skills/document-skills/pptx/ooxml/schemas/ISO-IEC29500-4_2016/sml.xsd
.evcrate/source/.pi/agent/skills/ui-ux-pro-max/scripts/tests/fixtures/catalogs/google-catalog.json
```

## Current projected selector copies: 7
`git ls-files .evcrate/source ':!.evcrate/source/.claude' | grep orchestration-mode.cjs` (canonical excluded). Phase 05 allowed list = baseline list above + these.
```
.evcrate/source/.antigravity/scripts/orchestration-mode.cjs
.evcrate/source/.claude-projection/scripts/orchestration-mode.cjs
.evcrate/source/.codex/scripts/orchestration-mode.cjs
.evcrate/source/.copilot/evcrate/scripts/orchestration-mode.cjs
.evcrate/source/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs
.evcrate/source/.omp/evcrate/scripts/orchestration-mode.cjs
.evcrate/source/.pi/agent/evcrate/scripts/orchestration-mode.cjs
```

## Baseline 'preflight' locations: 17 lines
`git grep -n -i -E preflight 3614318cf~1 -- .evcrate/source/.claude`
```
.evcrate/source/.claude/commands/evc-cmd-cook-x-auto-x-fast.md:29:- **Fast Preflight**: State concise output, acceptance criteria, scope boundary, risk areas, and testing strategy. If any item is unclear or high risk, stop and route to base `/evc-cmd-cook`.
.evcrate/source/.claude/commands/evc-cmd-cook-x-auto-x-fast.md:30:- **Plan**: Trigger slash command `/evc-cmd-plan-x-fast <detailed-instruction-prompt>` to create an implementation plan based on scout findings and fast preflight.
.evcrate/source/.claude/commands/evc-cmd-cook-x-auto-x-parallel.md:16:### 1. Preflight & Research
.evcrate/source/.claude/commands/evc-cmd-cook-x-auto.md:16:1. Create a concise preflight contract:
.evcrate/source/.claude/commands/evc-cmd-cook-x-auto.md:25:3. Trigger slash command `/evc-cmd-plan <detailed-instruction-prompt>` to create an implementation plan based on the preflight contract and tasks.
.evcrate/source/.claude/commands/evc-cmd-cook.md:37:- `/evc-cmd-cook` owns discovery, preflight, research, planning, and handoff.
.evcrate/source/.claude/commands/evc-cmd-cook.md:63:### 3. Preflight Contract
.evcrate/source/.claude/commands/evc-cmd-cook.md:65:Before planning implementation, write a concise preflight contract:
.evcrate/source/.claude/commands/evc-cmd-cook.md:75:Do not hand off to `/evc-cmd-code` until the preflight contract and plan are clear.
.evcrate/source/.claude/commands/evc-cmd-cook.md:85:* Use `evc-planner` subagent to analyze the preflight contract, research reports, and scout reports to create an implementation plan using the progressive disclosure structure:
.evcrate/source/.claude/commands/evc-cmd-cook.md:89:  - Include the preflight contract and side-effect review checklist in the plan.
.evcrate/source/.claude/commands/evc-cmd-take.md:71:## Input Resolution and Preflight
.evcrate/source/.claude/commands/evc-cmd-take.md:82:### Preflight Contract
.evcrate/source/.claude/commands/evc-cmd-take.md:230:Build one concise prompt for the selected `/evc-cmd-plan:*` command containing the preflight contract, source/local report paths, transfer map, challenge matrix, chosen mode, rejected alternatives, and unresolved questions. The selected plan command delegates to `evc-planner`; do not invoke `evc-planner` a second time. Require the resulting plan to state:
.evcrate/source/.claude/skills/ai-multimodal/SKILL.md:69:- **`media_optimizer.py`**: ffmpeg/Pillow-based preflight tool that compresses/resizes/converts audio, image, and video inputs, enforces target sizes/bitrates, splits long clips into hour chunks, and batch-processes directories so media stays within Gemini limits.
.evcrate/source/.claude/skills/devops/references/cloudflare-workers-basics.md:276:    // Handle preflight
.evcrate/source/.claude/skills/mcp-management/assets/tools.json:2833:              "preflight",
```

## Published selector copies (HOME)
`find ~/.claude ~/.codex ~/.omp ~/.pi ~/.agents ~/.gemini ~/.copilot ~/.evcrate-vscode -name orchestration-mode.cjs`
```
~/.claude/scripts/orchestration-mode.cjs
~/.codex/scripts/orchestration-mode.cjs
~/.copilot/evcrate/scripts/orchestration-mode.cjs
~/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs
~/.gemini/config/scripts/orchestration-mode.cjs
~/.omp/agent/evcrate/scripts/orchestration-mode.cjs
~/.pi/agent/evcrate/scripts/orchestration-mode.cjs
```
