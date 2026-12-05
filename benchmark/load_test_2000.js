/** Runs the maintained k6 scenario against the local demo. */
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');

const result = spawnSync('k6', ['run', join(__dirname, 'scenarios.js')], { stdio: 'inherit' });
if (result.error) console.error('Install k6 before starting the load test:', result.error.message);
process.exitCode = result.status ?? 1;
