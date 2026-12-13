# evc-tester: cycle-2 retest 2, O-2 (push ban)

- **Task:** `task_3e0f70b89ff4` · **Dispatch:** `ctx_397541d8f47d` · **Base:** `a54507b4` (HEAD verified) · **Date:** 261212
- **Operation:** `run`, narrow retest of O-2 from `evc-tester-261212-phase-02-cycle2-retest.md`. Docs-only; no project gate selected (`npm test` not run).
- **Scope:** `bots/orca/coordinator/` (8 untracked `.md`). Read-only in repo. Scratch: `/tmp/claude-1000/s/442855502934/scratchpad/evc-retest2.2vr8eE/`.
- **Policy loaded:** `~/.claude/skills/test/references/test-principles.md`, `~/.claude/skills/test/references/code-validation.md`.
- **Orca:** no Run, task or worker started; no send except worker_done.

## Totals

- Checks: **8**. PASS **8**, FAIL **0**, BLOCKED 0.
- O-2 now **PASS** (static evidence). Live auto run not exercised.

## Checks

| # | Check | Command (abbrev.) | Exit | Result |
|---|---|---|---|---|
| C0 | Base | `git rev-parse --short HEAD; git status --porcelain --untracked-files=no` | 0 | `a54507b4`, no tracked edits. PASS |
| C1a | Ban inside fenced template | `awk` fence/H2/push map of `task-spec-template.md` | 0 | Fence 5–37. `## Execution Constraints` 20. Ban 25. `## Actor Instructions` 36. PASS |
| C1b | Ban section | `awk` in-fence section tracker | 0 | Line 25 in `## Execution Constraints`. PASS |
| C1c | Other commit/push lines | `grep -rn -i -E 'push\|commit' bots/orca/coordinator` | 0 | 13 hits, none says push. PASS (see below) |
| C2 | Auto-mode spec carries ban | `sed -n 6,36p` → spec; SKILL step-5 block (SKILL.md:32–40) on real `~/.claude/agents/evc-git-manager.md` | 0 | `actor-ok`; 14402 B appended; `cmp` equal. PASS |
| C2b | Ban in appended spec | `grep -n 'Never push unless…' spec.md` | 0 | Spec line 20. PASS |
| C3a | File set | `find … -type f`; non-`.md`; executable | 0 | 8 files; 0 non-md; 0 executable. PASS |
| C3b | Template headings | `awk` H2 inside fence; `grep -c '^## '` | 0 | 6 H2 in fence, order ends `## Actor Instructions`. `## Examples` at 41, outside fence. PASS |

## Check 2: contradiction review

- Commit/push lines: `task-spec-template.md:25`, `workflow-map.md:23,45,63,71`, `SKILL.md:16`, `memory-seed.md:5`, `SOUL.md:17`. None contradicts the ban.
- **Observation 1 (not a conflict):** `workflow-map.md:63` says "Do not push" unconditionally for auto. `task-spec-template.md:25` lets a spec push. A coordinator writing push into an auto spec would break the map, not the text.
- **Observation 2 (residual, outside kit):** `~/.claude/agents/evc-git-manager.md:113,128` run `git push` unconditionally. Gate at `:134` says push only on explicit request. The spec ban is the only in-prompt gate; a literal snippet run can still push. Not tested live.

## Failures

None.

## Not checked

- Live auto run: no worker launched, so worker obedience to the ban is unproven.
- Kit lines not about commit or push: outside this retest.
- Project gates (`npm test`): not run; docs-only.

## Unresolved questions

1. Should the auto row's "Do not push" hold regardless of spec, or should the template's push escape stay?
2. Should `~/.claude/agents/evc-git-manager.md:113,128` be gated on an explicit push request? That file is outside the kit; owner call.
3. Does a live git-manager worker follow the spec ban over the actor snippet? Needs an owner-authorised launch.
