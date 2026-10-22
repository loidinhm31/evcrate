'use strict';

const v = require('./validation.cjs');
const paths = require('./paths.cjs');
const CODE = 'EVIDENCE_INVALID';
function collect(project, file, task) {
  paths.relative(file);
  const bytes = paths.read(project, file, v.LIMITS.evidence);
  const data = v.json(bytes, CODE, 'Evidence');
  v.object(data, ['task_id', 'fingerprint', 'implementation', 'verification', 'review'], CODE, 'Evidence');
  v.assert(data.task_id === task.id && data.fingerprint === task.spec_fingerprint, CODE, 'Evidence task ID or fingerprint is not current');
  v.object(data.implementation, ['terminal', 'report'], CODE, 'Implementation');
  v.assert(data.implementation.terminal === true, CODE, 'Implementation must be terminal');
  v.object(data.verification, ['compile', 'tests', 'smoke'], CODE, 'Verification');
  const reportPaths = [data.implementation.report];
  for (const name of ['compile', 'tests', 'smoke']) {
    const check = data.verification[name];
    v.assert(check && typeof check === 'object', CODE, `${name} check is missing`);
    if (name === 'compile' && check.status === 'not_applicable') {
      v.object(check, ['status', 'reason', 'report'], CODE, name);
      v.text(check.reason, 4096, CODE, 'Compile applicability reason');
    } else if (name === 'tests' && check.status === 'waived') {
      v.object(check, ['status', 'authorization', 'report'], CODE, name);
      v.text(check.authorization, 4096, CODE, 'User or policy waiver authorization');
    } else {
      v.object(check, ['status', 'command', 'exit_code', 'report'], CODE, name);
      v.assert(check.status === 'passed' && check.exit_code === 0, CODE, `${name} must have passed with exit code zero`);
      v.text(check.command, 4096, CODE, `${name} command`);
    }
    reportPaths.push(check.report);
  }
  v.object(data.review, ['status', 'report'], CODE, 'Review');
  v.assert(data.review.status === 'passed', CODE, 'Review must pass');
  reportPaths.push(data.review.report);
  const reports = [...new Set(reportPaths.map(value => paths.relative(value, CODE)))].sort().map(report => ({
    path: report, sha256: v.digest(paths.read(project, report, v.LIMITS.report))
  }));
  return { path: file, sha256: v.digest(bytes), reports };
}
function validateRecord(record) {
  v.object(record, ['path', 'sha256', 'reports'], 'STATE_INVALID', 'Evidence record');
  paths.relative(record.path, 'STATE_INVALID'); v.hash(record.sha256, 'STATE_INVALID', 'evidence hash');
  v.array(record.reports, 5, 'STATE_INVALID', 'Report hashes', 1);
  record.reports.forEach(report => {
    v.object(report, ['path', 'sha256'], 'STATE_INVALID', 'Report hash');
    paths.relative(report.path, 'STATE_INVALID'); v.hash(report.sha256, 'STATE_INVALID', 'report hash');
  });
  v.unique(record.reports.map(report => report.path), 'STATE_INVALID', 'report references');
}
function fresh(project, task) {
  if (!task.evidence) return false;
  try { return JSON.stringify(collect(project, task.evidence.path, task)) === JSON.stringify(task.evidence); }
  catch { return false; }
}
function complete(project, file, task) {
  try { return collect(project, file, task); }
  catch (error) { v.fail(CODE, `Completion evidence rejected: ${error.message}`); }
}
module.exports = { collect, validateRecord, fresh, complete };
