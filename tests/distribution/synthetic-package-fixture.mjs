import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PERSISTED_TARGETS, canonicalJsonBytes, hashFile, treeHash
} from '../../dist/index.js';

export const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

const DEFAULT_BINDINGS = Object.freeze({
  claude: { outputRoots: ['.claude'], projectDocs: [] },
  codex: { outputRoots: ['.codex', '.agents/skills'], projectDocs: ['AGENTS.md'] },
  antigravity: { outputRoots: ['.antigravity'], projectDocs: ['.agents/hooks.json', '.agents/rules/evcrate-antigravity.md'] },
  pi: { outputRoots: ['.pi'], projectDocs: [] },
  omp: { outputRoots: ['.omp'], projectDocs: [] },
  copilot: { outputRoots: ['.copilot'], projectDocs: ['.github/copilot-instructions.md'] },
  vscode: { outputRoots: ['.evcrate-vscode'], projectDocs: [] }
});

function writeUtf8(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  writeFileSync(filePath, content, 'utf8');
}

function readRealHomePolicy() {
  const manifest = JSON.parse(readFileSync(join(repoRoot, '.evcrate', 'build-manifest.json'), 'utf8'));
  return manifest.home_policy;
}

function seedTargetMetadata(packageDir) {
  const targetsDir = join(packageDir, '.evcrate', 'targets');
  mkdirSync(targetsDir, { recursive: true });
  cpSync(join(repoRoot, '.evcrate', 'targets', 'manifest.json'), join(targetsDir, 'manifest.json'));
  for (const target of PERSISTED_TARGETS) {
    const destDir = join(targetsDir, target);
    mkdirSync(destDir, { recursive: true });
    const raw = JSON.parse(readFileSync(join(repoRoot, '.evcrate', 'targets', target, 'manifest.json'), 'utf8'));
    // Synthetic consumer fixture has no authoring overlay/patches or VSIX files.
    writeUtf8(join(destDir, 'manifest.json'), JSON.stringify({
      ...raw,
      owned_paths: [],
      patches: [],
      overlay_root: null
    }, null, 2) + '\n');
  }
}

function localOutDir(sourceRoot, logicalRoot) {
  return join(sourceRoot, logicalRoot === '.claude' ? '.claude-projection' : logicalRoot);
}

