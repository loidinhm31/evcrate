/** Seed write that re-plans from the latest `MEMORY.md`, since Orca and agents append to it. */
import { casConflict, readTarget, type BotWrite } from './bot-change-plan.js';
import { decodeText } from './bot-managed-blocks.js';
import { MEMORY_HEADER, memoryHeader, planSeedAppend, type MemorySeed } from './bot-memory-seed.js';
import type { PlaceholderValues } from './bot-soul-renderer.js';

export function memorySeedWrite(options: {
  readonly botHome: string;
  readonly seeds: readonly MemorySeed[];
  readonly applied: readonly string[];
  readonly values: PlaceholderValues;
  readonly localDate: string;
}): { readonly write: BotWrite | null; readonly appliedIds: readonly string[] } {
  const { botHome, ...inputs } = options;
  const plan = (bytes: Uint8Array | null) => planSeedAppend({ ...inputs, memoryText: bytes === null ? null : decodeText(bytes) });
  const planned = readTarget(botHome, 'MEMORY.md');
  const first = plan(planned);
  const appliedIds = [...options.applied, ...first.newlyApplied, ...first.skipped];
  if (first.nextText === null) return { write: null, appliedIds };
  const anchor = memoryHeader(planned === null ? MEMORY_HEADER : decodeText(planned));
  const build = (current: Uint8Array | null): Uint8Array | null => {
    if (current === null ? planned !== null : memoryHeader(decodeText(current)) !== anchor) casConflict('MEMORY.md');
    const { nextText } = plan(current);
    return nextText === null ? null : Buffer.from(nextText, 'utf8');
  };
  return { write: { path: 'MEMORY.md', guarded: true, build }, appliedIds };
}
