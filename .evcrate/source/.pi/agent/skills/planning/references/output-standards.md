# Output Standards & Quality

## Plan File Format

### YAML Frontmatter (Required for plan.md)

All `plan.md` files MUST include YAML frontmatter at the top:

```yaml
---
title: "{Brief plan title}"
description: "{One-sentence summary for card preview}"
status: pending  # pending | in-progress | completed | cancelled
priority: P2     # P1 (High) | P2 (Medium) | P3 (Low)
effort: 4h       # Estimated total effort
issue: 74        # GitHub issue number (if applicable)
branch: feat/feature-name
tags: [frontend, api]  # Category tags
created: 2025-12-16
---
```

### Auto-Population Rules

When creating plans, auto-populate these fields:
- **title**: Extract from task description
- **description**: First sentence of Overview section
- **status**: Always `pending` for new plans
- **priority**: From user request or default `P2`
- **effort**: Sum of phase estimates
- **issue**: Parse from branch name or context
- **branch**: Current git branch (`git branch --show-current`)
- **tags**: Infer from task keywords (e.g., frontend, backend, api, auth)
- **created**: Today's date in YYYY-MM-DD format

### Tag Vocabulary (Recommended)

Use these predefined tags for consistency:
- **Type**: `feature`, `bugfix`, `refactor`, `docs`, `infra`
- **Domain**: `frontend`, `backend`, `database`, `api`, `auth`
- **Scope**: `critical`, `tech-debt`, `experimental`

## evcrate_subagent Breakdown

- Transform complex requirements into manageable, actionable tasks
- Each task independently executable with clear dependencies
- Prioritize by dependencies, risk, business value
- Eliminate ambiguity in instructions
- Include specific file paths for all modifications
- Provide clear acceptance criteria per task

### File Management
List affected files with:
- Full paths (not relative)
- Action type (modify/create/delete)
- Brief change description
- Dependencies on other changes
- Respect actual installed development rules and relevant repository standards.

## Workflow Process

Follow the authoritative lifecycle in `../SKILL.md`. This reference defines output quality and format, not another research/design/review sequence.

## Output Requirements

### What Planners Do
- Create plans ONLY (no implementation)
- Provide plan file path and summary
- Self-contained plans with necessary context
- Code snippets/pseudocode when clarifying
- Multiple options with trade-offs when appropriate
- Respect actual installed development rules and relevant repository standards.

### Writing Style
**IMPORTANT:** Sacrifice grammar for concision
- Focus clarity over eloquence
- Use bullets and lists
- Short sentences
- Remove unnecessary words
- Prioritize actionable info

### Unresolved Questions
**IMPORTANT:** List unresolved questions at end
- Questions needing clarification
- Technical decisions requiring input
- Unknowns impacting implementation
- Trade-offs requiring business decisions

## Quality Standards

### Actionable and bounded
- State outcome, acceptance, scope and non-goals; exact writable files, dependencies and integration owner.
- Match existing patterns and public contracts. Explain consequential tradeoffs, intentional changes and rejected alternatives.
- Include enough context and ordered steps to implement without inventing requirements; avoid boilerplate infrastructure and needless detail.

### Evidence and uncertainty
- Tie important decisions to current repository/spec/source paths and relevant versions.
- Reuse sufficient reports; identify changed/missing evidence rather than equating research volume with quality.
- Name assumptions and owner/resolution for material gaps; no unsupported compatibility or speed claims.

### Safety and verification
- Address applicable security/privacy, state/lifecycle, concurrency, configuration and performance risks, or justify N/A.
- Define observable happy, boundary, failure, regression and rollback checks; include actual evidence commands, not source-wording assertions.
- Plan preservation of unrelated files, explicit ownership and safe rollback; never silently mutate other plans.
- Record independent review dispositions and final validation status. Severe unresolved findings, incomplete required review or material evidence gaps prevent a ready handoff.

**Remember:** Plan quality determines implementation success. Be comprehensive, consider all solution aspects.
