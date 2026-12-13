'use strict';

// Integration-style smoke test of the documented PTY output path:
//
//   node-pty data → main.js (strip mode-2026 + coalesce per tick) → renderer
//
// No real PTY is spawned (node-pty is rebuilt against Electron's ABI by
// postinstall, so it cannot load under plain `node --test`). Instead the exact
// transformations main.js performs are replayed on synthetic chunk streams,
// including Myanmar clusters cut at every possible chunk boundary, and the
// width provider the renderer would pick for the resulting foreground app is
// asserted end-to-end.

const test = require('node:test');
const assert = require('node:assert/strict');
const { stripSynchronizedOutput } = require('../lib/sync-output');
const { widthModeForContext } = require('../lib/myanmar-width');

// Replay main.js's per-chunk pipeline: strip 2026 markers (carrying a partial
// marker across chunks) and coalesce everything received in one tick.
function ptyTick(chunks) {
  let carry = '';
  const out = [];
  for (const chunk of chunks) {
    const stripped = stripSynchronizedOutput(chunk, carry);
    carry = stripped.carry;
    out.push(stripped.data);
  }
  return { data: out.join(''), carry };
}

test('a Myanmar cluster split at any chunk boundary survives the pipeline', () => {
  const line = 'echo မြန်မာ ဘူး တို့';
  for (let split = 1; split < line.length; split++) {
    const { data, carry } = ptyTick([line.slice(0, split), line.slice(split)]);
    assert.equal(data, line, `split at ${split}`);
    assert.equal(carry, '', `split at ${split}`);
  }
});

test('2026-wrapped keystroke echo keeps the cluster and drops the markers', () => {
  // A TUI wraps each keystroke echo in DEC mode 2026 (BS = backspace redraw).
  const chunks = [
    '\x1b[?2026hမ',
    '\x1b[?2026l\x1b[?2026hမြ',
    '\x1b[?2026l\x1b[?2026hမြန',
    '\x1b[?2026l\x1b[?2026hမြန်',
    '\x1b[?2026l\x1b[?2026hမြန်မ',
    '\x1b[?2026l\x1b[?2026hမြန်မာ',
    '\x1b[?2026l',
  ];
  const { data, carry } = ptyTick(chunks);
  assert.equal(data, 'မမြမြနမြန်မြန်မမြန်မာ');
  assert.equal(carry, '');
  assert.ok(!data.includes('\x1b'), 'no escape bytes leak to the renderer');
});

test('a 2026 marker split across chunks never corrupts the cluster', () => {
  const stream = 'မြန်\x1b[?2026hမာ\x1b[?2026l';
  for (let split = 1; split < stream.length; split++) {
    const { data, carry } = ptyTick([stream.slice(0, split), stream.slice(split)]);
    assert.equal(data, 'မြန်မာ', `split at ${split}`);
    assert.equal(carry, '', `split at ${split}`);
  }
});

test('the renderer picks the documented width provider for each foreground app', () => {
  const ctx = (foreground, screen = 'normal') =>
    widthModeForContext({ platform: 'darwin', screen, foreground, title: '' });

  // shell → all marks 0 (macOS wcwidth)
  assert.equal(ctx('zsh'), 'myan-shell');
  assert.equal(ctx('-bash'), 'myan-shell');
  // vim on the alternate screen → Unicode standard
  assert.equal(ctx('vim', 'alternate'), 'myan-std');
  // codex resolved from a node command line → standard, even on normal screen
  assert.equal(ctx('node:12345 /usr/local/bin/node .../codex tui'), 'myan-std');
  // claude → standard (current versions)
  assert.equal(ctx('claude'), 'myan-std');
  // opencode → one cell per grapheme cluster
  assert.equal(ctx('node:12345 /usr/bin/node .../opencode'), 'myan-shell');
  // unknown program on the normal screen follows the platform default
  assert.equal(ctx('python3'), 'myan-shell');
});
