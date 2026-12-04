import { spawn as spawnChild, type ChildProcessWithoutNullStreams } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { PythonEnvironment, TerminalSessionInfo } from '../../shared/types';

interface PtyInstance {
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: () => void;
  onData: (cb: (data: string) => void) => void;
  onExit: (cb: (ev: { exitCode: number }) => void) => void;
}

interface ManagedSession {
  envId: string;
  env: PythonEnvironment;
  backend: 'pty' | 'shell';
  shellName: string;
  buffer: string;
  pty?: PtyInstance;
  child?: ChildProcessWithoutNullStreams;
  active: boolean;
}

const MAX_BUFFER_CHARS = 180_000;

/**
 * Build environment variables that explicitly activate the selected Python environment
 * by prepending its bin/Scripts directory (and root dir on Windows) to PATH.
 */
export function buildActivatedEnvVars(
  env: PythonEnvironment,
  baseEnv: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): Record<string, string> {
  const result: Record<string, string> = {};
  let pathKey = platform === 'win32' ? 'Path' : 'PATH';
  let existingPath = '';

  for (const [k, v] of Object.entries(baseEnv)) {
    if (v === undefined) continue;
    if (k.toLowerCase() === 'path') {
      pathKey = k;
      existingPath = existingPath ? `${existingPath}${path.delimiter}${v}` : v;
      continue;
    }
    if (k.toUpperCase() === 'PYTHONHOME') {
      continue;
    }
    result[k] = v;
  }

  const prependDirs = Array.from(
    new Set(
      platform === 'win32'
        ? [env.binDir, env.rootPath]
        : [env.binDir]
    )
  ).filter(Boolean);

  result[pathKey] = [...prependDirs, existingPath].filter(Boolean).join(path.delimiter);

  if (env.type === 'conda') {
    result.CONDA_PREFIX = env.rootPath;
    result.CONDA_DEFAULT_ENV = env.name.replace(/^conda:/, '');
    delete result.VIRTUAL_ENV;
  } else if (env.type === 'venv' || env.type === 'virtualenv' || env.type === 'poetry' || env.type === 'uv') {
    result.VIRTUAL_ENV = env.rootPath;
    delete result.CONDA_PREFIX;
  } else {
    delete result.VIRTUAL_ENV;
    delete result.CONDA_PREFIX;
  }

  result.VENVVAULT_ENV_LABEL = env.name;
  result.VENVVAULT_PYTHON = env.executablePath;
  result.TERM = 'xterm-256color';

  return result;
}

/**
 * Resolve the interactive shell binary and startup args for the current OS.
 */
export function resolveShellCommand(
  platform: NodeJS.Platform = process.platform
): { shell: string; args: string[]; shellName: string; kind: 'powershell' | 'posix' } {
  if (platform === 'win32') {
    const pwsh = 'pwsh.exe';
    const winPs = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe'
    );
    const hasPwsh = fs.existsSync('C:\\Program Files\\PowerShell\\7\\pwsh.exe');
    const shell = hasPwsh ? pwsh : fs.existsSync(winPs) ? winPs : 'powershell.exe';
    return {
      shell,
      args: ['-NoLogo'],
      shellName: hasPwsh ? 'PowerShell 7' : 'PowerShell',
      kind: 'powershell',
    };
  }

  const userShell = process.env.SHELL || (platform === 'darwin' ? '/bin/zsh' : '/bin/bash');
  return {
    shell: userShell,
    args: ['-i'],
    shellName: path.basename(userShell),
    kind: 'posix',
  };
}

export class TerminalService {
  private sessions = new Map<string, ManagedSession>();
  private onDataCallback?: (envId: string, data: string) => void;
  private onExitCallback?: (envId: string, exitCode: number) => void;

  setListeners(
    onData: (envId: string, data: string) => void,
    onExit: (envId: string, exitCode: number) => void
  ): void {
    this.onDataCallback = onData;
    this.onExitCallback = onExit;
  }

  getActiveSessionEnvIds(): Set<string> {
    const ids = new Set<string>();
    for (const [id, session] of this.sessions.entries()) {
      if (session.active) ids.add(id);
    }
    return ids;
  }

  getBuffer(envId: string): string {
    return this.sessions.get(envId)?.buffer ?? '';
  }

  async createOrGetSession(env: PythonEnvironment): Promise<TerminalSessionInfo> {
    const existing = this.sessions.get(env.id);
    if (existing && existing.active) {
      return {
        envId: env.id,
        envName: env.name,
        backend: existing.backend,
        shellName: existing.shellName,
        active: true,
      };
    }

    return this.spawnSession(env);
  }

