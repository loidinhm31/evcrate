/** Built-in bot templates and `--template-dir` resolution. */
import { join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { assertNoSymlinkAncestors, assertRealDirectory } from '../filesystem/paths.js';
import { loadBotTemplate, type LoadedBotTemplate } from './bot-template-loader.js';

interface RegisteredTemplate {
  readonly directory: string;
  /** Whether a bot of this template serves one project. */
  readonly needsProject: boolean;
}

const BOT_TEMPLATES: Readonly<Record<string, RegisteredTemplate>> = Object.freeze({
  'orca-project-bot': { directory: 'bots/orca/project-bot', needsProject: true },
  'orca-coordinator': { directory: 'bots/orca/coordinator', needsProject: false }
});

export interface BotTemplateSelection {
  readonly templateId: string;
  readonly packageRoot: string;
  readonly templateDir?: string;
}

/** True for an unknown id, so that it keeps the project options until loading the template rejects it. */
export function templateNeedsProject(templateId: string): boolean {
  return !Object.hasOwn(BOT_TEMPLATES, templateId) || BOT_TEMPLATES[templateId].needsProject;
}

export function loadRegisteredTemplate(selection: BotTemplateSelection): LoadedBotTemplate {
  const { templateId, packageRoot, templateDir } = selection;
  if (!Object.hasOwn(BOT_TEMPLATES, templateId)) {
    throw new ControlPlaneError('CAPABILITY_UNSUPPORTED', 'unknown bot template');
  }
  const root = templateDir === undefined
    ? join(packageRoot, BOT_TEMPLATES[templateId].directory) : resolve(templateDir);
  assertNoSymlinkAncestors(root);
  assertRealDirectory(root);
  const template = loadBotTemplate(root);
  if (template.definition.templateId !== templateId) {
    throw new ControlPlaneError('VALIDATION_INVALID', `template directory holds "${template.definition.templateId}", not "${templateId}"`);
  }
  return template;
}
