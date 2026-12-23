/** Orca bot homes that EVCrate can install into. Read-only; symlinks are not followed. */
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { compareCanonicalPaths, hashBytes } from '../filesystem/hashing.js';
import { assertNoSymlinkAncestors, containedPath } from '../filesystem/paths.js';
import { readTarget } from './bot-change-plan.js';
import { BOT_NAME_PATTERN, readOrcaBotIdentity } from './bot-inputs.js';
import { BOT_MANIFEST_PATH } from './bot-manifest.js';

const COORDINATOR_ABILITY = 'skills/evc-orca-coordinator';

export interface BotCandidate {
  /** The folder name, which is also the name to install under. */
  readonly name: string;
  readonly orcaBotId: string;
  readonly orcaBotName: string;
  /** The Coordinator ability is already there, as after an install by hand. */
  readonly hasCoordinatorAbility: boolean;
}

const botsRootOf = (homeRoot: string): string => join(homeRoot, '.orca', 'bots');

/** The folder is unsafe, incomplete or gone; any other error is a defect. */
const isUnusable = (error: unknown): boolean => (
  error instanceof ControlPlaneError || (error instanceof Error && 'syscall' in error)
);

/** Throws when a component of the path is a symlink. */
function exists(botHome: string, path: string): boolean {
  return lstatSync(containedPath(botHome, path), { throwIfNoEntry: false }) !== undefined;
}

function candidate(botsRoot: string, name: string): BotCandidate | undefined {
  const botHome = join(botsRoot, name);
  try {
    if (exists(botHome, BOT_MANIFEST_PATH)) return undefined;
    return { name, ...readOrcaBotIdentity(botHome), hasCoordinatorAbility: exists(botHome, COORDINATOR_ABILITY) };
  } catch (error) {
    // An install would refuse this folder too, so it is not offered.
    if (isUnusable(error)) return undefined;
    throw error;
  }
}

export function listInstallableBotHomes(homeRoot: string): readonly BotCandidate[] {
  const botsRoot = botsRootOf(homeRoot);
  let names: string[];
  try {
    assertNoSymlinkAncestors(botsRoot);
    names = readdirSync(botsRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && BOT_NAME_PATTERN.test(entry.name))
      .map((entry) => entry.name);
  } catch (error) {
    if (isUnusable(error)) return [];
    throw error;
  }
  return names.sort(compareCanonicalPaths).flatMap((name) => candidate(botsRoot, name) ?? []);
}

/**
 * Hashes of `paths` in a bot home, to compare before and after a question: a dry run only says that a file
 * differs, not that it changed again. Undefined when a file cannot be read.
 */
export function contentSnapshot(botHome: string, paths: readonly string[]): string | undefined {
  try {
    return JSON.stringify(paths.map((path) => {
      const bytes = readTarget(botHome, path);
      return [path, bytes && hashBytes(bytes)];
    }));
  } catch (error) {
    if (isUnusable(error)) return undefined;
    throw error;
  }
}

/** `contentSnapshot` of a listed Coordinator home; undefined too when it is not that Coordinator any more. */
export function coordinatorSnapshot(homeRoot: string, listed: BotCandidate, paths: readonly string[]): string | undefined {
  const now = candidate(botsRootOf(homeRoot), listed.name);
  if (now?.orcaBotId !== listed.orcaBotId || !now.hasCoordinatorAbility) return undefined;
  return contentSnapshot(join(botsRootOf(homeRoot), listed.name), paths);
}
