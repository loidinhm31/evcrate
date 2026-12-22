#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MAX_INPUT_BYTES = 8 * 1024 * 1024;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

export function parseSonarChangelog(text) {
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error('Invalid JSON input.');
  }
  if (!isObject(payload)) throw new Error('Unsupported changelog response: expected an object.');
  if (Object.hasOwn(payload, 'errors')) {
    if (!Array.isArray(payload.errors)) throw new Error('Unsupported API errors: expected an array.');
    if (payload.errors.length > 0) throw new Error('Sonar API returned errors.');
  }
  if (!Array.isArray(payload.changelog)) throw new Error('Unsupported changelog response: expected a changelog array.');

  let diffCount = 0;
  const changelog = payload.changelog.map((entry, entryIndex) => {
    if (!isObject(entry)) throw new Error(`Unsupported changelog entry at index ${entryIndex}: expected an object.`);
    if (!Array.isArray(entry.diffs)) throw new Error(`Unsupported diffs at entry ${entryIndex}: expected an array.`);

    const metadata = Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'diffs'));
    const diffs = entry.diffs.map((diff, diffIndex) => {
      if (!isObject(diff)) throw new Error(`Unsupported diff at entry ${entryIndex}, index ${diffIndex}: expected an object.`);
      if (typeof diff.key !== 'string' || !diff.key.trim()) {
        throw new Error(`Unsupported diff at entry ${entryIndex}, index ${diffIndex}: nonempty key required.`);
      }
      diffCount += 1;
      return {
        diffIndex,
        fields: diff,
        fieldPresence: {
          oldValue: Object.hasOwn(diff, 'oldValue'),
          newValue: Object.hasOwn(diff, 'newValue'),
        },
      };
    });
    return { entryIndex, metadata, diffs };
  });

  return { entryCount: changelog.length, diffCount, changelog };
}

async function readInput() {
  const chunks = [];
  let byteCount = 0;
  for await (const chunk of process.stdin) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    byteCount += buffer.length;
    if (byteCount > MAX_INPUT_BYTES) throw new Error('Input exceeds the 8 MiB limit.');
    chunks.push(buffer);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, byteCount));
  } catch {
    throw new Error('Input must be valid UTF-8.');
  }
}

function directlyInvoked() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') {
    process.stdout.write('Usage: node parse-sonar-changelog.mjs < response.json\nReads one Sonar changelog response from stdin and writes normalized JSON to stdout.\n');
    return;
  }
  if (args.length > 0) throw new Error('This helper accepts stdin only; use --help for usage.');
  const result = parseSonarChangelog(await readInput());
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (directlyInvoked()) main().catch((error) => {
  process.stderr.write(`parse-sonar-changelog: ${error.message}\n`);
  process.exitCode = 1;
});