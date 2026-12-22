# Fix loop and mitigation

A follow-up handoff restates every intake field, in the same chat or a new one; a same-chat one may leave out the actor body. Run [intake](../SKILL.md#1-intake) on it.

## Before any edit

In a follow-up or decision turn, see where your commit stands:

- `HEAD` equals `<base-sha>`: you have no commit yet. Never amend; commit as in [step 4](../SKILL.md#4-commit).
- `HEAD` is past `<base-sha>`: that commit is the one you amend, after both checks pass:

  ```bash
  git -C <wt-path> log --oneline <base-sha>..HEAD                       # exactly one commit
  git -C <wt-path> branch --all --contains HEAD --format='%(refname)'   # only refs/heads/<wt-branch>
  ```

  Another ref in that list means the commit was merged or pushed. Never rewrite it: reply `blocked` and ask for a new branch.

To amend, so the branch stays one commit over base:

```bash
git -C <wt-path> add -- <each changed file>
git -C <wt-path> commit --amend --no-edit
git -C <wt-path> status --porcelain   # empty
```

## By turn

- **Fix:** repair the findings inside Owned paths, verify, commit or amend, and reply to the new handoff with the new `Head`.
- **Resume** (what blocked you is cleared): continue steps 2–5, starting from the Uncommitted files. At step 4, commit or amend as above.
- **Proposed mitigation** (a risk review, or a change outside Owned paths or interfaces): edit nothing for it yet. Reply with `Status: needs-decision` and the proposed edits and files, then end your turn.
- **Decision on a proposal:** first check that `HEAD` and the uncommitted files are as you last reported. An approval adds exactly the files and interface changes it lists, for those edits only: apply them, verify, commit or amend, and reply to the approving message. A decline changes nothing: reply with where the work stands.
- **New chat** (`--chat new`): you remember nothing from the earlier turn. The spec, the findings and the worktree are the only record.
