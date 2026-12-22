/** Compares managed content on disk with the hashes recorded in the manifest. */
import { hashBytes } from '../filesystem/hashing.js';
import { readTarget, type DriftItem } from './bot-change-plan.js';
import { decodeText, hashBlockInterior, parseManagedBlocks, type ManagedBlock } from './bot-managed-blocks.js';
import type { BotManifest } from './bot-manifest.js';

/** Null when the markers are broken or the file cannot be decoded. */
export function parseSoulBytes(bytes: Uint8Array, ids: readonly string[]): { text: string; blocks: readonly ManagedBlock[] } | null {
  let text: string;
  try { text = decodeText(bytes); } catch { return null; }
  const blocks = parseManagedBlocks(text, ids);
  return blocks ? { text, blocks } : null;
}

/**
 * Parses an installed SOUL.md with the recorded block ids in the order the file holds them,
 * so an owner or a new template version changing the order is not corruption.
 */
export function parseInstalledSoul(bytes: Uint8Array, ids: readonly string[]): { text: string; blocks: readonly ManagedBlock[] } | null {
  // Whole lines only: notes may quote a marker mid-sentence.
  const lines = new TextDecoder().decode(bytes).split('\n');
  const position = (id: string): number => lines.indexOf(`<!-- evcrate:managed:start id="${id}" -->`);
  return parseSoulBytes(bytes, [...ids].sort((left, right) => position(left) - position(right)));
}

export function detectDrift(botHome: string, manifest: BotManifest): DriftItem[] {
  const bot = manifest.bot.name;
  const drift: DriftItem[] = [];
  for (const [path, record] of Object.entries(manifest.managedFiles)) {
    const current = readTarget(botHome, path);
    if (current === null) { drift.push({ bot, path, kind: 'missing' }); continue; }
    if (record.mode === 'replace') {
      if (hashBytes(current) !== record.sha256) drift.push({ bot, path, kind: 'modified' });
      continue;
    }
    const parsed = parseInstalledSoul(current, Object.keys(record.blocks));
    if (!parsed) { drift.push({ bot, path, kind: 'markers-corrupted' }); continue; }
    for (const block of parsed.blocks) {
      if (hashBlockInterior(block.interior) !== record.blocks[block.id]) drift.push({ bot, path: `${path}#${block.id}`, kind: 'modified' });
    }
  }
  return drift;
}
