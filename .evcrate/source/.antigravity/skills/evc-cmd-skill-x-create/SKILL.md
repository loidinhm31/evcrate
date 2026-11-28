---
name: evc-cmd-skill-x-create
description: Create a new agent skill
---
# evc-cmd-skill-x-create

Command Path: /evc-cmd-skill-x-create

Description: Create a new agent skill

---
description: "Create a new agent skill"
argument-hint: "[prompt-or-llms-or-github-url]"
---

Ultrathink.
Use `skill-creator` and `claude-code` skills.
Use `docs-seeker` skills to search for documentation if needed.

## Your mission
Create a new skill in `.antigravity/skills/` directory.

## Requirements
<user-prompt>$ARGUMENTS</user-prompt>

## Rules of Skill Creation:
Base on the requirements:
- Always keep in mind that `SKILL.md` and reference files should be token consumption efficient, so that **progressive disclosure** can be leveraged at best.
- `SKILL.md` is always short and concise, straight to the point, treat it as a quick reference guide.
- If you're given nothing, use `AskUserQuestion` tool for clarifications and `evc-researcher` subagent to research about the topic.
- Run the active installed orchestration protocol's preflight before delegated exploration. Assign scoped links or files to `evc-scout` through Orca mode, or Explore through native mode. Verify every result before using it.
- For GitHub, use available `repomix` to summarize; split independent exploration across roles only when warranted.

**IMPORTANT:**
- Skills are not documentation, they are practical instructions for Claude Code to use the tools, packages, plugins or APIs to achieve the tasks.
- Each skill teaches Claude how to perform a specific development task, not what a tool does.
- Claude Code can activate multiple skills automatically to achieve the user's request.