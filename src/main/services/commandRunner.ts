import { execFile, spawn, type ChildProcess } from 'child_process';
import type { OperationEvent, OperationKind, OperationOutputChunk } from '../../shared/types';

export interface CommandCaptureResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  error?: Error;
}

export interface StreamingCallbacks {
  onEvent?: (event: OperationEvent) => void;
  onOutput?: (chunk: OperationOutputChunk) => void;
}

const activeProcesses = new Map<string, ChildProcess>();

/**
 * Execute a short-lived command without a shell and capture stdout/stderr.
 */
export function runCommandCapture(
  executable: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}
): Promise<CommandCaptureResult> {
  const { cwd, env, timeoutMs = 15000 } = options;

  return new Promise((resolve) => {
    execFile(
      executable,
      args,
      {
        cwd,
        env: env ?? process.env,
        timeout: timeoutMs,
        maxBuffer: 16 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const exitCode =
          error && typeof (error as NodeJS.ErrnoException & { code?: unknown }).code === 'number'
            ? ((error as unknown as { code: number }).code)
            : error
              ? 1
              : 0;

        resolve({
          stdout: stdout ?? '',
          stderr: stderr ?? '',
          exitCode,
          error: error ?? undefined,
        });
      }
    );
  });
}

/**
 * Parse a user-provided pip package specification / flags string into discrete argv tokens
 * without invoking a shell. Supports quoted local paths and standard pip operators.
 */
export function parsePipSpecArgs(rawInput: string): string[] {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Package specification cannot be empty.');
  }
  if (/[\r\n\0]/.test(trimmed)) {
    throw new Error('Package specification contains invalid newline or null characters.');
  }
  // Reject obvious shell metacharacters outside quotes that could indicate pasted shell commands
  const args: string[] = [];
  let current = '';
  let quoteChar: '"' | "'" | null = null;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (quoteChar) {
      if (ch === quoteChar) {
        quoteChar = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quoteChar = ch;
      continue;
    }

    if (/\s/.test(ch)) {
      if (current.length > 0) {
        args.push(current);
        current = '';
      }
      continue;
    }

    if (ch === ';' || ch === '&' || ch === '|' || ch === '`') {
      throw new Error(
        `Unexpected shell character "${ch}" in package specification. Enter pip specs or flags only (e.g. requests, django==5.1.2, ./local-pkg).`
      );
    }

    current += ch;
  }

  if (quoteChar !== null) {
    throw new Error('Unclosed quote in package specification.');
  }

  if (current.length > 0) {
    args.push(current);
  }

  if (args.length === 0) {
    throw new Error('Package specification cannot be empty.');
  }

  return args;
}

/**
 * Translate raw pip / OS errors into clear, actionable user-facing diagnostics.
 */
