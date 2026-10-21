'use strict';

const v = require('./validation.cjs');
const paths = require('./paths.cjs');
const OPTIONS = Object.freeze({
  hydrate: [], list: [], get: ['id'], next: [], claim: ['id', 'owner'], start: ['id', 'owner'],
  block: ['id', 'owner', 'reason'], reopen: ['id', 'reason'], complete: ['id', 'owner', 'evidence'],
  sync: [], project: ['host', 'session'], bind: ['id', 'host', 'session', 'native-id']
});
function parse(argv) {
  const [operation, ...rest] = argv;
  v.assert(Object.hasOwn(OPTIONS, operation || ''), 'INVALID_ARGUMENT', `Expected operation: ${Object.keys(OPTIONS).join(', ')}`);
  const allowed = new Set(['root', 'plan', ...OPTIONS[operation]]);
  const args = {};
  for (let index = 0; index < rest.length; index += 2) {
    const option = rest[index];
    v.assert(typeof option === 'string' && option.startsWith('--'), 'INVALID_ARGUMENT', 'Expected --name value arguments');
    const key = option.slice(2); const value = rest[index + 1];
    v.assert(allowed.has(key) && !Object.hasOwn(args, key), 'INVALID_ARGUMENT', `Unknown or repeated argument ${option}`);
    v.assert(typeof value === 'string' && value.length > 0 && !value.startsWith('--'), 'INVALID_ARGUMENT', `Missing value for ${option}`);
    args[key] = value;
  }
  for (const key of allowed) v.assert(Object.hasOwn(args, key), 'INVALID_ARGUMENT', `Missing --${key}`);
  args.root = paths.root(args.root); paths.relative(args.plan);
  if (args.id !== undefined) v.id(args.id, 'INVALID_ARGUMENT');
  for (const key of ['owner', 'host', 'session', 'native-id']) if (args[key] !== undefined) v.token(args[key], 'INVALID_ARGUMENT', key);
  if (args.reason !== undefined) v.text(args.reason, 4096, 'INVALID_ARGUMENT', 'Reason');
  if (args.evidence !== undefined) paths.relative(args.evidence);
  return { operation, args };
}
module.exports = { OPTIONS, parse };