  async restartSession(env: PythonEnvironment): Promise<TerminalSessionInfo> {
    this.closeSession(env.id);
    return this.spawnSession(env);
  }

  private async spawnSession(env: PythonEnvironment): Promise<TerminalSessionInfo> {
    const { shell, args, shellName, kind } = resolveShellCommand();
    const envVars = buildActivatedEnvVars(env);
    const cwd = fs.existsSync(env.rootPath) ? env.rootPath : os.homedir();

    const appendAndEmit = (session: ManagedSession, chunk: string) => {
      session.buffer += chunk;
      if (session.buffer.length > MAX_BUFFER_CHARS) {
        session.buffer = session.buffer.slice(session.buffer.length - MAX_BUFFER_CHARS);
      }
      this.onDataCallback?.(env.id, chunk);
    };

    // Prefer @lydell/node-pty for genuine interactive PTY support
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodePty = require('@lydell/node-pty') as {
        spawn: (
          file: string,
          args: string[],
          opts: {
            name: string;
            cols: number;
            rows: number;
            cwd: string;
            env: Record<string, string>;
          }
        ) => PtyInstance;
      };

      const ptyArgs =
        kind === 'powershell'
          ? [
              '-NoLogo',
              '-NoExit',
              '-Command',
              `function global:prompt { "($($env:VENVVAULT_ENV_LABEL)) PS $($executionContext.SessionState.Path.CurrentLocation)> " }; Write-Host "[VenvVault] Activated: ${env.name.replace(/"/g, '')} (Python ${env.pythonVersion})" -ForegroundColor Cyan`,
            ]
          : args;

      const ptyProc = nodePty.spawn(shell, ptyArgs, {
        name: 'xterm-256color',
        cols: 100,
        rows: 26,
        cwd,
        env: envVars,
      });

      const session: ManagedSession = {
        envId: env.id,
        env,
        backend: 'pty',
        shellName,
        buffer: '',
        pty: ptyProc,
        active: true,
      };

      this.sessions.set(env.id, session);

      if (kind === 'posix') {
        ptyProc.write(`export PS1="(${env.name}) \\w \\$ "; clear\r`);
      }

      ptyProc.onData((data) => {
        appendAndEmit(session, data);
      });

      ptyProc.onExit(({ exitCode }) => {
        session.active = false;
        this.onExitCallback?.(env.id, exitCode);
      });

      return {
        envId: env.id,
        envName: env.name,
        backend: 'pty',
        shellName,
        active: true,
      };
    } catch {
      // Fallback to child_process interactive shell if PTY is unavailable
      const fallbackArgs = kind === 'powershell' ? ['-NoLogo', '-NoExit'] : args;
      const child = spawnChild(shell, fallbackArgs, {
        cwd,
        env: envVars,
        windowsHide: true,
      });

      const session: ManagedSession = {
        envId: env.id,
        env,
        backend: 'shell',
        shellName,
        buffer: `[VenvVault] Activated ${env.name} (${env.executablePath}) [fallback shell mode]\r\n`,
        child,
        active: true,
      };

      this.sessions.set(env.id, session);

      child.stdout.on('data', (d: Buffer) => {
        appendAndEmit(session, d.toString('utf8').replace(/\n/g, '\r\n'));
      });
      child.stderr.on('data', (d: Buffer) => {
        appendAndEmit(session, d.toString('utf8').replace(/\n/g, '\r\n'));
      });
      child.on('exit', (code) => {
        session.active = false;
        this.onExitCallback?.(env.id, code ?? 0);
      });

      return {
        envId: env.id,
        envName: env.name,
        backend: 'shell',
        shellName,
        active: true,
      };
    }
  }

  write(envId: string, data: string): void {
    const session = this.sessions.get(envId);
    if (!session || !session.active) return;
    if (session.pty) {
      session.pty.write(data);
    } else if (session.child) {
      session.child.stdin.write(data.replace(/\r/g, '\n'));
    }
  }

  resize(envId: string, cols: number, rows: number): void {
    const session = this.sessions.get(envId);
    if (!session || !session.active || !session.pty) return;
    if (cols > 0 && rows > 0) {
      session.pty.resize(cols, rows);
    }
  }

  closeSession(envId: string): void {
    const session = this.sessions.get(envId);
    if (!session) return;
    session.active = false;
    try {
      session.pty?.kill();
    } catch {
      // ignore
    }
    try {
      session.child?.kill();
    } catch {
      // ignore
    }
    this.sessions.delete(envId);
  }

  closeAll(): void {
    for (const envId of Array.from(this.sessions.keys())) {
      this.closeSession(envId);
    }
  }
}
