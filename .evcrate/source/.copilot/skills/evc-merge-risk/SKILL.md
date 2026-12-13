---
name: "evc-merge-risk"
description: "Assess merge risk across Alignment, Impact, Verification, Rollback cost, and Error detection with weighted, evidence-backed verdicts and a succinct five-category card. Use before approving code phases, creating pull requests, or merging changes."
license: "MIT"
metadata: "source: \"https://github.com/warpdotdev/common-skills/blob/8792394ff1b655e0af451b8fabb68ef0cfcbd208/.agents/skills/merge-risk/SKILL.md\"\nlicense-holder: \"Denver Technologies, Inc.\""
---


# Merge Risk Assessment

Assess the risk of merging or integrating scoped changes across the five categories below and emit a succinct, evidence-backed risk card.

Adapted from Warp's merge-risk skill, which credits Matt Pocock's [PR skill](https://github.com/mattpocock/skills/blob/main/skills/engineering/pr/SKILL.md).

## Output Format

```
**Merge risk: <low-medium-high>**

**<category>:** <verdict>
- <succinct gap or evidence bullet with concrete citation (`file:line`, command/exit code, test output, or screenshot path)>

<...list all five categories: Alignment, Impact, Verification, Rollback cost, Error detection>
```

Keep the card concise: use `low`, `medium`, or `high` in the heading, then emit all five categories in order with concrete citations and succinct bullets covering risk-increasing gaps (or verifying evidence when low risk).

## Categories and Verdicts

Descriptions define what "low risk" means for each category:

- **Alignment (poor ⚠️ / decent 👀 / good ✅):** Changes align with the active plan phase and its preflight contract, if present. With no active plan, use the PR description, source issue, or user prompt. Document behavior assumptions and drive-bys.
- **Impact (large ⚠️ / medium 👀 / small ✅):** Scope is contained and away from sensitive code paths.
  - Consider blast radius: potential impact or scope of the changes (layout shift, breakages for consumers, mobile responsiveness, canonical/generated surface area, etc.).
  - Sensitive areas carry outsized risk regardless of diff size: auth, permissions, payments, PII, secrets, data migrations, dependency bumps, and infra or config changes. Flag any that are touched, and call out anything that widens access, weakens validation, or logs sensitive data.
- **Verification (poor ⚠️ / decent 👀 / good ✅):** Behavior is verified, where applicable.
  - Cite concrete `evc-tester` evidence or directly observed test commands, results, and exit codes.
  - Changes to the user experience **need** end-to-end proof as before-and-after screenshots or recordings collected via `/evc-cmd-test-x-ui`. Changes that could meaningfully affect performance **need** profiling. Missing required UI evidence or profiling means poor verification ⚠️.
  - Edge cases must be tested, or documented when they aren't; review the code closely and link the user to relevant code when only documentation is present.
- **Rollback cost (high ⚠️ / medium 👀 / low ✅):** The code is reversible once merged. Consider one-way vs. two-way doors. You can walk back through two-way doors, but not one-way doors. Changes that are cheap to roll back are lower risk. Changes that involve destructive actions or hard-to-reverse decisions are one-way doors.
- **Error detection (poor ⚠️ / decent 👀 / good ✅ / N/A ✅):** If applicable, critical flows should be monitored; if this breaks in production, someone should find out before users report it. Look for swallowed errors or fallbacks that hide breakage. Use `N/A ✅` only when evidence shows no production runtime path is affected. Do not assume configs, manifests, or hooks are non-runtime just because they are static files.

## Evidence Requirement

- Every verdict (including `✅` and `N/A ✅`) MUST cite concrete, directly observed evidence: `file:line` references, commands with exit codes, `evc-tester` output, `/evc-cmd-test-x-ui` before-and-after screenshot or recording paths, or profiling output.
- Never fabricate citations, assume unrun checks passed, or award unsupported `✅`.
- **Missing evidence downgrades:** Use `⚠️` when required evidence is missing or there is no verifiable evidence for the verdict. Partial or indirect evidence of a claim caps it at `👀`; it does not make up for missing required evidence. Cite the material inspected or the check attempted, and name the exact gap.

## Scoring

Generate a risk score for merging on a scale of `low` – `medium` – `high`.

Verdicts (`N/A ✅` counts as `✅`):

- ⚠️ = 3
- 👀 = 2
- ✅ = 1

Weights:

- Impact = 2x
- Verification = 2x
- Rollback cost = 1.5x
- Error detection = 1x
- Alignment = 1x

Score = Σ(score × weight) / Σ(weights).

- low: < 1.5
- medium: 1.5 – < 2.25
- high: ≥ 2.25

Keep the numerical score and its calculations internal; do not include them in the output.
