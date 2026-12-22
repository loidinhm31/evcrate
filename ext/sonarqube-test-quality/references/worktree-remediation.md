# Worktree remediation (retired)

Sonar remediation has no worktree option. Work in the explicitly selected target directory and preserve unrelated edits. Local remediation creates no worktree or branch and runs no Git command. If the user asks for a worktree, say this skill has no worktree option and ask before editing the selected directory instead.

- Local fixes and handoff: [Remediation and handoff](remediation-and-handoff.md)
- Bounded rounds: [Remediation cycles](remediation-cycles.md)
- Jenkins push-to-scan, which keeps its own Git and push steps: [Full scan](full-scan-workflow.md)

This notice remains only so that existing installations are updated.
