'use strict';

const crypto = require('node:crypto');
const { TextDecoder } = require('node:util');
const LIMITS = Object.freeze({ markdown: 1024 * 1024, state: 4 * 1024 * 1024,
  evidence: 256 * 1024, report: 1024 * 1024, tasks: 512, phases: 128 });
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HASH = /^[a-f0-9]{64}$/;
function fail(code, message) { const error = new Error(message); error.code = code; throw error; }
function assert(value, code, message) { if (!value) fail(code, message); }
function object(value, keys, code, label) {
  assert(value && typeof value === 'object' && !Array.isArray(value), code, `${label} must be an object`);
  const actual = Object.keys(value).sort();
  assert(JSON.stringify(actual) === JSON.stringify([...keys].sort()), code, `${label} has unexpected or missing fields`);
}
function text(value, max, code, label) {
  assert(typeof value === 'string' && value.trim().length > 0 && value.length <= max &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value), code, `${label} must be nonempty bounded text`);
  return value;
}
function token(value, code, label) {
  text(value, 200, code, label);
  assert(!/[\x00-\x1f\x7f]/.test(value), code, `${label} cannot contain controls`);
  return value;
}
function id(value, code = 'SPEC_INVALID') {
  assert(typeof value === 'string' && value.length <= 64 && ID.test(value), code, 'Invalid stable task ID');
  return value;
}
function hash(value, code, label) { assert(typeof value === 'string' && HASH.test(value), code, `Invalid ${label}`); }
function array(value, max, code, label, min = 0) {
  assert(Array.isArray(value) && value.length >= min && value.length <= max, code, `${label} exceeds bounds or is not an array`);
}
function strings(value, max, code, label, min = 0) {
  array(value, max, code, label, min); value.forEach(item => text(item, 4096, code, label));
}
function unique(values, code, label) {
  assert(new Set(values).size === values.length, code, `Duplicate ${label}`);
}
function digest(bytes) { return crypto.createHash('sha256').update(bytes).digest('hex'); }
function json(bytes, code, label) {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { fail(code, `${label} is not valid UTF-8 JSON`); }
}
function overlap(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}
module.exports = { LIMITS, fail, assert, object, text, token, id, hash, array, strings, unique, digest, json, overlap };
