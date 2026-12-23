/** Exact-text placeholder rendering for `SOUL.template.md` and seed lines. No expressions. */
import { ControlPlaneError } from '../errors/control-plane-error.js';

export const PLACEHOLDER_NAMES = Object.freeze([
  'bot.name', 'project.id', 'project.name', 'project.root', 'project.defaultBranch', 'project.stack'
] as const);
type PlaceholderName = typeof PLACEHOLDER_NAMES[number];
/** The `project.*` values are absent for a bot that belongs to no project. */
export type PlaceholderValues = Readonly<{ 'bot.name': string } & Partial<Record<PlaceholderName, string>>>;

const PURPOSE_MAX_CHARS = 200;
const UNSAFE_VALUE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]|<!--|-->|\{\{|\}\}/u;

function invalid(detail: string): never {
  throw new ControlPlaneError('VALIDATION_INVALID', detail);
}

/** A value lands inside SOUL.md and the manifest: one trimmed line, no markers, no placeholders. */
export function assertPlaceholderValue(value: unknown, field: string, maxChars = 4096): string {
  if (typeof value !== 'string' || value === '' || value.trim() !== value) invalid(`${field} must be a non-empty trimmed line`);
  if (UNSAFE_VALUE.test(value)) invalid(`${field} holds a line break, control character or template marker`);
  if ([...value].length > maxChars) invalid(`${field} is over ${maxChars} characters`);
  return value;
}

export function renderSoulTemplate(text: string, values: PlaceholderValues): string {
  let rendered = text;
  for (const name of PLACEHOLDER_NAMES) {
    const value = values[name];
    if (value !== undefined) rendered = rendered.split(`{{${name}}}`).join(value);
    else if (rendered.includes(`{{${name}}}`)) invalid(`template needs a project for {{${name}}}`);
  }
  if (rendered.includes('{{')) invalid('template holds an unknown placeholder');
  return rendered;
}

/** First non-heading, non-empty paragraph: Orca shows it as the bot's purpose. */
export function extractPurposeSentence(text: string): string {
  const paragraph: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '' || /^#{1,6}\s/u.test(trimmed)) {
      if (paragraph.length) break;
      continue;
    }
    paragraph.push(trimmed);
  }
  const purpose = paragraph.join(' ');
  if (purpose === '' || purpose.includes('<!--') || [...purpose].length > PURPOSE_MAX_CHARS) {
    invalid(`purpose sentence must be 1-${PURPOSE_MAX_CHARS} characters without comments`);
  }
  return purpose;
}
