# Implementation record: interactive CLI

Frozen on 2026-12-23. Written by the Coordinator from the git history and the reports in this folder. All implementation turns ended before this record.

| Phase | Commit |
|---|---|
| 1 Terminal and prompt kit | d754d695 |
| 2 Menu shell, entry point, bot status | 79665d28 |
| 9 Output pipe that closes early | 3b09fcb8 |
| 3 Coordinator kit and library support | 248e33e8 |
| 4 Coordinator commands, Orca mode command | 353166a5 |
| 5 Bot update, overwrite and install | 61953b73 |
| 6 Publish, recovery, Orca mode | f891e949 |
| 7 Docs | 162d4f27 |
| 8 Full verification gates | no code; tester reports |

Other commits: plan change 3a746a69, state-folder test fix 2ef3c640, `.evcrate.json` naming 479e452c, whole-branch review fixes 02fbb19b.
Merged into local `develop` as 4a071800, not pushed. The merge tree equals the branch tree.

The final gates and the last whole-branch review ran on 1a819f54. It was amended to 02fbb19b, which differs in one line of `docs/interactive-cli.md`. Tests were not run again after that line or after the merge.

Known limits: a publish killed between a file's rename and its progress record cannot be recovered (separate follow-up). Windows and macOS menus were not run by hand. The lost-build publish check was simulated.
