/** `<state-home>/orca-bots.json` plus a scan of Orca bot homes. */
import { lstatSync, readdirSync, realpathSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { writeAtomicFile } from '../filesystem/atomic.js';
import { canonicalJsonBytes, compareCanonicalPaths, readBoundedFile } from '../filesystem/hashing.js';
import { parseJsonDocument } from '../protocol/json.js';
import { assertExactKeys } from '../protocol/validation.js';
import { readBotManifest, type BotManifest } from './bot-manifest.js';

export const BOT_REGISTRY_FILE = 'orca-bots.json';
const MAX_REGISTRY_BYTES = 256 * 1024;

export interface BotRegistryEntry { readonly name: string; readonly botHome: string; readonly templateId: string; }

export interface DiscoveredBot {
  readonly name: string;
  readonly botHome: string;
  readonly templateId: string | null;
  readonly manifest: BotManifest | null;
  /** Set when a manifest exists but cannot be trusted. */
  readonly manifestError?: ControlPlaneError;
  readonly source: 'registry' | 'scan' | 'both';
  readonly state: 'ok' | 'missing' | 'orphan';
}

function invalid(detail: string): never {
  throw new ControlPlaneError('VALIDATION_INVALID', detail);
}

function exists(path: string): boolean {
  try { lstatSync(path); return true; } catch { return false; }
}

export function readRegistry(stateRoot: string): readonly BotRegistryEntry[] {
  const path = join(stateRoot, BOT_REGISTRY_FILE);
  if (!exists(path)) return [];
  let value: unknown;
  try { value = parseJsonDocument(readBoundedFile(path, MAX_REGISTRY_BYTES), MAX_REGISTRY_BYTES); } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    invalid(`bot registry is not readable JSON: ${path}`);
  }
  assertExactKeys(value, ['schemaVersion', 'bots']);
  if (value.schemaVersion !== 1 || !Array.isArray(value.bots)) invalid('bot registry schema is invalid');
  return value.bots.map((entry: unknown) => {
    assertExactKeys(entry, ['name', 'botHome', 'templateId']);
    const { name, botHome, templateId } = entry;
    if (typeof name !== 'string' || typeof templateId !== 'string' || typeof botHome !== 'string' || !isAbsolute(botHome)) {
      invalid('bot registry entry is invalid');
    }
    return { name, botHome, templateId };
  });
}

/** Replaces entries for the same bot home. The caller holds `withLock(stateRoot, 'orca-bots')`. */
export function upsertRegistryEntries(stateRoot: string, entries: readonly BotRegistryEntry[]): void {
  const homes = new Set(entries.map((entry) => entry.botHome));
  const bots = [...readRegistry(stateRoot).filter((entry) => !homes.has(entry.botHome)), ...entries]
    .sort((left, right) => compareCanonicalPaths(left.name, right.name) || compareCanonicalPaths(left.botHome, right.botHome));
  writeAtomicFile(join(stateRoot, BOT_REGISTRY_FILE), canonicalJsonBytes({ schemaVersion: 1, bots }));
}

function identityOf(path: string): string {
  try { return realpathSync(path); } catch { return resolve(path); }
}

function scanBotHomes(homeRoot: string): readonly string[] {
  const root = join(homeRoot, '.orca', 'bots');
  let entries;
  try { entries = readdirSync(root, { withFileTypes: true }); } catch { return []; }
  return entries.filter((entry) => entry.isDirectory()).map((entry) => join(root, entry.name))
    .filter((botHome) => exists(join(botHome, '.evcrate', 'bot-manifest.json')));
}

function describe(botHome: string, source: DiscoveredBot['source'], entry?: BotRegistryEntry): DiscoveredBot {
  let manifest: BotManifest | null = null;
  let manifestError: ControlPlaneError | undefined;
  try { manifest = readBotManifest(botHome); } catch (error) {
    if (!(error instanceof ControlPlaneError)) throw error;
    manifestError = error;
  }
  const state = manifest === null ? 'missing' : manifest.bot.name !== basename(botHome) ? 'orphan' : 'ok';
  return {
    name: manifest?.bot.name ?? entry?.name ?? basename(botHome),
    botHome, templateId: manifest?.templateId ?? entry?.templateId ?? null,
    manifest, ...(manifestError ? { manifestError } : {}), source, state
  };
}

export function discoverBots(roots: { readonly homeRoot: string; readonly stateRoot: string }): readonly DiscoveredBot[] {
  const found = new Map<string, { botHome: string; entry?: BotRegistryEntry; scanned: boolean }>();
  for (const entry of readRegistry(roots.stateRoot)) {
    found.set(identityOf(entry.botHome), { botHome: entry.botHome, entry, scanned: false });
  }
  for (const botHome of scanBotHomes(roots.homeRoot)) {
    const key = identityOf(botHome);
    const known = found.get(key);
    if (known) known.scanned = true;
    else found.set(key, { botHome, scanned: true });
  }
  return [...found.values()]
    .map(({ botHome, entry, scanned }) => describe(botHome, entry ? (scanned ? 'both' : 'registry') : 'scan', entry))
    .sort((left, right) => compareCanonicalPaths(left.name, right.name) || compareCanonicalPaths(left.botHome, right.botHome));
}

/** Never returns an orphan (A9). A bot home that still has a manifest wins over a stale entry. */
export function resolveBotByName(bots: readonly DiscoveredBot[], name: string): DiscoveredBot {
  const named = bots.filter((bot) => bot.name === name);
  const usable = named.filter((bot) => bot.state !== 'orphan');
  const live = usable.filter((bot) => bot.state === 'ok' || bot.manifestError);
  const candidates = live.length ? live : usable;
  if (candidates.length === 1) return candidates[0];
  if (candidates.length > 1) invalid(`more than one bot home is named "${name}"`);
  return invalid(named.length ? `"${name}" matches only orphan copies` : `unknown bot "${name}"`);
}
