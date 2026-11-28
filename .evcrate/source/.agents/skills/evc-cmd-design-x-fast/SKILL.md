---
name: "evc-cmd-design-x-fast"
description: "Create a quick design"
---

# evc-cmd-design-x-fast

Command Path: $evc-cmd-design-x-fast

Description: Create a quick design

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Think hard to plan & start working on these tasks follow the Orchestration Protocol, Core Responsibilities, Subagents Team and Development Rules: 
<tasks>{{args}}</tasks>

## Required Skills (Priority Order)
1. **`ui-ux-pro-max` skill** - Design intelligence database (ALWAYS ACTIVATE FIRST)
2. **`frontend-design` skill** - Quick implementation

**Ensure token efficiency while maintaining high quality.**

## Workflow:
1. **FIRST**: Run `ui-ux-pro-max` skill searches to gather design intelligence:
   ```bash
   python3 $HOME/.agents/skills/ui-ux-pro-max/scripts/search.py "<product-type>" --domain product
   python3 $HOME/.agents/skills/ui-ux-pro-max/scripts/search.py "<style-keywords>" --domain style
   python3 $HOME/.agents/skills/ui-ux-pro-max/scripts/search.py "<mood>" --domain typography
   python3 $HOME/.agents/skills/ui-ux-pro-max/scripts/search.py "<industry>" --domain color
   ```
2. Use `evc-ui-ux-designer` subagent to start the design process.
3. If user doesn't specify, create the design in pure HTML/CSS/JS.
4. Report back to user with a summary of the changes and explain everything briefly, ask user to review the changes and approve them.
5. If user approves the changes, update the `./docs/design-guidelines.md` docs if needed.

## Notes:
- Remember that you have the capability to generate images, videos, edit images, etc. with `ai-multimodal` skills. Use them to create the design and real assets.
- Always review, analyze and double check generated assets with `ai-multimodal` skills to verify quality.
- Maintain and update `./docs/design-guidelines.md` docs if needed.
