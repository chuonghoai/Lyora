import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const backendDir = path.join(rootDir, 'lyora_backend');
const webDir = path.join(rootDir, 'lyora_web');
const isWindows = process.platform === 'win32';

const backendRequire = createRequire(path.join(backendDir, 'package.json'));
const webRequire = createRequire(path.join(webDir, 'package.json'));

const nestBinPath = backendRequire.resolve('@nestjs/cli/bin/nest.js');
const vitePkgPath = webRequire.resolve('vite/package.json');
const vitePkg = JSON.parse(fs.readFileSync(vitePkgPath, 'utf8'));
const viteBinEntry = typeof vitePkg.bin === 'string' ? vitePkg.bin : vitePkg.bin?.vite;
if (!viteBinEntry) {
  throw new Error('Không tìm thấy binary "vite" trong vite/package.json');
}
const viteBinPath = path.resolve(path.dirname(vitePkgPath), viteBinEntry);

const ANSI = {
  reset: '\x1b[0m',
  cyan: '\x1b[36m',
  magenta: '\x1b[35m',
  yellow: '\x1b[33m',
};

let backendProc = null;
let webProc = null;
let isRestartingBackend = false;
let isShuttingDown = false;
let rawModeEnabled = false;
let stdinDataBuffer = '';

function log(message) {
  process.stdout.write(`\n${ANSI.yellow}[Lyora Dev]${ANSI.reset} ${message}\n\n`);
}

function pipePrefixed(stream, prefix, target) {
  if (!stream) return;
  stream.setEncoding('utf8');
  let buffer = '';

  stream.on('data', (chunk) => {
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${prefix} ${line}\n`);
    }
  });

  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${prefix} ${buffer}\n`);
      buffer = '';
    }
  });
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
  const proc = spawn(process.execPath, [nestBinPath, 'start', '--watch'], {
    cwd: backendDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    detached: !isWindows,
    env: { ...process.env, FORCE_COLOR: '1' },
  });

  backendProc = proc;
  const prefix = `${ANSI.cyan}[backend]${ANSI.reset}`;
  pipePrefixed(proc.stdout, prefix, process.stdout);
  pipePrefixed(proc.stderr, prefix, process.stderr);

  proc.once('error', (error) => {
    if (backendProc === proc) {
      backendProc = null;
    }
    log(`Không thể khởi động backend: ${error.message}. Bấm phím "r" để thử lại.`);
  });

  proc.once('close', (code, signal) => {
    if (backendProc === proc) {
      backendProc = null;
    }
    if (isRestartingBackend || isShuttingDown) {
      return;
    }
    const reason = code !== null ? `mã ${code}` : `tín hiệu ${signal ?? 'không rõ'}`;
    log(`Backend đã dừng (${reason}). Bấm phím "r" để khởi động lại backend | Ctrl+C để dừng.`);
  });
}

function startWeb() {
  const proc = spawn(process.execPath, [viteBinPath], {
    cwd: webDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    detached: !isWindows,
    env: { ...process.env, FORCE_COLOR: '1' },
  });

  webProc = proc;
  const prefix = `${ANSI.magenta}[web]${ANSI.reset}`;
  pipePrefixed(proc.stdout, prefix, process.stdout);
  pipePrefixed(proc.stderr, prefix, process.stderr);

  proc.once('error', (error) => {
    if (webProc === proc) {
      webProc = null;
    }
    log(`Không thể khởi động web: ${error.message}.`);
  });

  proc.once('close', (code, signal) => {
    if (webProc === proc) {
      webProc = null;
    }
    if (isShuttingDown) {
      return;
    }
    const reason = code !== null ? `mã ${code}` : `tín hiệu ${signal ?? 'không rõ'}`;
    log(`Web (Vite) đã dừng (${reason}). Bấm Ctrl+C để thoát.`);
  });
}

async function restartBackend() {
  if (isRestartingBackend || isShuttingDown) {
    return;
  }
  isRestartingBackend = true;
  log('Đang khởi động lại backend...');
  try {
    const current = backendProc;
    backendProc = null;
    await killProcessTree(current);
    if (!isShuttingDown) {
      startBackend();
    }
  } finally {
    isRestartingBackend = false;
  }
}

async function shutdown(exitCode = 0) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  restoreTerminal();
  log('Đang dừng backend và web...');
  const currentBackend = backendProc;
  const currentWeb = webProc;
  backendProc = null;
  webProc = null;
  await Promise.all([
    killProcessTree(currentBackend),
    killProcessTree(currentWeb),
  ]);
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

  // Hỗ trợ chế độ piped / non-TTY: gõ "r" + Enter để khởi động lại backend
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
startWeb();