function placeholderFileForTarget(sourceRoot, target, variant = 'v1') {
  const marker = `synthetic-${target}-${variant}\n`;
  switch (target) {
    case 'claude':
      writeUtf8(join(localOutDir(sourceRoot, '.claude'), 'skills', 'research', 'SKILL.md'), `# Claude skill ${marker}`);
      writeUtf8(join(localOutDir(sourceRoot, '.claude'), 'commands', 'evc-cmd-code.md'), `# evc-cmd-code ${marker}`);
      writeUtf8(join(localOutDir(sourceRoot, '.claude'), 'rules', 'AGENTS.md'), `# Rules ${marker}`);
      break;
    case 'codex':
      writeUtf8(join(sourceRoot, '.codex', 'config.toml'), 'command = ".codex/bin/run-mcp-package.sh"\n');
      writeUtf8(join(sourceRoot, '.codex', 'AGENTS.md'), `# Codex HOME AGENTS ${marker}`);
      writeUtf8(join(sourceRoot, '.agents', 'skills', 'evc-cmd-code', 'SKILL.md'), `# Codex cmd ${marker}`);
      writeUtf8(join(sourceRoot, '.agents', 'skills', 'research', 'SKILL.md'), `# Codex skill ${marker}`);
      writeUtf8(join(sourceRoot, 'AGENTS.md'), `# AGENTS ${marker}`);
      break;
    case 'antigravity':
      writeUtf8(join(sourceRoot, '.antigravity', 'AGENTS.md'), `# Antigravity ${marker}`);
      writeUtf8(join(sourceRoot, '.agents', 'hooks.json'), JSON.stringify({ hooks: {}, version: variant }) + '\n');
      writeUtf8(
        join(sourceRoot, '.agents', 'rules', 'evcrate-antigravity.md'),
        `---\ntrigger: always_on\n---\n\nSee ../../.antigravity/AGENTS.md (${variant})\n`
      );
      break;
    case 'pi':
      writeUtf8(
        join(sourceRoot, '.pi', 'agent', 'evcrate', 'managed-settings.json'),
        JSON.stringify({
          packages: [
            'npm:pi-subagents@0.44.0',
            'npm:@juicesharp/rpiv-ask-user-question@2.4.0',
            'npm:@juicesharp/rpiv-todo@2.4.0'
          ],
          schema: 'evcrate-pi-managed-settings-v1'
        }) + '\n'
      );
      writeUtf8(join(sourceRoot, '.pi', 'agent', 'skills', 'research', 'SKILL.md'), `# Pi skill ${marker}`);
      break;
    case 'omp':
      // omp-agent-prefix maps .omp/<rel> -> .omp/agent/<rel> on HOME scope.
      writeUtf8(join(sourceRoot, '.omp', '.evcrate.json'), JSON.stringify({ version: variant }) + '\n');
      writeUtf8(join(sourceRoot, '.omp', 'evcrate', 'commands', 'evc-cmd-code.md'), `# evc-cmd-code ${marker}`);
      writeUtf8(join(sourceRoot, '.omp', 'skills', 'research', 'SKILL.md'), `# OMP skill ${marker}`);
      break;
    case 'copilot':
      writeUtf8(
        join(sourceRoot, '.copilot', 'evcrate', 'managed-settings.json'),
        JSON.stringify({
          includeCoAuthoredBy: true,
          effortLevel: 'medium',
          statusLine: {
            type: 'command',
            command: "node -e \"const path=require('node:path');const root=process.env.COPILOT_PROJECT_DIR||process.cwd();const statusline=path.resolve(root,'.copilot','evcrate','statusline.cjs');require(statusline);\""
          }
        }) + '\n'
      );
      writeUtf8(join(sourceRoot, '.copilot', 'skills', 'research', 'SKILL.md'), `# Copilot skill ${marker}`);
      writeUtf8(join(sourceRoot, '.github', 'copilot-instructions.md'), `# Copilot instructions ${marker}`);
      break;
    case 'vscode':
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'plugin.json'), JSON.stringify({ name: 'evcrate', version: variant }) + '\n');
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'evcrate', 'scripts', 'vscode-session-context.cjs'), '#!/usr/bin/env node\nconsole.log("{}");\n');
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'evcrate', 'scripts', 'set-active-plan.cjs'), '#!/usr/bin/env node\n');
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'evcrate', 'examples', 'vscode-settings.example.json'), '{}\n');
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'evcrate', 'examples', 'activation-guide.md'), `# Guide ${marker}`);
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'evcrate', 'examples', 'mcp-servers.example.json'), '{}\n');
      writeUtf8(join(sourceRoot, '.evcrate-vscode', 'skills', 'research', 'SKILL.md'), `# VSCode skill ${marker}`);
      break;
  }
}

function addTargetFiles(sourceRoot, target, count, variant, filePrefix) {
  const dirByTarget = {
    claude: join('.claude-projection', 'skills'),
    codex: join('.codex', 'generated'),
    antigravity: join('.antigravity', 'skills'),
    pi: join('.pi', 'agent', 'skills'),
    omp: join('.omp', 'skills'),
    copilot: join('.copilot', 'skills'),
    vscode: join('.evcrate-vscode', 'skills')
  };
  const baseRel = dirByTarget[target];
  // First 3 slots give deterministic update/create/delete semantics across v1 <-> v2.
  const baseDir = join(sourceRoot, baseRel);
  for (let i = 0; i < count; i += 1) {
    if (i === 0) {
      writeUtf8(join(baseDir, 'research', 'SKILL.md'), `# ${target} research ${variant}\n`);
    } else if (i === 1 && variant === 'v1') {
      writeUtf8(join(baseDir, 'research', 'kill-removed.md'), `only in v1 for ${target}\n`);
    } else if (i === 1 && variant === 'v2') {
      writeUtf8(join(baseDir, 'research', 'kill-added', 'new.md'), `only in v2 for ${target}\n`);
    } else {
      const bucket = String(Math.floor(i / 250)).padStart(2, '0');
      const name = `${filePrefix}-${String(i).padStart(5, '0')}.md`;
      writeUtf8(join(baseDir, `b-${bucket}`, name), `# ${target} ${i} ${variant}\n`);
    }
  }
}

