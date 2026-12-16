// Deterministic routing checks for the Orca coordinator's workflow-map.md.
// Repository files only: no model call, no network, no writes. Proves the tables
// (command routes, fix routes), not how a model reads a request.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const mapPath = join(root, 'bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md');
const soulPath = join(root, 'bots/orca/coordinator/SOUL.md');
const commandsDir = join(root, '.evcrate/source/.claude/commands');
const COMMAND_PREFIX = 'evc-cmd-';

// ---------- command source (canonical folder, never an installed copy) ----------

/** Command names without the `evc-cmd-` prefix, computed from the source folder. */
function listCommands(dir) {
  return readdirSync(dir)
    .filter((f) => f.startsWith(COMMAND_PREFIX) && f.endsWith('.md'))
    .map((f) => f.slice(COMMAND_PREFIX.length, -3))
    .sort();
}

/** Headings and top-level numbered items of one command file, fenced code ignored. */
function parseCommandFile(text) {
  const lines = text.split(/\r?\n/);
  let i = 0;
  if (lines[0] === '---') {
    i = lines.indexOf('---', 1) + 1;
  }
  const headings = [];
  const numbered = [];
  let fence = null;
  for (; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (heading) {
      headings.push({ level: heading[1].length, text: heading[2], line: i });
      continue;
    }
    const item = line.match(/^(\d+)\.\s/);
    if (item) numbered.push({ n: Number(item[1]), line: i });
  }
  const sectionEnd = (h) => {
    const next = headings.find((o) => o.line > h.line && o.level <= h.level);
    return next ? next.line : lines.length;
  };
  return { headings, numbered, sectionEnd };
}

function makeSourceLoader(dir) {
  const cache = new Map();
  return (name) => {
    if (!cache.has(name)) {
      try {
        cache.set(name, parseCommandFile(readFileSync(join(dir, `${COMMAND_PREFIX}${name}.md`), 'utf8')));
      } catch {
        cache.set(name, null);
      }
    }
    return cache.get(name);
  };
}

// ---------- markdown tables ----------

function parseTable(text, firstHeaderCell) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`| ${firstHeaderCell} |`));
  if (start < 0) return null;
  const split = (line) => line.trim().slice(1, -1).split('|').map((c) => c.trim());
  const header = split(lines[start]);
  const rows = [];
  for (let i = start + 2; i < lines.length && lines[i].startsWith('|'); i += 1) {
    rows.push({ cells: split(lines[i]), line: i + 1 });
  }
  return { header, rows };
}

// ---------- citation grammar (scope columns) ----------

const ITEM_RANGE = /^ (\d+)(?:[–-](\d+))?(?=[\s,;.)]|$)/;

