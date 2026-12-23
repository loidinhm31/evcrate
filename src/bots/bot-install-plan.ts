/** Plans a first install: full SOUL, replace files, seeds and the manifest. */
import { hashBytes } from '../filesystem/hashing.js';
import {
  exactWrite, localDate, readTarget, renderTemplateContent, sameBytes,
  type BotAction, type BotChangePlan, type BotWrite, type DriftItem
} from './bot-change-plan.js';
import { assertBotName, readOrcaBotIdentity, resolveProject, type ProjectInputs } from './bot-inputs.js';
import { hashBlocks } from './bot-managed-blocks.js';
import { BOT_MANIFEST_PATH, readBotManifest, serializeBotManifest, type BotProject, type ManagedFileRecord } from './bot-manifest.js';
import { memorySeedWrite } from './bot-memory-write.js';
import type { PlaceholderValues } from './bot-soul-renderer.js';
import type { LoadedBotTemplate } from './bot-template-loader.js';

const ORCA_PLACEHOLDER = /^# (.+)\n\nDescribe \1 here: [^\n]*$/u;

export interface InstallRequest {
  readonly name: string;
  readonly botHome: string;
  readonly template: LoadedBotTemplate;
  /** Null for a template whose bot belongs to no project. */
  readonly project: ProjectInputs | null;
  readonly now: () => number;
  readonly force: boolean;
}

export function placeholderValues(name: string, project: BotProject | null): PlaceholderValues {
  if (project === null) return { 'bot.name': name };
  return {
    'bot.name': name, 'project.id': project.id, 'project.name': project.name, 'project.root': project.root,
    'project.defaultBranch': project.defaultBranch, 'project.stack': project.stack
  };
}

function isOrcaPlaceholder(bytes: Uint8Array): boolean {
  return ORCA_PLACEHOLDER.test(new TextDecoder().decode(bytes).trimEnd());
}

export function planInstall(request: InstallRequest): BotChangePlan {
  const { name, botHome, template, force } = request;
  const { templateId, templateVersion } = template.definition;
  const head = { name: assertBotName(name), botHome, templateId, fromVersion: null, toVersion: templateVersion };
  const stop = (conflict: 'ALREADY_INSTALLED' | 'DRIFT_DETECTED', drift: readonly DriftItem[]): BotChangePlan =>
    ({ ...head, conflict, drift, actions: [], writes: [], deletes: [], manifestWrite: null });
  if (readBotManifest(botHome) !== null) return stop('ALREADY_INSTALLED', []);

  const identity = readOrcaBotIdentity(botHome);
  const project = request.project === null ? null : resolveProject(request.project);
  const content = renderTemplateContent(template, placeholderValues(name, project));
  const writes: BotWrite[] = [];
  const actions: BotAction[] = [];
  const drift: DriftItem[] = [];
  const managedFiles: Record<string, ManagedFileRecord> = {};
  const action = (path: string, current: Uint8Array | null, next: Uint8Array): void => {
    actions.push({ path, op: current === null ? 'create' : sameBytes(current, next) ? 'unchanged' : 'update' });
  };

  for (const [path, bytes] of content.files) {
    const current = readTarget(botHome, path);
    if (current !== null) drift.push({ bot: name, path, kind: 'modified' });
    managedFiles[path] = { mode: 'replace', sha256: hashBytes(bytes) };
    action(path, current, bytes);
    writes.push({ path, guarded: false, build: () => bytes });
  }
  if (content.soul) {
    const next = Buffer.from(content.soul.text, 'utf8');
    const current = readTarget(botHome, 'SOUL.md');
    if (current !== null && !isOrcaPlaceholder(current)) drift.push({ bot: name, path: 'SOUL.md', kind: 'modified' });
    managedFiles['SOUL.md'] = { mode: 'managed-blocks', blocks: hashBlocks(content.soul.blocks) };
    action('SOUL.md', current, next);
    writes.push(exactWrite('SOUL.md', current, next, true));
  }
  if (drift.length && !force) return stop('DRIFT_DETECTED', drift);

  const timestamp = request.now();
  const seed = memorySeedWrite({ botHome, seeds: content.seeds, applied: [], values: placeholderValues(name, project), localDate: localDate(timestamp) });
  if (content.seeds.length) actions.push({ path: 'MEMORY.md', op: seed.write ? 'append-seed' : 'unchanged' });
  if (seed.write) writes.push(seed.write);

  const installedAt = new Date(timestamp).toISOString();
  const manifest = serializeBotManifest({
    schemaVersion: 1, templateId, templateVersion, templateHash: template.templateHash, installedAt, updatedAt: installedAt,
    bot: { name, ...identity }, project, managedFiles, appliedMemorySeedIds: seed.appliedIds
  });
  return { ...head, drift, actions, writes, deletes: [], manifestWrite: exactWrite(BOT_MANIFEST_PATH, null, manifest, false) };
}
