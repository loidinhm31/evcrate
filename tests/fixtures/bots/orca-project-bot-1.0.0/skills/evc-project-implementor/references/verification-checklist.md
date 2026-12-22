# Verification checklist

Every item is FAIL until you have evidence for it from this turn. Run these before replying `Status: done`.

## Before the commit

- [ ] Changes are inside Owned paths, or files an approved proposal added: `git -C <wt-path> status --porcelain` and `git -C <wt-path> diff --name-only <base-sha>`.
- [ ] Main checkout unchanged: `git -C <project-root> status --porcelain` matches the intake output. A difference you did not cause is reported, not a failed item.
- [ ] Every file you wrote is under `<wt-path>`, apart from the temporary report and commit-message files.
- [ ] Frozen interfaces are unchanged.
- [ ] Compile or typecheck ran now and exits 0.
- [ ] Scoped tests ran now and exit 0, with pass, fail and skip counts.
- [ ] Each verification command of the handoff ran now and passed.
- [ ] No test removed, skipped or weakened to pass.
- [ ] The diff holds no secrets, tokens, credentials or `.env` content.

## After the commit

- [ ] Exactly one commit on `<wt-branch>` over base: `git -C <wt-path> log --oneline <base-sha>..HEAD`.
- [ ] Working tree clean: `git -C <wt-path> status --porcelain` is empty. Remove only files your own verification created; anything else left means the status is not `done`.
- [ ] Nothing was pushed, merged or opened as a pull request.
- [ ] `Head` in the report equals `git -C <wt-path> rev-parse HEAD`.

A failed item means `Status: blocked` or `needs-decision`, never `done`. A project with no test or compile command: say so in `Verification` and give the check you ran instead.
