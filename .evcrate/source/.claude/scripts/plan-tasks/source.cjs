'use strict';

const path = require('node:path');
const v = require('./validation.cjs');
const paths = require('./paths.cjs');
const md = require('./markdown.cjs');
const contracts = require('./contracts.cjs');

function phaseLinks(overview, plan) {
  const body = md.prose(overview);
  const references = new Map();
  for (const match of body.matchAll(/^ {0,3}\[([^\]]+)\]:\s*<?([^\s>]+)>?/gm)) references.set(match[1].toLowerCase(), match[2]);
  const links = [...body.matchAll(/!?\[[^\]\n]*\]\(\s*<?([^\s)>]+)>?(?:\s+[^)\n]*)?\)/g)].map(match => match[1]);
  for (const match of body.matchAll(/\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) {
    const target = references.get((match[2] || match[1]).toLowerCase());
    if (target) links.push(target);
  }
  // Shortcut reference links are also ordinary Markdown links.
  for (const match of body.matchAll(/\[([^\]\n]+)\](?![(:\[])/g)) {
    const target = references.get(match[1].toLowerCase());
    if (target) links.push(target);
  }
  const result = [];
  for (let target of links) {
    if (!/phase-\d{2,}-[^/]+\.md(?:#.*)?$/i.test(target)) continue;
    target = target.split('#')[0];
    if (target.startsWith('./')) target = target.slice(2);
    v.assert(/^phase-\d{2,}-[a-z0-9-]+\.md$/.test(target), 'SPEC_INVALID', 'Phase links must be normalized local sibling Markdown paths');
    const relative = path.posix.join(path.posix.dirname(plan), target);
    if (!result.includes(relative)) result.push(relative);
  }
  v.array(result, v.LIMITS.phases, 'SPEC_INVALID', 'Linked phases', 1);
  v.unique(result.map(value => value.toLowerCase()), 'SPEC_INVALID', 'case-normalized phase paths');
  return result;
}
function load(project, plan) {
  paths.relative(plan);
  v.assert(path.posix.basename(plan) === 'plan.md', 'SPEC_INVALID', '--plan must select canonical plan.md');
  const overview = paths.utf8(paths.read(project, plan, v.LIMITS.markdown));
  const overviewSemantic = md.overviewSemantic(overview);
  const phases = phaseLinks(overview, plan).map(file => {
    const text = paths.utf8(paths.read(project, file, v.LIMITS.markdown));
    const fences = md.blocks(text).filter(block => block.language === 'evcrate-tasks');
    v.assert(fences.length === 1, 'SPEC_INVALID', `${file} must contain exactly one evcrate-tasks fence`);
    const records = v.json(Buffer.from(fences[0].body), 'SPEC_INVALID', `Task fence in ${file}`);
    v.array(records, v.LIMITS.tasks, 'SPEC_INVALID', `Task fence in ${file}`);
    records.forEach(task => contracts.contract(task, project));
    return { path: file, text, semantic: md.phaseSemantic(text), records };
  });
  const tasks = phases.flatMap(phase => phase.records.map(task => ({ ...task, source_phase: phase.path })));
  const ordered = contracts.graph(tasks);
  const byId = new Map(tasks.map(task => [task.id, task]));
  const byPhase = new Map(phases.map(phase => [phase.path, phase]));
  for (const task of ordered) {
    task.spec_fingerprint = v.digest(JSON.stringify({ overview: overviewSemantic, phase: byPhase.get(task.source_phase).semantic,
      source_phase: task.source_phase, contract: contracts.pick(task),
      dependencies: task.blocked_by.map(id => [id, byId.get(id).spec_fingerprint]) }));
  }
  return { overview, phases, tasks, source_fingerprint: v.digest(JSON.stringify({ overview: overviewSemantic,
    phases: phases.map(phase => [phase.path, phase.semantic]) })) };
}
module.exports = { load, phaseLinks };
