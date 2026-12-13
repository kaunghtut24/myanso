'use strict';

// Platform-aware resolution of a generic "node" foreground process to its full
// command line, so per-app Myanmar width detection (lib/myanmar-width.js) can
// tell node-based CLIs (codex, claude, opencode, …) apart. macOS/Linux use
// ps/pgrep; Windows has neither, so ask WMI via PowerShell instead.

function nodeCommandQuery(pid, platform = process.platform) {
  if (platform === 'win32') {
    return {
      command:
        'powershell -NoProfile -NonInteractive -Command ' +
        '"Get-CimInstance Win32_Process -Filter \'ParentId=' + pid + '\' ' +
        '| Where-Object { $_.Name -match \'^node\' } ' +
        '| Select-Object -Last 1 -ExpandProperty CommandLine"',
      shell: true,
      timeout: 500,
    };
  }
  return {
    command: `ps -o pid=,command= -p $(pgrep -P ${pid} node 2>/dev/null | tail -1) 2>/dev/null`,
    shell: '/bin/sh',
    timeout: 500,
  };
}

module.exports = { nodeCommandQuery };
