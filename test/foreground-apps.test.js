'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { nodeCommandQuery } = require('../lib/foreground-apps');

test('posix query shells out to ps/pgrep via /bin/sh', () => {
  const q = nodeCommandQuery(4242, 'darwin');
  assert.equal(q.shell, '/bin/sh');
  assert.match(q.command, /pgrep -P 4242 node/);
  assert.match(q.command, /ps -o pid=,command=/);
  assert.equal(q.timeout, 500);
});

test('linux uses the same ps/pgrep pipeline', () => {
  const q = nodeCommandQuery(99, 'linux');
  assert.equal(q.shell, '/bin/sh');
  assert.match(q.command, /pgrep -P 99 node/);
});

test('windows query uses PowerShell/WMI instead of ps/pgrep', () => {
  const q = nodeCommandQuery(777, 'win32');
  assert.equal(q.shell, true);
  assert.doesNotMatch(q.command, /pgrep|ps -o/);
  assert.match(q.command, /Get-CimInstance Win32_Process/);
  assert.match(q.command, /ParentId=777/);
  assert.match(q.command, /Name -match '\^node'/);
  assert.equal(q.timeout, 500);
});

test('defaults to the current platform', () => {
  const q = nodeCommandQuery(1);
  assert.equal(q.timeout, 500);
  assert.ok(typeof q.command === 'string' && q.command.length > 0);
});