export function classifyPipError(rawOutput: string, exitCode: number | null): string {
  const text = rawOutput.trim();
  const lower = text.toLowerCase();

  if (lower.includes('enoent') || lower.includes('cannot find the file') || lower.includes('no such file or directory')) {
    return 'Python executable or target path was not found. The environment may be broken or moved.';
  }
  if (lower.includes('no module named pip')) {
    return 'pip is not installed in this Python environment. Try running "python -m ensurepip --upgrade" or recreate the virtual environment.';
  }
  if (lower.includes('externally-managed-environment')) {
    return 'This system Python is externally managed (PEP 668). Use a virtual environment instead of modifying the system Python.';
  }
  if (
    lower.includes('access is denied') ||
    lower.includes('winerror 5') ||
    lower.includes('permissionerror') ||
    lower.includes('permission denied') ||
    lower.includes('eacces')
  ) {
    return 'Permission denied while modifying this environment. Global/system installations may be protected; prefer a virtual environment or run with appropriate permissions.';
  }
  if (
    lower.includes('newconnectionerror') ||
    lower.includes('nameresolutionerror') ||
    lower.includes('getaddrinfo failed') ||
    lower.includes('connectionerror') ||
    lower.includes('readtimeouterror') ||
    lower.includes('timed out') ||
    lower.includes('network is unreachable')
  ) {
    return 'Network error while contacting PyPI. Check your internet connection, proxy, or firewall settings.';
  }
  if (lower.includes('invalid requirement')) {
    return 'Invalid package specification syntax. Examples: requests, django==5.1.2, pandas>=2.0.';
  }
  if (lower.includes('could not find a version that satisfies the requirement') || lower.includes('no matching distribution found')) {
    return 'No matching package or version was found on PyPI for this Python version/platform.';
  }
  if (lower.includes('ssl') && lower.includes('certificate')) {
    return 'SSL certificate verification failed while connecting to PyPI.';
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const errorLine = [...lines].reverse().find((l) => l.toLowerCase().startsWith('error:')) ?? lines[lines.length - 1];
  return errorLine || `Command failed with exit code ${exitCode ?? 'unknown'}.`;
}

/**
 * Run a long-running command via child_process.spawn (shell: false) with live output streaming and cancellation.
 */
export function runStreamingCommand(
  params: {
    operationId: string;
    kind: OperationKind;
    title: string;
    executable: string;
    args: string[];
    envId?: string;
    envName?: string;
    cwd?: string;
    env?: NodeJS.ProcessEnv;
  },
  callbacks: StreamingCallbacks
): Promise<{ success: boolean; exitCode: number | null; stdout: string; stderr: string; errorMessage?: string }> {
  const { operationId, kind, title, executable, args, envId, envName, cwd, env } = params;
  const startedAt = new Date().toISOString();
  const displayCommand = `"${executable}" ${args.join(' ')}`;

  callbacks.onEvent?.({
    operationId,
    kind,
    envId,
    envName,
    title,
    command: displayCommand,
    state: 'running',
    progressMessage: 'Running...',
    startedAt,
  });

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let cancelled = false;

    let child: ChildProcess;
    try {
      child = spawn(executable, args, {
        cwd,
        env: env ?? process.env,
        shell: false,
        windowsHide: true,
      });
    } catch (err) {
      const msg = classifyPipError(String(err), 1);
      callbacks.onEvent?.({
        operationId,
        kind,
        envId,
        envName,
        title,
        command: displayCommand,
        state: 'error',
        errorMessage: msg,
        exitCode: 1,
        startedAt,
        finishedAt: new Date().toISOString(),
      });
      resolve({ success: false, exitCode: 1, stdout, stderr, errorMessage: msg });
      return;
    }

    activeProcesses.set(operationId, child);

    child.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stdout += text;
      callbacks.onOutput?.({
        operationId,
        stream: 'stdout',
        text,
        timestamp: new Date().toISOString(),
      });
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stderr += text;
      callbacks.onOutput?.({
        operationId,
        stream: 'stderr',
        text,
        timestamp: new Date().toISOString(),
      });
    });

    child.on('error', (err) => {
      activeProcesses.delete(operationId);
      const combined = `${stderr}\n${err.message}`;
      const errorMessage = classifyPipError(combined, 1);
      callbacks.onEvent?.({
        operationId,
        kind,
        envId,
        envName,
        title,
        command: displayCommand,
        state: 'error',
        errorMessage,
        exitCode: 1,
        startedAt,
        finishedAt: new Date().toISOString(),
      });
      resolve({ success: false, exitCode: 1, stdout, stderr: combined, errorMessage });
    });

    child.on('close', (code, signal) => {
      activeProcesses.delete(operationId);
      const finishedAt = new Date().toISOString();

      if (cancelled || signal === 'SIGTERM' || signal === 'SIGKILL') {
        callbacks.onEvent?.({
          operationId,
          kind,
          envId,
          envName,
          title,
          command: displayCommand,
          state: 'cancelled',
          progressMessage: 'Cancelled by user',
          exitCode: code,
          startedAt,
          finishedAt,
        });
        resolve({ success: false, exitCode: code, stdout, stderr, errorMessage: 'Operation cancelled.' });
        return;
      }

      if (code === 0) {
        callbacks.onEvent?.({
          operationId,
          kind,
          envId,
          envName,
          title,
          command: displayCommand,
          state: 'success',
          progressMessage: 'Completed',
          exitCode: 0,
          startedAt,
          finishedAt,
        });
        resolve({ success: true, exitCode: 0, stdout, stderr });
      } else {
        const errorMessage = classifyPipError(`${stderr}\n${stdout}`, code);
        callbacks.onEvent?.({
          operationId,
          kind,
          envId,
          envName,
          title,
          command: displayCommand,
          state: 'error',
          errorMessage,
          exitCode: code,
          startedAt,
          finishedAt,
        });
        resolve({ success: false, exitCode: code, stdout, stderr, errorMessage });
      }
    });

    // Attach cancellation marker via process close event hook
    child.once('venvVaultCancel' as never, () => {
      cancelled = true;
    });
  });
}

/**
 * Cancel an active streaming operation by its operationId.
 */
export function cancelStreamingCommand(operationId: string): boolean {
  const proc = activeProcesses.get(operationId);
  if (!proc) return false;
  proc.emit('venvVaultCancel');
  if (process.platform === 'win32' && proc.pid) {
    execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }, () => {
      try {
        proc.kill();
      } catch {
        // ignore if already exited
      }
    });
  } else {
    proc.kill('SIGTERM');
  }
  return true;
}
