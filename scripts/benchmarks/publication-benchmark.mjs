#!/usr/bin/env node
/**
 * Bounded, isolated benchmark for EVCrate publication.
 * Measures clean create, update (1 changed file on disk -> full re-plan/apply), and noop republish
 * against the read-only package build in this checkout (no 102 MiB repo copies, never touches real HOME).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import {
  PERSISTED_TARGETS,
  canonicalBytes,
  publishApply,
  publicationStateRoot,
  resolveInvocationContext,
  resolvePublicationProjectContext
} from '../../dist/index.js';

const scriptPath = fileURLToPath(import.meta.url);
const packageRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

function fileSha256(filePath) {
  if (!existsSync(filePath)) return null;
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function collectProvenance() {
  let gitCommit = null;
  let gitTrackedDirty = null;
  let gitUntrackedCount = null;
  try {
    gitCommit = execFileSync('git', ['-C', packageRoot, 'rev-parse', 'HEAD'], {
      encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    const trackedStatus = execFileSync('git', ['-C', packageRoot, 'status', '--porcelain', '--untracked-files=no'], {
      encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    gitTrackedDirty = trackedStatus.length > 0;
    const untrackedStatus = execFileSync('git', ['-C', packageRoot, 'ls-files', '--others', '--exclude-standard'], {
      encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    gitUntrackedCount = untrackedStatus ? untrackedStatus.split(/\r?\n/u).length : 0;
  } catch {
    // Non-git snapshot or unavailable git binary.
  }
  return {
    gitCommit,
    gitTrackedDirty,
    gitUntrackedCount,
    packageRoot,
    distEntrySha256: fileSha256(join(packageRoot, 'dist', 'index.js')),
    buildManifestSha256: fileSha256(join(packageRoot, '.evcrate', 'build-manifest.json'))
  };
}

function detectAvNote() {
  if (process.env.EVCRATE_BENCH_AV_NOTE) return process.env.EVCRATE_BENCH_AV_NOTE;
  if (process.platform === 'win32') {
    try {
      const ps = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      const out = execFileSync(ps, [
        '-NoProfile', '-NonInteractive', '-Command',
        '(Get-MpComputerStatus).RealTimeProtectionEnabled'
      ], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      return `Windows Defender RealTimeProtectionEnabled=${out || 'unknown'}`;
    } catch {
      return 'Windows Defender status unavailable';
    }
  }
  return 'unspecified (non-Windows host)';
}

function parseArgs(argv) {
  const args = { scope: 'project', target: 'omp', warmup: 1, runs: 3, json: false, out: null, child: null };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--json') args.json = true;
    else if (token === '--child') args.child = argv[++i];
    else if (token === '--scope') args.scope = argv[++i];
    else if (token === '--target') args.target = argv[++i];
    else if (token === '--warmup') args.warmup = Number(argv[++i]);
    else if (token === '--runs') args.runs = Number(argv[++i]);
    else if (token === '--out') args.out = argv[++i];
    else throw new Error(`Unknown flag: ${token}`);
  }
  if (!['home', 'project', 'both'].includes(args.scope)) throw new Error(`Invalid --scope: ${args.scope}`);
  if (args.target !== 'all' && !PERSISTED_TARGETS.includes(args.target)) {
    throw new Error(`Invalid --target: ${args.target}`);
  }
  if (args.child !== null && !['create', 'update', 'noop'].includes(args.child)) {
    throw new Error(`Invalid --child: ${args.child}`);
  }
  if (!Number.isSafeInteger(args.warmup) || args.warmup < 0 || !Number.isSafeInteger(args.runs) || args.runs < 1) {
    throw new Error('Invalid --warmup or --runs');
  }
  return args;
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function stats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: Math.round(median(values) * 100) / 100,
    min: Math.round(sorted[0] * 100) / 100,
    max: Math.round(sorted[sorted.length - 1] * 100) / 100
  };
}

function directoryBytes(root) {
  if (!existsSync(root)) return 0;
  let total = 0;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.isFile()) total += statSync(full).size;
    }
  }
  return total;
}

function pickManagedSampleFile(destinationRoot, target) {
  const roots = {
    omp: ['.omp'],
    claude: ['.claude'],
    codex: ['.codex'],
    antigravity: ['.gemini/config', '.antigravity'],
    pi: ['.pi'],
    copilot: ['.copilot'],
    vscode: ['.evcrate-vscode']
  };
  for (const rel of roots[target] ?? []) {
    const root = join(destinationRoot, rel);
    if (!existsSync(root)) continue;
    const stack = [root];
    while (stack.length) {
      const dir = stack.pop();
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (entry.isFile() && entry.name.endsWith('.md')) return full;
      }
    }
  }
  return null;
}

function measureOnceInSandbox(sandbox, scope, targets, mode) {
  const home = join(sandbox, 'home');
  const state = join(sandbox, 'state');
  const project = join(sandbox, 'project');
  mkdirSync(home, { recursive: true });
  mkdirSync(state, { recursive: true });
  mkdirSync(project, { recursive: true });
  const context = resolveInvocationContext({
    packageRoot,
    cwd: project,
    home,
    stateHome: state,
    projectRoot: project,
    targets
  });
  const stateRoot = scope === 'home'
    ? publicationStateRoot(home)
    : join(context.stateRoot, 'project-publication', resolvePublicationProjectContext(context).projectIdentity);
  const request = { scope, selectedTargets: targets };
  const phases = {};
  const options = {
    onPhaseTiming: (phase, ms) => { phases[phase] = (phases[phase] ?? 0) + ms; }
  };
  const t0 = performance.now();
  const payload = publishApply(context, options, request);
  const wallMs = performance.now() - t0;
  if (mode === 'update') {
    const sawUpdate = payload.phases?.some((phase) =>
      phase.summaries?.some((summary) => summary.counts.update > 0)
      || phase.changes?.some((change) => change.action === 'update')
    );
    if (!sawUpdate) {
      throw new Error('Expected update benchmark payload to contain at least one update action');
    }
  }
  // process.resourceUsage().maxRSS is reported in KiB on POSIX and Windows in Node.js.
  const maxRssMb = process.resourceUsage().maxRSS / 1024;
  const resultBytes = canonicalBytes(payload).byteLength;
  const stateBytes = directoryBytes(stateRoot);
  return { wallMs, phases, rssMb: maxRssMb, resultBytes, stateBytes };
}

function runChildScenario(scope, targets, mode) {
  const sandbox = process.env.EVCRATE_BENCH_SANDBOX;
  if (!sandbox) throw new Error('Missing EVCRATE_BENCH_SANDBOX');
  const destinationRoot = scope === 'home' ? join(sandbox, 'home') : join(sandbox, 'project');
  if (mode === 'update') {
    const sample = pickManagedSampleFile(destinationRoot, targets[0]);
    if (sample === null) {
      throw new Error(`No managed sample file found under ${destinationRoot} for target "${targets[0]}"`);
    }
    writeFileSync(sample, `${readFileSync(sample, 'utf8')}\n<!-- bench-update -->\n`);
  }
  const sample = measureOnceInSandbox(sandbox, scope, targets, mode);
  process.stdout.write(`${JSON.stringify(sample)}\n`);
}

function runScenarioOnce(scope, targetArg) {
  const sandbox = mkdtempSync(join(tmpdir(), 'evcrate-bench-'));
  try {
    const env = { ...process.env, EVCRATE_BENCH_SANDBOX: sandbox };
    const runMode = (mode) => JSON.parse(execFileSync(
      process.execPath,
      [scriptPath, '--child', mode, '--scope', scope, '--target', targetArg],
      { env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
    ));
    const create = runMode('create');
    const update = runMode('update');
    const noop = runMode('noop');
    return { create, update, noop };
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}

function aggregateRuns(samples, kind) {
  const wall = samples.map((s) => s[kind].wallMs);
  const rss = samples.map((s) => s[kind].rssMb);
  const resultBytes = samples.map((s) => s[kind].resultBytes);
  const stateBytes = samples.map((s) => s[kind].stateBytes);
  const phaseKeys = ['verify', 'plan', 'apply'];
  const phaseMs = {};
  let hasPhases = false;
  for (const key of phaseKeys) {
    const vals = samples.map((s) => s[kind].phases[key]).filter((v) => typeof v === 'number');
    if (vals.length) {
      phaseMs[key] = stats(vals);
      hasPhases = true;
    }
  }
  return {
    wallMs: stats(wall),
    phaseMs: hasPhases ? phaseMs : null,
    peakRssMb: stats(rss),
    resultBytes: Math.round(median(resultBytes)),
    stateBytes: Math.round(median(stateBytes))
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const targets = args.target === 'all' ? [...PERSISTED_TARGETS] : [args.target];
  if (args.child !== null) {
    runChildScenario(args.scope, targets, args.child);
    return;
  }
  const scopes = args.scope === 'both' ? ['project', 'home'] : [args.scope];
  const results = [];

  for (const scope of scopes) {
    for (let i = 0; i < args.warmup; i += 1) runScenarioOnce(scope, args.target);
    const samples = [];
    for (let i = 0; i < args.runs; i += 1) samples.push(runScenarioOnce(scope, args.target));
    results.push({
      scope,
      targets,
      create: aggregateRuns(samples, 'create'),
      update: aggregateRuns(samples, 'update'),
      noop: aggregateRuns(samples, 'noop')
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    provenance: collectProvenance(),
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    defenderNote: detectAvNote(),
    rssMethod: 'isolated child process process.resourceUsage().maxRSS (KiB -> MiB)',
    updateScopeNote: args.target === 'all' ? 'mutates 1 managed file under targets[0]' : 'mutates 1 managed file',
    warmup: args.warmup,
    runs: args.runs,
    results
  };

  const json = `${JSON.stringify(report, null, 2)}\n`;
  if (args.out) writeFileSync(args.out, json, 'utf8');
  if (args.json) {
    process.stdout.write(json);
  } else {
    for (const r of results) {
      console.log(`[${r.scope} | ${r.targets.join(',')}]`);
      for (const kind of ['create', 'update', 'noop']) {
        const m = r[kind];
        console.log(`  ${kind}: wall=${m.wallMs.median}ms (${m.wallMs.min}-${m.wallMs.max}) rss=${m.peakRssMb.median}MB result=${m.resultBytes}B state=${m.stateBytes}B`);
      }
    }
  }
}

main();
