'use strict';

// Windows has no signals: a process that kills itself there exits with code 1, like any failure.
// The child writes MARK to standard error right before it kills itself, so the parent can tell the two apart.
// `writeSync` is taken when this file is loaded, before a test or the preload wraps node:fs.
const { writeSync } = require('node:fs');

const MARK = 'evcrate-test-kill\n';

/** Ends this process as a kill does; nothing after the call runs. */
function killSelf() {
  writeSync(2, MARK);
  process.kill(process.pid, 'SIGKILL');
}

/** Whether a finished child, from `spawn` or `spawnSync`, was killed. */
function wasKilled({ signal, code, status, stderr }) {
  return signal === 'SIGKILL'
    || (process.platform === 'win32' && (code ?? status) === 1 && String(stderr).includes(MARK));
}

module.exports = { MARK, killSelf, wasKilled };
