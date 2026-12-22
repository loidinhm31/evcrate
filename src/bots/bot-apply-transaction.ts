/** Applies planned changes: backup, per-file CAS, writes, registry; rollback on any error. */
import { lstatSync, mkdirSync, rmdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { removePath, writeAtomicFile } from '../filesystem/atomic.js';
import { canonicalJsonBytes, hashBytes } from '../filesystem/hashing.js';
import { assertNoSymlinkAncestors, containedPath, isContained } from '../filesystem/paths.js';
import { assertWritablePath, casConflict, readTarget, sameBytes, type BotChangePlan, type BotWrite } from './bot-change-plan.js';
import { upsertRegistryEntries } from './bot-registry.js';

/** Test seams; the default path uses the atomic filesystem primitives. */
export interface ApplyHooks {
  readonly afterBackup?: () => void;
  readonly beforeWrite?: (path: string) => void;
  readonly write?: (path: string, bytes: Uint8Array) => void;
}

interface JournalEntry {
  readonly botHome: string;
  readonly path: string;
  readonly guarded: boolean;
  /** Read immediately before the change, so restoring never loses a concurrent append. */
  readonly previous: Uint8Array | null;
  readonly written: Uint8Array | null;
  readonly backup: string;
}

function changes(plan: BotChangePlan): boolean {
  return plan.writes.length > 0 || plan.deletes.length > 0 || plan.manifestWrite !== null;
}

function exists(path: string): boolean {
  try { lstatSync(path); return true; } catch { return false; }
}

function missingDirectories(botHome: string, paths: readonly string[]): string[] {
  const missing = new Set<string>();
  for (const path of paths) {
    for (let current = dirname(join(botHome, path)); isContained(botHome, current) && !exists(current); current = dirname(current)) {
      missing.add(current);
    }
  }
  return [...missing].sort((left, right) => right.length - left.length);
}

/** The leaf is created exclusively, so two runs in one second never share a backup (A11). */
function createBackupDirectory(stateRoot: string, name: string, timestamp: number): string {
  const parent = join(stateRoot, 'bot-backups');
  assertNoSymlinkAncestors(parent);
  mkdirSync(parent, { recursive: true });
  const stamp = new Date(timestamp).toISOString().replace(/\.\d{3}Z$/u, 'Z').replace(/[-:]/gu, '');
  for (let suffix = 1; ; suffix += 1) {
    const directory = join(parent, `${name}-${stamp}${suffix === 1 ? '' : `-${suffix}`}`);
    try {
      mkdirSync(directory, { mode: 0o700 });
      return directory;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new ControlPlaneError('PUBLICATION_FAILED', `cannot create ${directory}`);
    }
  }
}

function backupPlan(stateRoot: string, plan: BotChangePlan, timestamp: number): { directory: string; createdDirs: string[] } {
  const targets = [...plan.writes.map((write) => write.path), ...plan.deletes, ...(plan.manifestWrite ? [plan.manifestWrite.path] : [])];
  targets.forEach(assertWritablePath);
  const directory = createBackupDirectory(stateRoot, plan.name, timestamp);
  const files: { path: string; sha256: string }[] = [];
  const absent: string[] = [];
  for (const path of targets) {
    const bytes = readTarget(plan.botHome, path);
    if (bytes === null) { absent.push(path); continue; }
    writeAtomicFile(join(directory, path), bytes);
    files.push({ path, sha256: hashBytes(bytes) });
  }
  const createdDirs = missingDirectories(plan.botHome, targets);
  writeAtomicFile(join(directory, 'backup.json'), canonicalJsonBytes({
    schemaVersion: 1, botHome: plan.botHome, files, absent,
    createdDirs: createdDirs.map((path) => path.slice(plan.botHome.length + 1).split('\\').join('/'))
  }));
  return { directory, createdDirs };
}

function writePlan(plan: BotChangePlan, backup: string, journal: JournalEntry[], hooks: ApplyHooks): void {
  const run = (path: string, guarded: boolean, build: BotWrite['build'] | null): void => {
    const absolute = containedPath(plan.botHome, assertWritablePath(path));
    hooks.beforeWrite?.(absolute);
    const previous = readTarget(plan.botHome, path);
    const written = build ? build(previous) : null;
    if (build && written === null) return;
    journal.push({ botHome: plan.botHome, path, guarded, previous, written, backup });
    if (written === null) removePath(absolute);
    else (hooks.write ?? writeAtomicFile)(absolute, written);
  };
  for (const write of plan.writes) run(write.path, write.guarded, write.build);
  for (const path of plan.deletes) run(path, false, null);
  if (plan.manifestWrite) run(plan.manifestWrite.path, false, plan.manifestWrite.build);
}

function restore(entry: JournalEntry): void {
  const current = readTarget(entry.botHome, entry.path);
  if (sameBytes(current, entry.previous)) return;
  if (entry.guarded && !sameBytes(current, entry.written)) casConflict(entry.path);
  const absolute = containedPath(entry.botHome, entry.path);
  if (entry.previous === null) removePath(absolute);
  else writeAtomicFile(absolute, entry.previous);
}

function rollback(journal: readonly JournalEntry[], createdDirs: readonly string[], cause: unknown): void {
  const failed: string[] = [];
  for (const entry of [...journal].reverse()) {
    try { restore(entry); } catch { failed.push(`${entry.path} (backup: ${entry.backup})`); }
  }
  for (const directory of createdDirs) {
    try { rmdirSync(directory); } catch { /* not empty, or never created */ }
  }
  if (failed.length) {
    throw new ControlPlaneError('ROLLBACK_FAILED', { detail: `left unrestored: ${failed.join(', ')}`, cause });
  }
}

/** Returns the backup directory per bot home. The caller holds `withLock(stateRoot, 'orca-bots')`. */
export function applyBotPlans(
  plans: readonly BotChangePlan[], options: { readonly stateRoot: string; readonly now: () => number; readonly hooks?: ApplyHooks }
): ReadonlyMap<string, string> {
  const { stateRoot, hooks = {} } = options;
  const pending = plans.filter((plan) => !plan.conflict && changes(plan));
  const backups = new Map<string, string>();
  if (!pending.length) return backups;
  const createdDirs: string[] = [];
  for (const plan of pending) {
    const backup = backupPlan(stateRoot, plan, options.now());
    backups.set(plan.botHome, backup.directory);
    createdDirs.push(...backup.createdDirs);
  }
  const journal: JournalEntry[] = [];
  try {
    hooks.afterBackup?.();
    for (const plan of pending) writePlan(plan, backups.get(plan.botHome) as string, journal, hooks);
    upsertRegistryEntries(stateRoot, pending.map(({ name, botHome, templateId }) => ({ name, botHome, templateId })));
  } catch (error) {
    rollback(journal, createdDirs, error);
    throw error;
  }
  return backups;
}
