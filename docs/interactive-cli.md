# Interactive CLI

Run `evcrate` without arguments in a terminal to open a menu. It installs and updates Orca bots, publishes EVCrate to your harnesses, recovers an interrupted publish and turns on Orca mode.

The menu runs the same commands you can type yourself, and shows each one as `$ evcrate …` so you can copy it into a script. Every single command works as before. Nothing is written until you answer a question with yes.

- [Open the menu](#open-the-menu)
- [Keys](#keys)
- [Set up a new machine](#set-up-a-new-machine)
- [Bots](#bots)
- [Targets](#targets)
- [Orca mode by command](#orca-mode-by-command)
- [Exit codes](#exit-codes)
- [What stays command-only](#what-stays-command-only)
- [Platforms](#platforms)

## Open the menu

```bash
evcrate
```

```text
EVCrate <version>
> Bots
  Targets
  Quit
Enter: choose  Esc: back
```

The menu comes back after each action. `Quit`, or Esc in this first menu, ends it.

**When it does not open.** Bare `evcrate` is a usage error (exit code 2), as in earlier versions, when any of these is true:

- standard input, output or error is not a terminal, for example in a pipe, a redirect or a script without a terminal;
- `CI` is set to anything other than `0` or `false`;
- `TERM` is `dumb`.

An incomplete command such as `evcrate publish` never opens the menu. It stays a usage error.

## Keys

| Key | What it does |
|---|---|
| Up, Down | Move |
| Enter | Choose, or confirm the ticked rows |
| Space | Tick or clear a row |
| `a` | Tick or clear every available row |
| Esc | Go back one level |
| Ctrl-D | Go back, except in a text line that already has text |
| Ctrl-C | End the menu (exit code 130) |

- A row marked `-` or `[-]` is not available. The reason is in parentheses.
- A yes/no question ends in `[y/N]`. Type `y` or `yes`, then Enter. Anything else means no.
- A text question may show `Enter for: <value>`. Enter on an empty line takes that value.

## Set up a new machine

You need EVCrate [installed](../README.md#download-and-installation), Orca, and Linux for the steps under `Targets`.

1. **Create the bot in Orca.** Orca makes its folder, `~/.orca/bots/<bot-name>/`. The menu cannot create a bot.
2. **Install the Coordinator.** Choose `Bots`, `Install`, your bot, then `Coordinator`. Read the list of files and answer yes.
3. **Publish to a harness.** First copy the settings files you changed yourself, as shown under [Publish](#publish). Then choose `Targets`, `Publish`, `Home` and tick each harness you use.
4. **Turn on Orca mode.** The publish in step 3 asks `Turn on Orca mode with this publish?`. If you said no, choose `Targets`, `Orca mode`. Either way creates `~/.evcrate/orchestration.json`.
5. **Set `workers.roles`** in that file. It lists the roles that run as Orca workers, and until you add one, every role runs as a native subagent:

   ```json
   {
     "mode": "orca",
     "workers": {
       "roles": {
         "evc-tester": { "harness": "<orca agent id>", "model": "<model id>" }
       }
     }
   }
   ```

   `model` is optional, and a route with a `model` may also set `effort`. See the [example file](../.evcrate/orchestration.example.json) and [how routes are chosen](./system-architecture.md#coordinator-bot-routing). On a machine set up before `effort` existed, follow the rollout order there first: publish to every harness you have published and update the Coordinator.
6. **Restart the bot in Orca.** `Bots`, `Status` should now show it as `current`.

To let a bot implement changes in one project, create another bot in Orca and install it as `Project bot`. Then tell the Coordinator about it, as described in the [Coordinator kit](../bots/orca/coordinator/README.md#project-bots).

The same setup by command:

```bash
evcrate bots install --template orca-coordinator --name <bot-name> --dry-run
evcrate bots install --template orca-coordinator --name <bot-name> --apply
evcrate publish --dry-run --target <harness>
evcrate publish --apply --target <harness>
evcrate orchestration set --orchestration-mode orca
```

## Bots

A bot must be idle, with no running chat turn, when you install or update it.

### Status

Shows every bot with its state, its installed and available version, its project (`-` for the Coordinator) and any local edits.

| State | Meaning |
|---|---|
| `current` | Up to date |
| `outdated` | A newer version is available |
| `drifted` | Files EVCrate wrote have local edits, are missing or cannot be read, or the EVCrate markers in `SOUL.md` are damaged |
| `identity-mismatch` | `bot.json` now belongs to another Orca bot, or cannot be read |
| `missing` | EVCrate knows the bot, but the bot folder or EVCrate's record in it is gone, or the record cannot be read. An `error` is shown when it cannot be read. |
| `orphan` | A copy of a bot folder, never updated |

### Update

1. Tick the bots to update. Outdated bots are ticked already. A bot with local edits is not: tick it only if you want those edits replaced.
2. The menu shows the files that would change in the bots without local edits. One question covers them all: `Update N bot(s)?`.
3. For each bot with local edits, the menu then shows those edits and the files that would change, and asks `Overwrite the local edits of <bot-name>?`.
4. After the last question the bots are updated one by one. If one fails, the others still run. A result line for each bot follows.

Answering no skips only the bots in that question. Esc at any question changes nothing for any bot. Overwritten files are kept in a backup folder, whose path is shown.

A bot that is up to date, or that has a problem you must fix first, cannot be ticked. The row says why.

By command, `evcrate bots update --all` now includes the Coordinator. Unlike the menu, it stops the whole run when any bot has local edits, the Coordinator included: it returns `DRIFT_DETECTED` (exit code 4) and updates nothing.

### Install

The list shows bots that Orca created and EVCrate has not installed into yet. If it is empty, create the bot in Orca first. Then choose the kind of bot.

**Project bot** implements changes for one project. The menu asks for:

| Question | Answer |
|---|---|
| Project folder | A Git checkout. The current folder is offered when it is one. |
| Project id | Letters, digits, `.`, `_` and `-`. Starts with a letter or digit, at most 128 characters. |
| Project name | The name to show |
| Default branch | Leave empty to read it from the repository. In a linked worktree, or when no branch is checked out, type its name. |
| Stack | A short description. Leave empty for `not specified`. |

**Coordinator** plans the work and hands it to project bots and workers. It belongs to no project, so the menu asks nothing more. By command, a project option such as `--project-id` is a usage error with `--template orca-coordinator`.

The menu shows the files and asks before it writes. When files are already in the way, it normally lists them and writes nothing. The exception is a Coordinator you copied in by hand: the menu offers to replace its whole `SOUL.md` and its ability files. A backup is kept, and your memory stays. Copy your own `SOUL.md` lines back from the backup afterwards.

**Older versions.** An evcrate released before the Coordinator could be installed this way reports the Coordinator's record as invalid. Use this version or a newer one on every machine that manages the bot.

More about each kind: [Coordinator kit](../bots/orca/coordinator/README.md), [project-bot kit](../bots/orca/project-bot/README.md).

## Targets

### Publish

**Back up first.** Publishing can replace whole settings files, and your own changes in them are lost:

| Harness | Home folder | This project |
|---|---|---|
| Claude Code | `.claude/settings.json` | The same |
| Codex | `.codex/config.toml`, `.codex/hooks.json` | The same |
| Antigravity | `.gemini/config/hooks.json` | `.antigravity/hooks.json`, `.agents/hooks.json` |
| Every harness except VS Code | The `.evcrate.json` in its folder, but not for Codex | The same, and for Codex too |
| Every harness | The `.evcrateignore` files in its folder | The same |

In the home folder, the folder of OMP is `.omp/agent` and that of Antigravity is `.gemini/config`.

The summary in step 3 names each of these files that the publish would replace.

Copy the ones you changed, and compare them afterwards. The [backup guidance](./upgrade-backup-and-leftover-guidance.md#whole-file-config-replacement-no-merge) lists every path.

1. Choose `Home`, or `This project` for the folder you started `evcrate` in.
2. Tick the harnesses. Each row shows whether the harness is installed and how many files would be added, updated or deleted. Installed harnesses with changes are ticked already. A harness that cannot be published is not available, and the files in the way are listed.
3. Read the summary. It names your settings files that would be replaced, and files that would be deleted.
4. If you publish to your home folder, have a Coordinator and have not set a mode yet, the menu asks `Turn on Orca mode with this publish?`.
5. Answer `Publish N harness(es)?`.

Good to know:

- The menu publishes the build that came with the installed package. It does not rebuild. Inside an evcrate checkout it uses that checkout's build, and says so.
- `This project` is not available inside an evcrate checkout.
- For VS Code, the publish may then ask to register the plugin and to install the companion extension. Both default to no.
- If an earlier publish was interrupted, the menu offers to recover it first.
- An error before the last question, such as a failed dry run of your selection, shows the error, publishes nothing and returns to the `Targets` menu. A `RECOVERY_FAILED` error opens Recover instead.

### Recover

Finishes or undoes a publish that was interrupted, for example because its process was killed. Choose `Home` or `This project`, stop running agents, then answer `Recover now?`.

By command, run `evcrate recover --scope home`, or `evcrate recover --scope project` in the project. `evcrate publish --apply` to the same place also recovers first, then publishes. If recovery itself is interrupted, run it again.

#### What happens to your files

- A file you changed after the interruption stays as it is. After a publish by evcrate 2.0 or older, `recover` is [refused](#publishes-by-an-older-evcrate) instead.
- A file you deleted stays missing until the next publish. The exception is a file whose old version evcrate still has to put back: that one comes back.
- The next publish works as usual, so it can replace your changed files again. Take what you need from the `recovered` folder.

#### The `recovered` folder

Recovery makes this folder only when it has something to keep for you:

- `Home`: `~/.evcrate/publication/recovered-<id>/`
- `This project`: `.evcrate-recovered-<id>/` in the project

| Part | What it holds |
|---|---|
| `at-recovery/` | Changed files, as they were when recovery ran. A file with evcrate's content is moved here when nothing proves that evcrate made it |
| `before-publish/` | The old versions of files that recovery did not put back, because your changed file is in their place |

When a file has more than one version to keep, the next ones end in `.1`, `.2` and so on.

**Do not commit this folder.** It can hold copies of settings files, and those can contain secrets. You can delete it when `recover` has ended without an error and you have taken what you need.

#### What else can be left behind

- **Other `release-*` folders** in `~/.evcrate/publication/`. evcrate can keep the folder of the last publish, and does not delete folders it does not know. When `recover` has ended without an error, you can delete the older ones. Keep the file `release-marker.json`.
- **Empty folders** that an undone publish had made for its new files. You can delete them.
- **An empty lock file**, when evcrate was killed while it took the lock. Commands then fail with `PUBLICATION_FAILED`. Wait 60 seconds and run the command again, which clears the lock. If the error stays, see [below](#when-recovery-is-refused).

#### When recovery is refused

`recover` then ends with one of the errors in the table below. The error does not name the file. Until `recover` succeeds, do not delete the working folder of the publish, because it can hold the only copies of your old files: `release-<id>/` in `~/.evcrate/publication/`, or `.evcrate-publish-<id>/` in the project. The one exception is [listed below](#publishes-by-an-older-evcrate).

The file `publication-journal.json` lists the files of the publish (`destination`) and where the working folder keeps each old version (`backup`). It is in `~/.evcrate/publication/` for `Home`, and in a folder below `~/.local/state/evcrate/project-publication/` for `This project`. Do not edit it, but check these values first:

- With `"schema_version": 1` or `"workspace_device": null`, an older evcrate made the publish. Follow [the steps for that](#publishes-by-an-older-evcrate) instead of the table.
- `"status": "committed"` means that the publish had replaced all files. Two rows of the table then say something else.

| Error (exit code) | Cause | What to do before you run `recover` again |
|---|---|---|
| `RECOVERY_FAILED` (5), or `PATH_UNSAFE` (3) for a link or special file | A folder, a link, a special file such as a pipe, a file over 16 MiB or a file you cannot read is where evcrate publishes a file | Move it away. For a file you cannot read, you can also give yourself read access |
| `RECOVERY_FAILED` (5), `CAS_CONFLICT` (4) or `PATH_UNSAFE` (3) | Another program keeps changing a file | Stop that program |
| `RECOVERY_FAILED` (5) | An old version in `backups/` of the working folder was changed or is lost | Copy your own version of the file elsewhere if you changed it. Then put the old version in the file's place, for example from Git, and move a changed one out of `backups/`. With `"status": "committed"`, only move the changed one out |
| `RECOVERY_FAILED` (5) | The working folder was deleted | Copy your own changes elsewhere. Then put the old versions of the files back, for example from Git, and remove the files that the publish added. With `"status": "committed"`, change nothing and [report it](https://github.com/EigenCrate/evcrate/issues) |
| `RECOVERY_FAILED` (5) or `PATH_UNSAFE` (3) | The journal is damaged or was edited | Put the original back from a backup of your computer |
| `PUBLICATION_FAILED` (5) or `RECOVERY_FAILED` (5) | `release-marker.json` is damaged or was edited | The same |
| `INTERNAL_ERROR` (6) or `RECOVERY_FAILED` (5) | A record in `progress/` of the working folder is damaged or was edited | The same |

If you do not have the old version or the original, or `recover` is still refused after these steps, change nothing more. Keep everything and [report it](https://github.com/EigenCrate/evcrate/issues), without private file contents.

#### Publishes by an older evcrate

These need other steps, because the older version did not record enough for evcrate to tell your changes from its own.

**`"workspace_device": null` with `"status": "staged"`** (evcrate 2.1 to 2.11): the publish had not replaced any file yet. `recover` ends with `PATH_UNSAFE` (3) for `This project`, and with `RECOVERY_FAILED` (5) for `Home` when a file was changed. Delete the working folder, which holds no file of yours. `recover` then succeeds and leaves your files as they are.

**`"schema_version": 1`** (evcrate 2.0 or older, only `Home`): `recover` ends with `RECOVERY_FAILED` (5) when a file of the publish was changed since, or with `INTERNAL_ERROR` (6) when that file is over 16 MiB. It can have put other files back before that. A damaged journal or `release-marker.json`, and a program that keeps changing a file, are handled as in the table above.

If the status is not `"committed"`, do this for each file you changed:

1. Copy your version elsewhere.
2. Find the file in the journal. If its `backup` is in the working folder, or its `action` is `create` or `merge-create`, delete the file. `recover` puts the old version back, if there was one.
3. Otherwise write the old content into the same file: `cp <old version> <file>`. Do not use Git or an editor for this. They can put a new file in its place, and `recover` then stays refused.

Change nothing more, keep everything and [report it](https://github.com/EigenCrate/evcrate/issues) when:

- the status is `"committed"`. Do not delete your changed file: it would be gone, and `recover` would still be refused;
- a file for step 3 was deleted, or something already put a new file in its place;
- the working folder was deleted, or an old version in `backups/` was changed or is lost.

#### One loss is not reported

Older evcrate versions recorded a file only after they replaced it. If such a publish was killed and someone then deleted the file's old version from `backups/`, `recover` cannot see that. It succeeds, the file stays as it is now, and its old version is gone.

### Orca mode

Creates `~/.evcrate/orchestration.json` with `"mode": "orca"` and publishes nothing. The menu asks `Turn on Orca mode?` first. Afterwards, set `workers.roles` as in [step 5](#set-up-a-new-machine).

The entry is not available, and shows the reason, when:

- no harness is published to your home folder yet;
- the file already exists. Edit it to change the mode;
- `~/.evcrate` or the record of what is published cannot be read. The reason is then an error code, such as `error PATH_UNSAFE`.

## Orca mode by command

```bash
evcrate orchestration set --orchestration-mode orca|native [--scope home|project] [--project-root <path>] [--json]
```

The command writes only the mode file, `.evcrate/orchestration.json`, in your home folder or in the project. It publishes nothing and never changes an existing file.

| Mode file | Result | Exit code |
|---|---|---|
| Absent | `applied`: the file is created | 0 |
| Holds the same mode | `ok`: nothing to do | 0 |
| Holds the other mode | `conflict`: the file stays as it is, and the output names it so you can edit it | 4 |

`evcrate publish --apply --orchestration-mode orca|native` still creates the file after a publish.

## Exit codes

A failed action inside the menu shows its own exit code and does not end the menu. The menu itself ends with:

| Code | When |
|---|---|
| 0 | You chose `Quit`, or pressed Esc or Ctrl-D in the first menu |
| 130 | Ctrl-C, or the terminal was closed |
| 143 | The process was asked to stop (SIGTERM) |

If the menu cannot start, for example because the home folder is not usable, it prints the error and exits with that error's code.

Single commands use these codes:

| Code | Meaning |
|---|---|
| 0 | Success |
| 2 | Usage error |
| 3 | Invalid value, unsafe path, or not supported here |
| 4 | Conflict, for example local edits or a mode file with the other mode |
| 5 | Publish, rollback or recovery failed |
| 6 | Internal error |
| 130, 143 | Interrupted |

To see the cause of a failure, run the shown command again with `--debug`.

A command keeps its own exit code when the program reading its output stops early, as in `evcrate resources list --json | head -n 1`.

## What stays command-only

- `resources`, `imports`, `scopes`, `changes` and `distribute`
- Orca mode for one project, and mode `native`
- `bots` options such as `--bot-home` and `--template-dir`
- `bots update --force` for a bot in state `identity-mismatch`, and `bots install --force` over files already in the way, except for a Coordinator copied in by hand
- `--home`, `--state-home`, and the VS Code options that answer its questions in a script, such as `--register-vscode-settings`
- `--json` output for scripts

See the [CLI reference](../README.md#cli-reference).

## Platforms

On Linux every entry works. On Windows and macOS, `Publish`, `Recover` and `Orca mode` are not available in the menu, while `Bots` is. Windows support for these entries is follow-up work. The commands behave there as they did before. After a Coordinator install there, the menu's next steps show only `Restart the bot in Orca`, and say that Publish and Orca mode are Linux-only in this menu.
