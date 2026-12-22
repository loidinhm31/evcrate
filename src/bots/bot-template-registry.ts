/** Built-in bot templates and `--template-dir` resolution. */
import { join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { assertNoSymlinkAncestors, assertRealDirectory } from '../filesystem/paths.js';
import { loadBotTemplate, type LoadedBotTemplate } from './bot-template-loader.js';

export const BOT_TEMPLATE_DIRECTORIES: Readonly<Record<string, string>> = Object.freeze({
  'orca-project-bot': 'bots/orca/project-bot'
});
const UNBUNDLED_TEMPLATES: readonly string[] = ['orca-coordinator'];

export interface BotTemplateSelection {
  readonly templateId: string;
  readonly packageRoot: string;
  readonly templateDir?: string;
}

export function loadRegisteredTemplate(selection: BotTemplateSelection): LoadedBotTemplate {
  const { templateId, packageRoot, templateDir } = selection;
  if (!Object.hasOwn(BOT_TEMPLATE_DIRECTORIES, templateId)) {
    throw new ControlPlaneError('CAPABILITY_UNSUPPORTED',
      UNBUNDLED_TEMPLATES.includes(templateId) ? 'template not bundled' : 'unknown bot template');
  }
  const root = templateDir === undefined
    ? join(packageRoot, BOT_TEMPLATE_DIRECTORIES[templateId]) : resolve(templateDir);
  assertNoSymlinkAncestors(root);
  assertRealDirectory(root);
  const template = loadBotTemplate(root);
  if (template.definition.templateId !== templateId) {
    throw new ControlPlaneError('VALIDATION_INVALID', `template directory holds "${template.definition.templateId}", not "${templateId}"`);
  }
  return template;
}