/** Entries cited in one scope cell. Only `evc-cmd-*` and `<variant>` backticks open an entry. */
function parseScope(cell) {
  const errors = [];
  if ((cell.match(/"/g) ?? []).length % 2 !== 0) errors.push('unbalanced double quotes');
  const entries = [];
  let cur = null;
  let prevQuoteEnd = -1;
  for (const m of cell.matchAll(/`([^`]+)`|"([^"]*)"|\bwhole file\b/g)) {
    if (m[1] !== undefined) {
      if (/^evc-cmd-[a-z0-9-]+$/.test(m[1])) cur = { files: [m[1].slice(COMMAND_PREFIX.length)], items: [], whole: false };
      else if (m[1] === '<variant>') cur = { files: null, items: [], whole: false };
      else continue;
      entries.push(cur);
      prevQuoteEnd = -1;
    } else if (m[2] !== undefined) {
      if (!cur) {
        errors.push(`heading "${m[2]}" has no command before it`);
        continue;
      }
      const end = m.index + m[0].length;
      const last = cur.items[cur.items.length - 1];
      if (prevQuoteEnd >= 0 && last && last.kind === 'heading' && cell.slice(prevQuoteEnd, m.index) === ' to ') {
        cur.items[cur.items.length - 1] = { kind: 'range', from: last.text, to: m[2] };
      } else {
        const item = { kind: 'heading', text: m[2], nums: null };
        const num = cell.slice(end).match(ITEM_RANGE);
        if (num) item.nums = { lo: Number(num[1]), hi: Number(num[2] ?? num[1]) };
        cur.items.push(item);
      }
      prevQuoteEnd = end;
    } else if (!cur) {
      errors.push('"whole file" has no command before it');
    } else {
      cur.whole = true;
      prevQuoteEnd = -1;
    }
  }
  return { entries, errors };
}

function checkEntry(entry, files, source, where) {
  const errors = [];
  if (!entry.whole && entry.items.length === 0) errors.push(`${where}: entry cites no heading and not "whole file"`);
  for (const name of files) {
    const src = source(name);
    if (!src) {
      errors.push(`${where}: ${COMMAND_PREFIX}${name} is not a command file`);
      continue;
    }
    const find = (text, after = -1) => src.headings.find((h) => h.text === text && h.line > after);
    for (const item of entry.items) {
      const label = `${where}: ${COMMAND_PREFIX}${name}`;
      if (item.kind === 'range') {
        const a = find(item.from);
        const b = a ? find(item.to, a.line) : find(item.to);
        if (!a) errors.push(`${label} heading "${item.from}" missing`);
        else if (!b) errors.push(`${label} range end "${item.to}" missing or before "${item.from}"`);
        continue;
      }
      const h = find(item.text);
      if (!h) {
        errors.push(`${label} heading "${item.text}" missing`);
        continue;
      }
      if (item.nums) {
        const end = src.sectionEnd(h);
        const have = new Set(src.numbered.filter((x) => x.line > h.line && x.line < end).map((x) => x.n));
        for (let n = item.nums.lo; n <= item.nums.hi; n += 1) {
          if (!have.has(n)) errors.push(`${label} "${item.text}" has no numbered item ${n}`);
        }
      }
    }
  }
  return errors;
}

/**
 * ctx: { files: commands the row covers (for `<variant>`), generic, fixRow, known: Set, source, where }
 */
function checkScopeCell(cell, ctx) {
  const { entries, errors } = parseScope(cell);
  const out = errors.map((e) => `${ctx.where}: ${e}`);
  if (entries.length === 0) {
    const routes = cell.match(/^As routes (.*)$/);
    if (cell === 'Stated per run' && ctx.generic) return out;
    if (cell === 'As fix table' && ctx.fixRow) return out;
    if (routes) {
      const names = [...routes[1].split(';')[0].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      const rest = routes[1].split(';')[0].replace(/`[^`]+`/g, '').replace(/\b(then|and)\b/g, '').replace(/[\s,]/g, '');
      if (names.length === 0 || rest) out.push(`${ctx.where}: "As routes" must be followed only by command names`);
      for (const n of names) if (!ctx.known.has(n)) out.push(`${ctx.where}: "As routes" names unknown command ${n}`);
      return out;
    }
    out.push(`${ctx.where}: scope cell has no entry and is not "Stated per run", "As fix table" or "As routes <commands>"`);
    return out;
  }
  for (const entry of entries) {
    out.push(...checkEntry(entry, entry.files ?? ctx.files, ctx.source, ctx.where));
  }
  return out;
}

// ---------- command routes ----------

function parseRoutes(text) {
  const table = parseTable(text, 'Lifecycle');
  const errors = [];
  if (!table) return { rows: [], errors: ['Command routes table not found'] };
  assert.deepEqual(table.header, ['Lifecycle', 'Goes to', 'Command Reference scope', 'Stays outside the target']);
  const rows = [];
  for (const { cells, line } of table.rows) {
    if (cells.length !== 4) {
      errors.push(`routes line ${line}: expected 4 cells, got ${cells.length}`);
      continue;
    }
    const names = [];
    for (const m of cells[0].matchAll(/`([^`]+)`/g)) {
      const raw = m[1];
      if (!/^[a-z0-9-]+\*?$/.test(raw)) errors.push(`routes line ${line}: bad name \`${raw}\``);
      else names.push(raw.endsWith('*') ? { kind: 'prefix', value: raw.slice(0, -1), raw } : { kind: 'exact', value: raw, raw });
    }
    if (names.length === 0) errors.push(`routes line ${line}: row names no command`);
    rows.push({ key: names[0]?.raw ?? `line ${line}`, names, goesTo: cells[1], scope: cells[2], line });
  }
  return { rows, errors };
}

