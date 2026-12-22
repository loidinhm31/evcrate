import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const USAGE = `Usage: node parse-snyk-json.mjs <json-file|-> [options]

Options:
  --offset <n>       First finding to emit (default: 0)
  --limit <n>        Maximum findings to emit (default: all)
  --include-raw      Include each original finding object
  --output <path>    Write the projection to a new file instead of stdout
  --help             Show this help`;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asArray(value) {
  if (value === null || value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function firstDefined(...values) {
  return values.find(value => value !== undefined && value !== null) ?? null;
}

function getFindingCollection(source) {
  if (Array.isArray(source?.vulnerabilities)) {
    return { field: 'vulnerabilities', records: source.vulnerabilities };
  }
  if (Array.isArray(source?.issues)) {
    return { field: 'issues', records: source.issues };
  }
  return { field: null, records: [] };
}

function getProjectEntries(document) {
  if (Array.isArray(document)) {
    return document.map((project, index) => ({ project, sourcePointer: `/${index}` }));
  }

  const projectList = Array.isArray(document.projects) ? document.projects : [];
  const entries = projectList.map((project, index) => ({
    project,
    sourcePointer: `/projects/${index}`
  }));

  if (entries.length === 0 || getFindingCollection(document).records.length > 0) {
    entries.unshift({ project: document, sourcePointer: '' });
  }

  return entries;
}

function projectMetadata(project) {
  return {
    projectName: firstDefined(project.projectName, project.name, project.id),
    targetFile: firstDefined(
      project.displayTargetFile,
      project.targetFile,
      project.target,
      project.file,
      project.path
    ),
    packageManager: firstDefined(project.packageManager, project.packageManagerName)
  };
}

function projectSummary(project, projectIndex, sourcePointer, collection) {
  const errors = [
    ...asArray(project.errors),
    ...(project.error === null || project.error === undefined ? [] : [project.error])
  ];

  return {
    projectIndex,
    sourcePointer: sourcePointer || '/',
    ...projectMetadata(project),
    findingCollection: collection.field,
    findingCount: collection.records.length,
    errors
  };
}

function findingProjection(finding, project, projectIndex, projectPointer, collection, findingIndex, includeRaw) {
  const issueData = isRecord(finding.issueData) ? finding.issueData : {};
  const sourcePointer = `${projectPointer}/${collection.field}/${findingIndex}`;
  const from = firstDefined(finding.from, finding.paths, issueData.from, issueData.paths);

  const projection = {
    projectIndex,
    ...projectMetadata(project),
    sourcePointer,
    findingIndex,
    id: firstDefined(finding.id, issueData.id, issueData.key),
    title: firstDefined(finding.title, issueData.title),
    identifiers: firstDefined(finding.identifiers, issueData.identifiers),
    packageName: firstDefined(
      finding.packageName,
      finding.moduleName,
      finding.name,
      finding.pkgName,
      issueData.packageName,
      issueData.pkgName
    ),
    version: firstDefined(finding.version, finding.pkgVersion, issueData.version),
    severity: firstDefined(finding.severity, issueData.severity),
    fixedIn: firstDefined(
      finding.fixedIn,
      finding.fixedInVersion,
      finding.fixedVersions,
      issueData.fixedIn,
      issueData.fixedInVersion
    ),
    from,
    rawPropertyNames: Object.keys(finding)
  };

  if (includeRaw) projection.raw = finding;
  return projection;
}

export function parseSnykDocument(document, options = {}) {
  if (!isRecord(document) && !Array.isArray(document)) {
    throw new TypeError('Snyk JSON root must be an object or array.');
  }

  const offset = options.offset ?? 0;
  const limit = options.limit ?? null;
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new RangeError('--offset must be a non-negative integer.');
  }
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new RangeError('--limit must be a positive integer.');
  }

  const entries = getProjectEntries(document);
  const projects = [];
  const allFindings = [];

  entries.forEach(({ project, sourcePointer }, projectIndex) => {
    if (!isRecord(project)) {
      throw new TypeError(`Project at ${sourcePointer || '/'} must be an object.`);
    }

    const collection = getFindingCollection(project);
    projects.push(projectSummary(project, projectIndex, sourcePointer, collection));
    collection.records.forEach((finding, findingIndex) => {
      if (!isRecord(finding)) {
        throw new TypeError(`Finding at ${sourcePointer}/${collection.field}/${findingIndex} must be an object.`);
      }
      allFindings.push(findingProjection(
        finding,
        project,
        projectIndex,
        sourcePointer,
        collection,
        findingIndex,
        options.includeRaw === true
      ));
    });
  });

  const page = allFindings.slice(offset, limit === null ? undefined : offset + limit);
  const rootPropertyNames = isRecord(document) ? Object.keys(document) : [];
  const rootErrors = isRecord(document)
    ? [...asArray(document.errors), ...(document.error == null ? [] : [document.error])]
    : [];

  return {
    schemaVersion: 1,
    rootPropertyNames,
    projectCount: projects.length,
    findingCount: allFindings.length,
    page: {
      offset,
      limit,
      returned: page.length,
      hasMore: offset + page.length < allFindings.length
    },
    rootErrors,
    projects,
    findings: page
  };
}

