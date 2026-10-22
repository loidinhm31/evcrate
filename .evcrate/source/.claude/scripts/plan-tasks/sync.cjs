'use strict';

const v = require('./validation.cjs');
const md = require('./markdown.cjs');
const paths = require('./paths.cjs');
const storage = require('./storage.cjs');
const readiness = require('./readiness.cjs');
function prepare(project, plan, source, tasks) {
  const diagnostics = []; const updates = [];
  const evaluated = readiness.evaluate(project, tasks);
  const byId = new Map(tasks.map(task => [task.id, task]));
  const occurrences = new Map();
  const phaseRows = new Map();
  const diagnostic = (code, message, file, id) => diagnostics.push({ code, message, path: file, ...(id ? { id } : {}) });
  for (const phase of source.phases) {
    const rows = phase.text.split('\n'); phaseRows.set(phase.path, rows);
    const fences = md.blocks(phase.text);
    rows.forEach((row, index) => {
      if (fences.some(block => index >= block.start && index <= block.end)) return;
      const matches = [...row.matchAll(new RegExp(md.MARKER.source, 'g'))];
      if (row.includes('<!-- evcrate-task:') && !matches.length) diagnostic('INVALID_MARKER', 'Malformed task marker; unchanged', phase.path);
      for (const match of matches) {
        const id = match[1]; const list = occurrences.get(id) || [];
        list.push({ path: phase.path, index, valid: matches.length === 1 && /^(\s*[-*+]\s+\[)[ xX](\])/.test(row) });
        occurrences.set(id, list);
      }
    });
  }
  for (const [id, markers] of occurrences) {
    const task = byId.get(id);
    if (!task) { markers.forEach(marker => diagnostic('UNMAPPED_MARKER', 'Marker has no task in current graph; unchanged', marker.path, id)); continue; }
    if (markers.length !== 1) { markers.forEach(marker => diagnostic('CONFLICTING_MARKER', 'Task marker is duplicated; unchanged', marker.path, id)); continue; }
    const marker = markers[0];
    if (!marker.valid || marker.path !== task.source_phase) {
      diagnostic('CONFLICTING_MARKER', 'Task marker must be a checkbox in its source phase; unchanged', marker.path, id); continue;
    }
    const rows = phaseRows.get(marker.path);
    rows[marker.index] = rows[marker.index].replace(/^(\s*[-*+]\s+\[)[ xX](\])/, `$1${evaluated.get(id).valid_completion ? 'x' : ' '}$2`);
  }
  for (const task of tasks) if (!occurrences.has(task.id)) diagnostic('MISSING_MARKER', 'Optional task checkbox marker is absent', task.source_phase, task.id);
  for (const phase of source.phases) {
    const next = phaseRows.get(phase.path).join('\n');
    if (next !== phase.text) updates.push({ path: phase.path, before: phase.text, next });
  }
  const range = md.progressRange(source.overview);
  if (!range) diagnostic('MISSING_PROGRESS_MARKER', 'Optional overview progress block is absent', plan);
  else {
    const rows = source.overview.split('\n');
    const newline = source.overview.includes('\r\n') ? '\r' : '';
    const summary = tasks.slice().sort((a, b) => a.id.localeCompare(b.id, 'en')).map(task => {
      const invalid = task.status === 'completed' && !evaluated.get(task.id).valid_completion;
      return `- ${task.id}: ${task.status}${invalid ? ' (evidence or dependency invalid)' : ''}${newline}`;
    });
    rows.splice(range[0] + 1, range[1] - range[0] - 1, ...summary);
    const next = rows.join('\n');
    if (next !== source.overview) updates.push({ path: plan, before: source.overview, next });
  }
  // Inspect every destination before writing any; each replacement is atomic.
  // A multi-file Markdown projection is not a cross-file filesystem transaction.
  updates.forEach(update => {
    paths.resolve(project, update.path);
    v.assert(v.digest(paths.read(project, update.path, v.LIMITS.markdown)) === v.digest(Buffer.from(update.before)),
      'SPEC_DRIFT', `Markdown changed before sync: ${update.path}`);
  });
  return { updates, diagnostics };
}
function sync(project, plan, source, tasks) {
  const { updates, diagnostics } = prepare(project, plan, source, tasks);
  for (const update of updates) storage.atomic(project, update.path, update.next, v.LIMITS.markdown, v.digest(Buffer.from(update.before)));
  return { updated: updates.map(update => update.path), diagnostics };
}
module.exports = { prepare, sync };
