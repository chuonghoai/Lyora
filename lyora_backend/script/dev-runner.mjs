import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const nestBinPath = require.resolve('@nestjs/cli/bin/nest.js');
const forwardedArgs = process.argv.slice(2);
const isWindows = process.platform === 'win32';

let child = null;
let isRestarting = false;
let isShuttingDown = false;
let rawModeEnabled = false;
let stdinDataBuffer = '';

function log(message) {
  console.log(`\n[Lyora Dev] ${message}\n`);
}

function restoreTerminal() {
  if (rawModeEnabled && process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    try {
      process.stdin.setRawMode(false);
    } catch {
      // Bỏ qua lỗi khi terminal đã đóng
    }
    rawModeEnabled = false;
  }
  try {
    process.stdin.pause();
  } catch {
    // Bỏ qua lỗi khi stdin đã đóng
  }
}

function waitForExit(proc, timeoutMs = 4000) {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      proc.removeListener('close', onClose);
      resolve();
    }, timeoutMs);
    const onClose = () => {
      clearTimeout(timer);
      resolve();
    };
    proc.once('close', onClose);
  });
}

async function killProcessTree(proc) {
  if (!proc || !proc.pid || proc.exitCode !== null || proc.signalCode !== null) {
    return;
  }

  const exitPromise = waitForExit(proc, 4000);

  if (isWindows) {
    await new Promise((resolve) => {
      const killer = spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      killer.once('close', () => resolve());
      killer.once('error', () => {
        try {
          proc.kill('SIGTERM');
        } catch {
          // Tiến trình có thể đã kết thúc
        }
        resolve();
      });
    });
    await exitPromise;
    return;
  }

  try {
    process.kill(-proc.pid, 'SIGTERM');
  } catch {
    try {
      proc.kill('SIGTERM');
    } catch {
      return;
    }
  }

  const exitedGracefully = await Promise.race([
    exitPromise.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 3000)),
  ]);

  if (!exitedGracefully && proc.exitCode === null && proc.signalCode === null) {
    try {
      process.kill(-proc.pid, 'SIGKILL');
    } catch {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Bỏ qua nếu tiến trình đã thoát
      }
    }
    await waitForExit(proc, 1500);
  }
}

function startBackend() {
  const proc = spawn(process.execPath, [nestBinPath, 'start', '--watch', ...forwardedArgs], {
    cwd: backendDir,
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: false,
    detached: !isWindows,
  });

  child = proc;

  proc.once('error', (error) => {
    if (child === proc) {
      child = null;
    }
    log(`Không thể khởi động backend: ${error.message}. Bấm phím "r" để thử lại.`);
  });

  proc.once('close', (code, signal) => {
    if (child === proc) {
      child = null;
    }
    if (isRestarting || isShuttingDown) {
      return;
    }
    const reason = code !== null ? `mã ${code}` : `tín hiệu ${signal ?? 'không rõ'}`;
    log(`Tiến trình backend đã dừng (${reason}). Bấm phím "r" để khởi động lại hoặc Ctrl+C để thoát.`);
  });
}

async function restartBackend() {
  if (isRestarting || isShuttingDown) {
    return;
  }
  isRestarting = true;
  log('Đang khởi động lại backend...');
  try {
    const current = child;
    child = null;
    await killProcessTree(current);
    if (!isShuttingDown) {
      startBackend();
    }
  } finally {
    isRestarting = false;
  }
}

async function shutdown(exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  restoreTerminal();
  log('Đang dừng backend...');
  const current = child;
  child = null;
  await killProcessTree(current);
  process.exit(exitCode);
}

function setupKeyboardListener() {
  if (process.stdin.isTTY && typeof process.stdin.setRawMode === 'function') {
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    rawModeEnabled = true;
    process.stdin.resume();

    process.stdin.on('keypress', (str, key) => {
      if (key?.ctrl && key.name === 'c') {
        void shutdown(0);
        return;
      }
      if (!key?.ctrl && !key?.meta && (str === 'r' || str === 'R')) {
        void restartBackend();
      }
    });
    return;
  }

  // Hỗ trợ chế độ piped / non-TTY (vd. chạy qua concurrently): gõ "r" + Enter
  process.stdin.setEncoding('utf8');
  process.stdin.resume();
  process.stdin.on('data', (chunk) => {
    stdinDataBuffer += chunk;
    const lines = stdinDataBuffer.split(/\r?\n/);
    stdinDataBuffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.trim().toLowerCase() === 'r') {
        void restartBackend();
      }
    }
  });
}

process.on('SIGINT', () => {
  void shutdown(0);
});
process.on('SIGTERM', () => {
  void shutdown(0);
});
process.on('exit', () => {
  restoreTerminal();
});

log('Bấm phím "r" để khởi động lại backend | Ctrl+C để dừng.');
setupKeyboardListener();
startBackend();