export function parseSnykJson(text, options = {}) {
  let document;
  try {
    document = JSON.parse(text);
  } catch (error) {
    throw new SyntaxError(`Invalid Snyk JSON: ${error.message}`);
  }
  return parseSnykDocument(document, options);
}

function parseIntegerOption(option, value) {
  if (!/^\d+$/.test(value)) throw new Error(`${option} must be an integer.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new Error(`${option} is outside the safe integer range.`);
  return parsed;
}

function parseArguments(args) {
  const options = { offset: 0, limit: null, includeRaw: false, output: null };
  let input = null;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--include-raw') {
      options.includeRaw = true;
    } else if (argument === '--offset' || argument === '--limit' || argument === '--output') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`${argument} requires a value.`);
      index += 1;
      if (argument === '--offset') options.offset = parseIntegerOption(argument, value);
      if (argument === '--limit') options.limit = parseIntegerOption(argument, value);
      if (argument === '--output') options.output = value;
    } else if (argument === '--help' || argument === '-h') {
      return { help: true };
    } else if (argument.startsWith('-') && argument !== '-') {
      throw new Error(`Unknown option: ${argument}`);
    } else if (input === null) {
      input = argument;
    } else {
      throw new Error('Provide exactly one input JSON path or `-` for stdin.');
    }
  }

  if (input === null) throw new Error('An input JSON path or `-` for stdin is required.');
  return { input, options };
}

function main() {
  try {
    const parsedArguments = parseArguments(process.argv.slice(2));
    if (parsedArguments.help) {
      process.stdout.write(`${USAGE}\n`);
      return;
    }

    const { input, options } = parsedArguments;
    const inputPath = input === '-' ? null : path.resolve(input);
    const outputPath = options.output === null ? null : path.resolve(options.output);
    if (inputPath !== null && outputPath === inputPath) {
      throw new Error('Output path must not overwrite the source JSON file.');
    }

    const jsonText = inputPath === null
      ? fs.readFileSync(0, 'utf8')
      : fs.readFileSync(inputPath, 'utf8');
    const projection = parseSnykJson(jsonText, options);
    const output = `${JSON.stringify(projection, null, 2)}\n`;

    if (outputPath === null) {
      process.stdout.write(output);
    } else {
      fs.writeFileSync(outputPath, output, { flag: 'wx' });
    }
  } catch (error) {
    process.stderr.write(`parse-snyk-json: ${error.message}\n${USAGE}\n`);
    process.exitCode = 1;
  }
}

// Compare real paths so that running through a symlinked install still runs main().
function directlyInvoked() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (directlyInvoked()) {
  main();
}