function countFilesInDir(dir) {
  if (!existsSync(dir)) return 0;
  let total = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) total += 1;
    }
  }
  return total;
}

/**
 * Generates a valid schema-v3 synthetic package containing ALL 7 real PERSISTED_TARGETS.
 * - Active targets receive `filesPerTarget` generated files.
 * - Inactive targets receive minimal placeholder files (satisfying assertAggregateBuild).
 * - `pi` and `copilot` always include valid sharedJson fragments.
 * - Zero `cpSync` of the 102 MiB `.evcrate/source` tree.
 */
export function createSyntheticPackage({
  root,
  activeTargets = PERSISTED_TARGETS,
  filesPerTarget = 6,
  variant = 'v1',
  filePrefix = 'item',
  minimalInactive = true,
  extraFiles = {}
} = {}) {
  const packageDir = root ?? mkdtempSync(join(tmpdir(), 'evc-synth-pkg-'));
  const ownsRoot = root === undefined;
  mkdirSync(packageDir, { recursive: true, mode: 0o700 });
  seedTargetMetadata(packageDir);

  const sourceRoot = join(packageDir, '.evcrate', 'source');
  mkdirSync(sourceRoot, { recursive: true, mode: 0o700 });
  // Target registry validates that the 5 canonical resource roots exist under .evcrate/source/.claude.
  for (const kindDir of ['agents', 'commands', 'hooks', 'skills', 'workflows']) {
    mkdirSync(join(sourceRoot, '.claude', kindDir), { recursive: true, mode: 0o700 });
  }
  const activeSet = new Set(activeTargets);

  for (const target of PERSISTED_TARGETS) {
    if (activeSet.has(target)) {
      placeholderFileForTarget(sourceRoot, target, variant);
      if (filesPerTarget > 0) {
        addTargetFiles(sourceRoot, target, filesPerTarget, variant, filePrefix);
      }
    } else if (minimalInactive) {
      placeholderFileForTarget(sourceRoot, target, 'v1');
    } else {
      placeholderFileForTarget(sourceRoot, target, variant);
    }
  }

  for (const [relPath, content] of Object.entries(extraFiles)) {
    writeUtf8(join(sourceRoot, relPath), content);
  }

  const outputHashes = {};
  const owners = {};
  let totalFiles = 0;
  for (const target of PERSISTED_TARGETS) {
    const spec = DEFAULT_BINDINGS[target];
    for (const rootRel of spec.outputRoots) {
      const full = localOutDir(sourceRoot, rootRel);
      outputHashes[rootRel] = treeHash(full);
      owners[rootRel] = target;
      totalFiles += countFilesInDir(full);
    }
    for (const docRel of spec.projectDocs) {
      const full = join(sourceRoot, docRel);
      outputHashes[docRel] = hashFile(full);
      owners[docRel] = target;
      totalFiles += 1;
    }
  }

  const homePolicy = readRealHomePolicy();
  const manifest = {
    schema_version: 3,
    validation: {
      complete: true,
      target_registry: 'validated',
      symlinks: 'rejected'
    },
    home_policy: homePolicy,
    source_hashes: {},
    adapter_hashes: {},
    output_hashes: outputHashes,
    owners
  };

  const manifestPath = join(packageDir, '.evcrate', 'build-manifest.json');
  writeFileSync(manifestPath, canonicalJsonBytes(manifest));

  return {
    packageRoot: packageDir,
    manifestPath,
    manifest,
    totalFiles,
    cleanup() {
      if (ownsRoot) rmSync(packageDir, { recursive: true, force: true });
    }
  };
}

export function createSyntheticSandbox(t, prefix = 'evc-synth-sb-') {
  const root = mkdtempSync(join(tmpdir(), prefix));
  if (t?.after) t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const state = join(root, 'state');
  const project = join(root, 'project');
  for (const dir of [home, state, project]) mkdirSync(dir, { recursive: true, mode: 0o700 });
  return { root, home, state, project };
}
