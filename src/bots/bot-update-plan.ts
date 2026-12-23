/** Plans a template update: drift and identity checks first, then tracked changes only. */
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { canonicalJsonBytes, hashBytes } from '../filesystem/hashing.js';
import {
  casConflict, exactWrite, localDate, readTarget, renderTemplateContent, sameBytes,
  type BotAction, type BotChangePlan, type BotWrite, type DriftItem, type TemplateContent
} from './bot-change-plan.js';
import { detectDrift, parseInstalledSoul } from './bot-drift.js';
import { readOrcaBotIdentity } from './bot-inputs.js';
import { placeholderValues } from './bot-install-plan.js';
import { hashBlocks, mergeSoul } from './bot-managed-blocks.js';
import {
  BOT_MANIFEST_PATH, parseBotManifest, readBotManifestBytes, serializeBotManifest,
  type BotManifest, type ManagedFileRecord
} from './bot-manifest.js';
import { memorySeedWrite } from './bot-memory-write.js';
import type { LoadedBotTemplate } from './bot-template-loader.js';

export interface UpdateRequest {
  readonly botHome: string;
  readonly template: LoadedBotTemplate;
  readonly now: () => number;
  readonly force: boolean;
}

interface SoulChange { readonly write: BotWrite | null; readonly op: BotAction['op']; }

/** An existing SOUL.md is only merged block by block; a whole render happens only when the file is gone. */
function planSoul(current: Uint8Array | null, soul: NonNullable<TemplateContent['soul']>, recorded: readonly string[]): SoulChange {
  if (current === null) {
    return { write: exactWrite('SOUL.md', null, Buffer.from(soul.text, 'utf8'), true), op: 'create' };
  }
  const installed = parseInstalledSoul(current, recorded);
  if (!installed) casConflict('SOUL.md');
  if (mergeSoul(installed, soul) === installed.text) return { write: null, op: 'unchanged' };
  const planned = JSON.stringify(hashBlocks(installed.blocks));
  const build = (latest: Uint8Array | null): Uint8Array => {
    const live = latest === null ? null : parseInstalledSoul(latest, recorded);
    if (!live || JSON.stringify(hashBlocks(live.blocks)) !== planned) casConflict('SOUL.md');
    return Buffer.from(mergeSoul(live, soul), 'utf8');
  };
  return { write: { path: 'SOUL.md', guarded: true, build }, op: 'update' };
}

/** `skills/<project>-*` belongs to the project, whatever the manifest says, unless the template ships that folder. */
function isProjectSkill(path: string, projectId: string | null, templatePaths: Iterable<string>): boolean {
  if (projectId === null) return false;
  const folder = path.split('/')[1];
  return folder.startsWith(`${projectId}-`) && ![...templatePaths].some((shipped) => shipped.split('/')[1] === folder);
}

export function planUpdate(request: UpdateRequest): BotChangePlan {
  const { botHome, template, force } = request;
  const manifestBytes = readBotManifestBytes(botHome);
  if (manifestBytes === null) throw new ControlPlaneError('VALIDATION_INVALID', `bot has no manifest: ${botHome}`);
  const manifest = parseBotManifest(manifestBytes);
  const { templateId, templateVersion } = template.definition;
  if (templateId !== manifest.templateId) throw new ControlPlaneError('VALIDATION_INVALID', 'template id differs from the installed one');
  const name = manifest.bot.name;
  const head = { name, botHome, templateId, fromVersion: manifest.templateVersion, toVersion: templateVersion };
  const stop = (conflict: 'IDENTITY_MISMATCH' | 'DRIFT_DETECTED', drift: readonly DriftItem[]): BotChangePlan =>
    ({ ...head, conflict, drift, actions: [], writes: [], deletes: [], manifestWrite: null });
  const identity = readOrcaBotIdentity(botHome);
  if (identity.orcaBotId !== manifest.bot.orcaBotId && !force) return stop('IDENTITY_MISMATCH', []);

  const values = placeholderValues(name, manifest.project);
  const content = renderTemplateContent(template, values);
  const drift = detectDrift(botHome, manifest);
  for (const [path, bytes] of content.files) {
    const current = Object.hasOwn(manifest.managedFiles, path) ? null : readTarget(botHome, path);
    if (current !== null && !sameBytes(current, bytes)) drift.push({ bot: name, path, kind: 'modified' });
  }
  const soulBytes = content.soul ? readTarget(botHome, 'SOUL.md') : null;
  const soulRecord = manifest.managedFiles['SOUL.md'];
  const recorded = soulRecord?.mode === 'managed-blocks' ? Object.keys(soulRecord.blocks) : [];
  // Without readable markers the owner's text cannot be told apart, so --force does not apply.
  const unreadable = soulBytes !== null && !parseInstalledSoul(soulBytes, recorded);
  if (unreadable && !drift.some((item) => item.path === 'SOUL.md')) {
    drift.push({ bot: name, path: 'SOUL.md', kind: 'markers-corrupted' });
  }
  if (drift.length && (!force || unreadable)) return stop('DRIFT_DETECTED', drift);

  const writes: BotWrite[] = [];
  const deletes: string[] = [];
  const actions: BotAction[] = [];
  const managedFiles: Record<string, ManagedFileRecord> = {};
  for (const [path, bytes] of content.files) {
    const current = readTarget(botHome, path);
    const unchanged = sameBytes(current, bytes);
    managedFiles[path] = { mode: 'replace', sha256: hashBytes(bytes) };
    actions.push({ path, op: current === null ? 'create' : unchanged ? 'unchanged' : 'update' });
    if (!unchanged) writes.push({ path, guarded: false, build: () => bytes });
  }
  // Prune only what a previous install tracked; project skills are never listed there.
  for (const [path, record] of Object.entries(manifest.managedFiles)) {
    if (record.mode !== 'replace' || content.files.has(path) || isProjectSkill(path, manifest.project?.id ?? null, content.files.keys())) continue;
    if (readTarget(botHome, path) === null) continue;
    deletes.push(path);
    actions.push({ path, op: 'delete' });
  }
  if (content.soul) {
    const soul = planSoul(soulBytes, content.soul, recorded);
    managedFiles['SOUL.md'] = { mode: 'managed-blocks', blocks: hashBlocks(content.soul.blocks) };
    actions.push({ path: 'SOUL.md', op: soul.op });
    if (soul.write) writes.push(soul.write);
  }
  const timestamp = request.now();
  const seed = memorySeedWrite({
    botHome, seeds: content.seeds, applied: manifest.appliedMemorySeedIds, values, localDate: localDate(timestamp)
  });
  if (content.seeds.length) actions.push({ path: 'MEMORY.md', op: seed.write ? 'append-seed' : 'unchanged' });
  if (seed.write) writes.push(seed.write);

  const next: BotManifest = {
    ...manifest, templateVersion, templateHash: template.templateHash, bot: { name, ...identity },
    managedFiles, appliedMemorySeedIds: seed.appliedIds
  };
  const changed = writes.length > 0 || deletes.length > 0 || !sameBytes(canonicalJsonBytes(next), canonicalJsonBytes(manifest));
  const manifestWrite = changed
    ? exactWrite(BOT_MANIFEST_PATH, manifestBytes, serializeBotManifest({ ...next, updatedAt: new Date(timestamp).toISOString() }), false)
    : null;
  return { ...head, drift, actions, writes, deletes, manifestWrite };
}