/** Winner per command: exact over prefix, longer prefix over shorter, ties are errors. */
function resolveCommands(rows, commands) {
  const errors = [];
  const winners = new Map();
  const hits = rows.map((r) => r.names.map(() => 0));
  for (const c of commands) {
    const cands = [];
    rows.forEach((row, ri) => row.names.forEach((n, ni) => {
      if (n.kind === 'exact' && n.value === c) cands.push({ ri, ni, rank: [2, 0] });
      else if (n.kind === 'prefix' && c.startsWith(n.value)) cands.push({ ri, ni, rank: [1, n.value.length] });
    }));
    for (const x of cands) hits[x.ri][x.ni] += 1;
    if (cands.length === 0) {
      errors.push(`command ${c} is named by no row`);
      continue;
    }
    const cmp = (a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1];
    const best = cands.reduce((a, b) => (cmp(a, b) >= 0 ? a : b));
    const tied = cands.filter((x) => cmp(x, best) === 0);
    if (tied.length > 1) errors.push(`command ${c} ties between rows ${tied.map((x) => rows[x.ri].key).join(' and ')}`);
    winners.set(c, rows[best.ri]);
  }
  rows.forEach((row, ri) => row.names.forEach((n, ni) => {
    if (hits[ri][ni] === 0) errors.push(`row ${row.key}: name \`${n.raw}\` matches no command`);
  }));
  return { winners, errors };
}

// Hand-written targets: [winning row key, text its "Goes to" cell holds]. Catches a command moved to another row.
const GENERIC = ['bootstrap*', 'Generic rule'];
const EXPECTED = {
  code: ['code', 'evc-fullstack-developer'], 'code-x-auto': ['code', 'Project bot'], 'code-x-no-test': ['code', 'Project bot'], 'code-x-parallel': ['code', 'Project bot'],
  fix: ['fix*', 'evc-fullstack-developer'], 'fix-x-ci': ['fix*', 'Project bot'], 'fix-x-hard': ['fix*', 'Project bot'], 'fix-x-ui': ['fix*', 'Project bot'],
  plan: ['plan', 'evc-planner'], 'plan-x-fast': ['plan-x-fast', 'Same as `plan`'], 'plan-x-hard': ['plan-x-hard', 'Same as `plan`'],
  'plan-x-parallel': ['plan-x-parallel', 'Same as `plan`'], 'plan-x-two': ['plan-x-two', 'Same as `plan`'],
  'plan-x-ci': ['plan-x-ci', 'Same as `plan`'], 'plan-x-cro': ['plan-x-ci', 'Same as `plan`'],
  'plan-x-validate': ['plan-x-validate', 'Read-only'], 'plan-x-archive': GENERIC,
  brainstorm: ['brainstorm', 'evc-brainstormer'],
  cook: ['cook*', 'Split'], 'cook-x-auto': ['cook*', 'Split'], 'cook-x-auto-x-fast': ['cook*', 'Split'], 'cook-x-auto-x-parallel': ['cook*', 'Split'],
  'review-x-risk': ['review-x-risk', 'evc-code-reviewer'],
  test: ['test', 'evc-tester'], 'test-x-ui': ['test', 'evc-tester'],
  debug: ['debug', 'evc-debugger'],
  'review-x-codebase': ['review-x-codebase', 'evc-code-reviewer'], 'review-x-codebase-x-parallel': ['review-x-codebase-x-parallel', 'one per slice'],
  'docs-x-init': ['docs-x-init', 'evc-docs-manager'], 'docs-x-update': ['docs-x-update', 'evc-docs-manager'], 'docs-x-summarize': ['docs-x-summarize', 'evc-docs-manager'],
  scout: ['scout', 'evc-scout'], 'scout-x-ext': ['scout-x-ext', 'evc-scout-external'],
  journal: ['journal', 'evc-journal-writer'],
  'git-x-cm': ['git-x-*', 'evc-git-manager'], 'git-x-cp': ['git-x-*', 'evc-git-manager'], 'git-x-merge': ['git-x-*', 'evc-git-manager'], 'git-x-pr': ['git-x-*', 'evc-git-manager'],
  ask: ['ask', 'Project bot'], take: ['take', 'evc-researcher'],
  bootstrap: GENERIC, 'bootstrap-x-auto-x-parallel': GENERIC, 'design-x-3d': GENERIC, 'design-x-video': GENERIC, 'content-x-cro': GENERIC,
  'skill-x-optimize-x-auto': GENERIC, watzup: GENERIC, worktree: GENERIC, 'use-mcp': GENERIC, help: GENERIC, 'coding-level': GENERIC,
};

