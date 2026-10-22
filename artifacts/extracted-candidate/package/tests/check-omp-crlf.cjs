const path = require('path');
const { runDistributeCheck } = require('../dist/index.js');
try {
  const res = runDistributeCheck(path.resolve('.'));
  console.log('Result:', res);
} catch (e) {
  console.error('Stack:', e.stack);
}
