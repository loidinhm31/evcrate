/** Strict marker grammar for managed blocks; bytes outside the markers are never changed. */
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { hashBytes } from '../filesystem/hashing.js';

export interface ManagedBlock {
  readonly id: string;
  /** Character offsets of the interior within the parsed text. */
  readonly start: number;
  readonly end: number;
  readonly interior: string;
}

const MARKER = /^<!-- evcrate:managed:(start|end) id="([a-z0-9][a-z0-9-]{0,63})" -->$/u;
const MARKER_ATTEMPT = /^\s*<!--.*evcrate:managed/u;

/** Fatal decoding, BOM kept: re-encoding the result yields the original bytes. */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new ControlPlaneError('VALIDATION_INVALID', 'file is not valid UTF-8');
  }
}

/** Every declared id exactly once, in declared order, not nested. Returns null when corrupted. */
export function parseManagedBlocks(text: string, declaredIds: readonly string[]): readonly ManagedBlock[] | null {
  const blocks: ManagedBlock[] = [];
  let open: { id: string; start: number } | null = null;
  for (let offset = 0; offset < text.length;) {
    const newline = text.indexOf('\n', offset);
    const lineEnd = newline < 0 ? text.length : newline;
    const line = text.slice(offset, lineEnd);
    const marker = MARKER.exec(line);
    if (!marker) {
      if (MARKER_ATTEMPT.test(line)) return null;
    } else if (marker[1] === 'start') {
      if (open || marker[2] !== declaredIds[blocks.length] || newline < 0) return null;
      open = { id: marker[2], start: newline + 1 };
    } else {
      if (!open || open.id !== marker[2]) return null;
      blocks.push({ id: open.id, start: open.start, end: offset, interior: text.slice(open.start, offset) });
      open = null;
    }
    offset = lineEnd + 1;
  }
  return !open && blocks.length === declaredIds.length ? blocks : null;
}

export function hashBlockInterior(interior: string): string {
  return hashBytes(Buffer.from(interior, 'utf8'));
}

export function hashBlocks(blocks: readonly ManagedBlock[]): Record<string, string> {
  return Object.fromEntries(blocks.map((block) => [block.id, hashBlockInterior(block.interior)]));
}

export interface ParsedSoul {
  readonly text: string;
  readonly blocks: readonly ManagedBlock[];
}

/** A block including both marker lines. */
function blockSpan(text: string, block: ManagedBlock): { readonly from: number; readonly to: number } {
  const newline = text.indexOf('\n', block.end);
  return { from: text.lastIndexOf('\n', block.start - 2) + 1, to: newline < 0 ? text.length : newline + 1 };
}

/**
 * Blocks in both keep their place with the new interior, blocks the template dropped are cut,
 * and new blocks are appended. The owner's block order is kept.
 */
export function mergeSoul(installed: ParsedSoul, next: ParsedSoul): string {
  const interiors = new Map(next.blocks.map((block) => [block.id, block.interior]));
  let result = '';
  let copied = 0;
  for (const block of installed.blocks) {
    const interior = interiors.get(block.id);
    const span = blockSpan(installed.text, block);
    result += installed.text.slice(copied, interior === undefined ? span.from : block.start) + (interior ?? '');
    copied = interior === undefined ? span.to : block.end;
  }
  result += installed.text.slice(copied);
  const present = new Set(installed.blocks.map((block) => block.id));
  for (const block of next.blocks) {
    if (present.has(block.id)) continue;
    const { from, to } = blockSpan(next.text, block);
    const chunk = next.text.slice(from, to);
    result += `${result === '' || result.endsWith('\n') ? '' : '\n'}\n${chunk}${chunk.endsWith('\n') ? '' : '\n'}`;
  }
  return result;
}
