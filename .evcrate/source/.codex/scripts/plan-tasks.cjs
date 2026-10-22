#!/usr/bin/env node
'use strict';

const { run } = require('./plan-tasks/runtime.cjs');
function main(argv = process.argv.slice(2)) {
  try {
    process.stdout.write(`${JSON.stringify(run(argv))}\n`);
    return 0;
  } catch (error) {
    const code = typeof error.code === 'string' && /^[A-Z][A-Z_]+$/.test(error.code) ? error.code : 'FILESYSTEM_ERROR';
    process.stdout.write(`${JSON.stringify({ ok: false, error: { code, message: error.message || 'Task operation failed' } })}\n`);
    return 1;
  }
}
if (require.main === module) process.exitCode = main();
module.exports = { run, main };
