/** Append-only seeding of `MEMORY.md`: newest first, each seed id once, nothing rewritten. */
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { renderSoulTemplate, type PlaceholderValues } from './bot-soul-renderer.js';

export const BOT_MEMORY_INDEX_LINE_CAP = 200;
export const MEMORY_HEADER = '# Memory\n\nOne line per fact, newest first. Longer notes go in memory/<topic>.md.\n';

const SEED_LINE = /^- \[seed:([a-z0-9][a-z0-9-]{0,63})\] (\S.*?)\s*$/u;

export interface MemorySeed { readonly id: string; readonly text: string; }

export interface SeedPlan {
  /** New file content, or null when `MEMORY.md` needs no write. */
  readonly nextText: string | null;
  readonly newlyApplied: readonly string[];
  /** Seeds whose text is already present: recorded as applied without a write. */
  readonly skipped: readonly string[];
}

function invalid(detail: string): never {
  throw new ControlPlaneError('VALIDATION_INVALID', detail);
}

export function parseMemorySeed(text: string): readonly MemorySeed[] {
  const seeds: MemorySeed[] = [];
  for (const line of text.split(/\r?\n/u)) {
    if (!line.startsWith('- [seed:')) continue;
    const match = SEED_LINE.exec(line);
    if (!match) invalid(`malformed seed line: ${line}`);
    if (seeds.some((seed) => seed.id === match[1])) invalid(`duplicate seed id: ${match[1]}`);
    seeds.push({ id: match[1], text: match[2] });
  }
  return seeds;
}

function firstBullet(text: string): number {
  return text.startsWith('- ') ? 0 : text.indexOf('\n- ') < 0 ? -1 : text.indexOf('\n- ') + 1;
}

/** The text above the first bullet; a change to it means the insert anchor changed shape. */
export function memoryHeader(text: string): string {
  const bullet = firstBullet(text);
  return (bullet < 0 ? text : text.slice(0, bullet)).trimEnd();
}

export function planSeedAppend(options: {
  readonly memoryText: string | null;
  readonly seeds: readonly MemorySeed[];
  readonly applied: readonly string[];
  readonly values: PlaceholderValues;
  readonly localDate: string;
}): SeedPlan {
  const { memoryText, seeds, applied, values, localDate } = options;
  const existing = memoryText?.split(/\r?\n/u) ?? [];
  const newlyApplied: string[] = [];
  const skipped: string[] = [];
  let added = '';
  for (const seed of seeds) {
    if (applied.includes(seed.id)) continue;
    const text = renderSoulTemplate(seed.text, values);
    if (existing.some((line) => line.includes(text))) { skipped.push(seed.id); continue; }
    newlyApplied.push(seed.id);
    added += `- ${localDate} ${text}\n`;
  }
  if (added === '') return { nextText: null, newlyApplied, skipped };
  const base = memoryText ?? MEMORY_HEADER;
  const bullet = firstBullet(base);
  const nextText = bullet < 0
    ? `${base}${base === '' || base.endsWith('\n') ? '' : '\n'}${added}`
    : base.slice(0, bullet) + added + base.slice(bullet);
  const lines = nextText.split('\n').length - (nextText.endsWith('\n') ? 1 : 0);
  if (lines > BOT_MEMORY_INDEX_LINE_CAP) {
    invalid(`MEMORY.md would reach ${lines} lines, over the ${BOT_MEMORY_INDEX_LINE_CAP}-line cap; retire old facts first`);
  }
  return { nextText, newlyApplied, skipped };
}