function checkExpected(winners) {
  const errors = [];
  for (const [command, [key, goes]] of Object.entries(EXPECTED)) {
    const row = winners.get(command);
    if (!row) errors.push(`expected target: ${command} has no winning row`);
    else if (row.key !== key) errors.push(`expected target: ${command} is in row ${row.key}, expected ${key}`);
    else if (!row.goesTo.includes(goes)) errors.push(`expected target: ${command} row says "${row.goesTo}", expected it to hold "${goes}"`);
  }
  return errors;
}

function analyzeRoutes(mapText, { commands, source }) {
  const parsed = parseRoutes(mapText);
  const { winners, errors: resolveErrors } = resolveCommands(parsed.rows, commands);
  const errors = [...parsed.errors, ...resolveErrors];
  const known = new Set(commands);
  for (const row of parsed.rows) {
    errors.push(...checkScopeCell(row.scope, {
      files: commands.filter((c) => winners.get(c) === row),
      generic: row.goesTo === 'Generic rule',
      fixRow: row.names.length === 1 && row.names[0].raw === 'fix*',
      known,
      source,
      where: `routes row ${row.key}`,
    }));
  }
  errors.push(...checkExpected(winners));
  return { rows: parsed.rows, winners, errors };
}

// ---------- fix route table ----------

