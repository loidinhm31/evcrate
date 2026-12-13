---
name: "evc-show-me"
description: "Visualize code changes, architecture, or runtime flow using the smallest visual view: ASCII trees, pseudocode, and diffs for terminal output, Mermaid for PR bodies and markdown reports, and optional plans-scoped HTML artifacts."
license: "MIT"
metadata: "author: HumanLayer\nsource: https://github.com/humanlayer/skills/blob/bba9d13ab34f0a87f1cc33df4dd196372393ddfc/plugins/show-me/skills/show-me/SKILL.md"
---


# Show Me

Help the user understand the current topic or change visually. Skip the preamble and keep prose brief. Pick the smallest view that makes the key point clear.

## Surface Selection

- **Terminal output:** Use ASCII views first (pseudocode, call tree, component tree, shallow file tree, `diff`, full-block). Do not rely on Mermaid rendering in terminals.
- **PR bodies & markdown reports:** Use Mermaid diagrams (alongside concise `diff` or tree views when helpful).

## Smallest-Visual Menu

- Show logic or an algorithm as pseudocode:

```text
on(save)
  if content is unchanged
    return cached result
  write new content
  return fresh result
```

- Show runtime control flow as a call tree:

```text
submitForm
  createSession
    persistPrompt
    launchAgent
  navigateToSession
```

- Show UI structure as a component tree, including state and module boundaries that matter:

```tsx
<SessionPage> (apps/example/src/routes/session.tsx)
  useSessionEvents()
  <SessionToolbar>
    <RunSkillButton> (packages/ui)
```

- Show file responsibility or a broad refactor as a shallow file tree:

```text
src/
├── commands/       # parses user actions
├── sessions/       # owns session state
└── transport/      # sends API requests
```

- Show component interaction, control flow, or data flow with Mermaid (for PR bodies and markdown reports; prefer ASCII views in terminal output):

```mermaid
sequenceDiagram
    participant User
    participant UI
    participant Daemon
    User->>UI: choose command
    UI->>Daemon: send expanded prompt
    Daemon-->>UI: stream result
```

- Use `diff` when the point is what changes and the surrounding shape already exists. Match the diff shape to the topic.

For a component change:

```diff
 <SessionPage>
   useSessionEvents()
   <SessionToolbar>
+    <RunSkillButton />
   <SessionTimeline>
+    <SkillResultCard />
```

For a file-layout change:

```diff
 src/
 ├── commands/
+│   └── show-me.ts       # expands the slash command
 ├── sessions/
-└── transport.ts
+└── transport/
+    ├── client.ts
+    └── stream.ts
```

For a call-tree or call-stack change:

```diff
 submitForm
   createSession
     persistPrompt
+    expandSkillMention
     launchAgent
-  navigateToSession
+  navigateToSession
+    subscribeToEvents
```

For a state or control-flow change:

```diff
 on(save)
-  write content
+  if content is unchanged
+    return cached result
+  write new content
+  invalidate cache
```

- Show the whole block when most of it is new, when omitted context would hide ownership or order, or when the user needs a copyable target shape:

```ts
function expandSkill(command: string): string {
  const skillName = command.slice(1)
  return `use the ${skillName} skill`
}
```

## Optional HTML Artifacts

For a visual UI, layout, state comparison, or concept too dense for ASCII or Mermaid, write one focused HTML file — a diagram, infographic, or short slide deck. Match the product's colors, type, spacing, and components; use real labels and data; support desktop and mobile.

Use self-contained static HTML and CSS only: no scripts or external assets. Escape repository- or diff-derived text as HTML, and omit secrets, credentials, and sensitive data.

1. Write only `plans/<plan>/show-me-<slug>.html` for the active plan or `plans/reports/show-me-<slug>.html` otherwise. Use the active plan's directory name as a single segment matching `^[A-Za-z0-9][A-Za-z0-9_-]*$`, and require a lowercase kebab-case slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
2. Before writing, resolve the destination from the canonical workspace root. Check every component from that root through `plans/`, the selected subdirectory, and the leaf: reject symlinks, require real directories for ancestors, and require the destination to stay in the selected directory. Do not overwrite an existing file without authorization. If validation fails, use an inline visual instead.
3. Before opening, repeat containment and symlink checks and require a regular local `.html` file. In an interactive graphical session use `xdg-open "$html_path"` on Linux or `open "$html_path"` on macOS with the validated absolute filesystem path as one quoted argument, never a URL. If headless, in CI, or if no opener is available or it fails, report the saved path instead.

## Guidance

Place each visual next to the short text it supports. Keep only the calls, files, props, states, and boundaries needed to answer the user's current question or resolve the current discussion point.

You may use one of these, you may use several, it is unlikely you will use all of them. Use your judgement and don't overwhelm the user.