const stripCode = (s) => s.match(/`([^`]+)`/)?.[1] ?? s;

function parseFixTable(mapText) {
  const table = parseTable(mapText, 'Order');
  if (!table) return null;
  return table.rows.map(({ cells, line }) => ({
    order: cells[0], condition: cells[1], route: stripCode(cells[2]), scope: cells[3], leftOut: cells[4], cells, line,
  }));
}

/** Decision Tree of evc-cmd-fix.md: existing plan, then A–H with keywords and route. */
function parseFixSource(text) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  let planRoute = null;
  lines.forEach((line, i) => {
    const plan = line.match(/^- If markdown plan exists\s*→\s*`\/evc-cmd-([a-z0-9-]+)/);
    if (plan) planRoute = plan[1];
    const m = line.match(/^\*\*([A-H])\) [^*]*\*\*\s*\((.*)\)\s*$/);
    if (!m) return;
    const next = lines.slice(i + 1).find((l) => l.trim());
    const route = next?.match(/→\s*`\/evc-cmd-([a-z0-9-]+)/)?.[1];
    rows.push({ order: m[1], condition: m[2].replace(/^keywords:\s*/, ''), route });
  });
  return { planRoute, rows };
}

function analyzeFix(mapText, { commands, source, fixSourceText }) {
  const errors = [];
  const rows = parseFixTable(mapText);
  if (!rows) return { rows: [], errors: ['Fix route table not found'] };
  const src = parseFixSource(fixSourceText);
  const mapOrder = rows.map((r) => r.order).join(',');
  const srcOrder = ['1', ...src.rows.map((r) => r.order)].join(',');
  if (mapOrder !== srcOrder) errors.push(`fix table order ${mapOrder} differs from evc-cmd-fix.md ${srcOrder}`);
  const known = new Set(commands);
  const byOrder = new Map(rows.map((r) => [r.order, r]));
  if (rows[0]?.cells.length !== 5) errors.push('fix table needs 5 columns');
  if (rows[0] && (rows[0].route !== 'code' || src.planRoute !== 'code')) errors.push(`fix table row 1 must route to code (map ${rows[0].route}, source ${src.planRoute})`);
  for (const s of src.rows) {
    const r = byOrder.get(s.order);
    if (!r) continue;
    if (r.condition !== s.condition) errors.push(`fix row ${s.order}: condition "${r.condition}" differs from "${s.condition}"`);
    if (r.route !== s.route) errors.push(`fix row ${s.order}: route ${r.route} differs from ${s.route}`);
  }
  for (const r of rows) {
    if (r.order !== '1' && !known.has(r.route)) errors.push(`fix row ${r.order}: route ${r.route} is not a command`);
    errors.push(...checkScopeCell(r.scope, { files: [r.route], generic: false, fixRow: false, known, source, where: `fix row ${r.order}` }));
  }
  return { rows, errors };
}

// ---------- sample requests ----------

const keywordMatches = (text, keyword) => {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(text);
};

/** Resolve a fix request from the parsed fix table; keywords match on word boundaries. */
function resolveFix(rows, sample) {
  if (!sample.clear) return 'ask-owner';
  const row = (order) => rows.find((r) => r.order === order);
  if (sample.existingPlan) return row('1').route;
  if (sample.independentIssues >= 2) return row('F').route;
  for (const r of rows) {
    if (['1', 'F'].includes(r.order) || r.condition.startsWith('default:')) continue;
    if (r.condition.split(',').some((k) => keywordMatches(sample.text, k.trim()))) return r.route;
  }
  return rows.find((r) => r.condition.startsWith('default:')).route;
}

const SAMPLES = [
  { name: 'existing plan wins', text: 'fix the settings page bug', existingPlan: true, independentIssues: 1, clear: true, expected: 'code' },
  { name: 'type error', text: 'tsc reports a type error in the parser', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-types' },
  { name: 'ui', text: 'the button layout breaks on mobile', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-ui' },
  { name: 'build is not ui', text: 'production build failed after the merge', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-ci' },
  { name: 'ci', text: 'the github actions pipeline fails on deployment', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-ci' },
  { name: 'failing test', text: 'a failing test in the vitest run', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-test' },
  { name: 'logs', text: 'read the stack trace in the error logs', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-logs' },
  { name: 'hard (components is not component)', text: 'refactor the architecture across multiple components', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-hard' },
  { name: 'first matching row wins', text: 'a ui button is broken and the vitest test fails', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-ui' },
  { name: 'two independent issues beat A-E', text: 'a stack trace in the logs plus a css glitch', existingPlan: false, independentIssues: 2, clear: true, expected: 'fix-x-parallel' },
  { name: 'unclear request asks the owner', text: 'fix it', existingPlan: false, independentIssues: 1, clear: false, expected: 'ask-owner' },
  { name: 'default is fast', text: 'a null check is missing in one helper', existingPlan: false, independentIssues: 1, clear: true, expected: 'fix-x-fast' },
];

function checkSamples(fixRows, routeRows, winners) {
  const errors = [];
  if (fixRows.length === 0) return ['no fix rows to resolve samples'];
  for (const s of SAMPLES) {
    let got;
    try {
      got = resolveFix(fixRows, s);
    } catch (e) {
      got = `error: ${e.message}`;
    }
    if (got !== s.expected) errors.push(`sample "${s.name}": resolved ${got}, expected ${s.expected}`);
  }
  // `debug` is diagnosis only: its row goes to evc-debugger, never to a fix route.
  const debugRow = winners.get('debug');
  if (!debugRow || !debugRow.goesTo.includes('evc-debugger') || /fix|evc-fullstack-developer/.test(debugRow.goesTo)) {
    errors.push('sample "debug": must resolve to evc-debugger only, never a fix');
  }
  if (!routeRows.length) errors.push('sample "debug": no routes');
  return errors;
}

function lintMap(mapText) {
  const errors = [];
  if (/read that command|read the command file|read the full command/i.test(mapText)) errors.push('map tells Coordinator to read a command file');
  if (!/never read a full `evc-cmd-\*` body/.test(mapText)) errors.push('map lost the single-read rule');
  if (!/`debug` is diagnosis only/.test(mapText)) errors.push('map lost "debug is diagnosis only"');
  return errors;
}

function checkMap(mapText, deps) {
  const routes = analyzeRoutes(mapText, deps);
  const fix = analyzeFix(mapText, deps);
  return [...routes.errors, ...fix.errors, ...checkSamples(fix.rows, routes.rows, routes.winners), ...lintMap(mapText)];
}

// ---------- fixtures ----------

const mapText = readFileSync(mapPath, 'utf8');
const commands = listCommands(commandsDir);
const source = makeSourceLoader(commandsDir);
const fixSourceText = readFileSync(join(commandsDir, 'evc-cmd-fix.md'), 'utf8');
const deps = { commands, source, fixSourceText };

// ---------- tests ----------

test('command list comes from the source folder', () => {
  assert.ok(commands.length > 0);
  assert.equal(commands.length, readdirSync(commandsDir).filter((f) => f.startsWith(COMMAND_PREFIX)).length);
  assert.ok(commands.includes('code') && commands.includes('fix-x-ci'));
});

test('map and SOUL stay within their line caps', () => {
  assert.ok(mapText.split('\n').length - 1 <= 220, 'workflow-map.md over 220 lines');
  assert.ok(readFileSync(soulPath, 'utf8').split('\n').length - 1 <= 35, 'SOUL.md over 35 lines');
});

test('every command is named by exactly one winning row, none ties, no row name is unused', () => {
  const { winners, errors } = analyzeRoutes(mapText, deps);
  assert.deepEqual(errors.filter((e) => /named by no row|ties|matches no command|bad name|names no command|expected 4 cells/.test(e)), []);
  assert.equal(winners.size, commands.length);
});

test('hand-written expected targets hold', () => {
  const { winners } = analyzeRoutes(mapText, deps);
  assert.deepEqual(checkExpected(winners), []);
  const rowKeys = new Set([...winners.values()].map((r) => r.key));
  const covered = new Set(Object.values(EXPECTED).map(([key]) => key));
  assert.deepEqual([...rowKeys].filter((k) => !covered.has(k)), [], 'a row has no hand-written expected command');
});

test('scope cells follow the citation grammar and cite real headings and items', () => {
  const routes = analyzeRoutes(mapText, deps);
  assert.deepEqual(routes.errors.filter((e) => /routes row/.test(e)), []);
  const fix = analyzeFix(mapText, deps);
  assert.deepEqual(fix.errors.filter((e) => /scope|heading|numbered|entry|As routes|range|quotes|command file/.test(e)), []);
});

test('fix routes, keywords and order match evc-cmd-fix.md', () => {
  const { rows, errors } = analyzeFix(mapText, deps);
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map((r) => r.order), ['1', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
  assert.ok(rows.every((r) => r.cells.length === 5));
});

test('sample requests resolve to the expected route', () => {
  const routes = analyzeRoutes(mapText, deps);
  const fix = analyzeFix(mapText, deps);
  assert.deepEqual(checkSamples(fix.rows, routes.rows, routes.winners), []);
});

test('keywords match on word boundaries', () => {
  assert.equal(keywordMatches('the build failed', 'ui'), false);
  assert.equal(keywordMatches('the ui is broken', 'ui'), true);
  assert.equal(keywordMatches('Build Failed in CI/CD', 'ci/cd'), true);
  assert.equal(keywordMatches('multiple components', 'component'), false);
});

test('the real map passes every check', () => {
  assert.deepEqual(checkMap(mapText, deps), []);
});

// ---------- negative cases: a broken copy of the map must fail ----------

function mutate(from, to) {
  assert.equal(mapText.split(from).length, 2, `mutation anchor must occur exactly once: ${from}`);
  return mapText.replace(from, to);
}

function dropLine(startsWith) {
  const lines = mapText.split('\n');
  const hits = lines.filter((l) => l.startsWith(startsWith));
  assert.equal(hits.length, 1, `line anchor must be unique: ${startsWith}`);
  return lines.filter((l) => !l.startsWith(startsWith)).join('\n');
}

function swapLines(a, b) {
  const lines = mapText.split('\n');
  const ia = lines.findIndex((l) => l.startsWith(a));
  const ib = lines.findIndex((l) => l.startsWith(b));
  assert.ok(ia >= 0 && ib >= 0);
  [lines[ia], lines[ib]] = [lines[ib], lines[ia]];
  return lines.join('\n');
}

const NEGATIVE = [
  ['a row removed', dropLine('| `scout-x-ext` |'), /command scout-x-ext is named by no row/],
  ['a command misspelled', mutate('| `scout-x-ext` | `evc-scout-external`', '| `scout-x-extt` | `evc-scout-external`'), /matches no command/],
  ['two rows tie', mutate('| `journal` | `evc-journal-writer`', '| `ask` | `evc-journal-writer`'), /ties between rows/],
  ['a prefix matches nothing', mutate('`skill-x-*`', '`skil-x-*`'), /matches no command/],
  ['a command moved to the wrong row', mutate('| `debug` | `evc-debugger`', '| `debug`, `test-x-ui` | `evc-debugger`').replace('| `test`, `test-x-ui` |', '| `test` |'), /expected target: test-x-ui is in row debug/],
  ['a heading misspelled', mutate('"Step 2: Implementation"', '"Step 2: Implementaton"'), /heading "Step 2: Implementaton" missing/],
  ['a variant heading misspelled', mutate('"Fast policy"', '"Fast polcy"'), /heading "Fast polcy" missing/],
  ['a range reversed', mutate('"Step 1: Resolve diff scope" to "Step 3: Grade merge risk"', '"Step 3: Grade merge risk" to "Step 1: Resolve diff scope"'), /range end "Step 1: Resolve diff scope" missing or before/],
  ['a numbered item missing', mutate('"Workflow" 1–4', '"Workflow" 1–9'), /has no numbered item 8/],
  ['an unbalanced quote', mutate('"Gate Contract", "Anti', '"Gate Contract, "Anti'), /unbalanced double quotes/],
  ['an entry cites nothing', mutate('`evc-cmd-journal` whole file', '`evc-cmd-journal`'), /cites no heading/],
  ['an unknown command file', mutate('`evc-cmd-ask` whole file', '`evc-cmd-askk` whole file'), /not a command file/],
  ['a cell outside the allowed forms', mutate('Stated per run', 'Stated at run time'), /scope cell has no entry/],
  ['As fix table moved off the fix row', mutate('| As fix table |', '| Stated per run |'), /scope cell has no entry/],
  ['As routes names a missing command', mutate('As routes `plan-x-parallel`', 'As routes `plan-x-paralel`'), /unknown command plan-x-paralel/],
  ['a fix keyword changed', mutate('tsc, type error', 'tsx, type error'), /fix row A: condition/],
  ['a fix route changed', mutate('| `fix-x-logs` |', '| `fix-x-log` |'), /fix row E: route fix-x-log differs/],
  ['fix rows reordered', swapLines('| B |', '| C |'), /fix table order/],
  ['a fix row removed', dropLine('| H |'), /fix table order/],
  ['the read-the-command rule returns', mutate('never read a full `evc-cmd-*` body in a normal run', 'read that command when a detail is missing here'), /read a command file|single-read/],
];

for (const [name, broken, expectedError] of NEGATIVE) {
  test(`a broken copy fails: ${name}`, () => {
    assert.notEqual(broken, mapText);
    const errors = checkMap(broken, deps);
    assert.ok(errors.length > 0, 'broken map passed every check');
    assert.ok(errors.some((e) => expectedError.test(e)), `no error matched ${expectedError}; got:\n${errors.join('\n')}`);
  });
}
