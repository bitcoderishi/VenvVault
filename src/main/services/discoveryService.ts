import { createHash } from 'crypto';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type {
  AppSettings,
  EnvironmentType,
  PythonEnvironment,
} from '../../shared/types';
import { runCommandCapture } from './commandRunner';

export interface CandidateEnvironment {
  executablePath?: string;
  rootPath?: string;
  source: string;
  isDefaultHint?: boolean;
  isConda?: boolean;
  condaName?: string;
}

export interface PythonProbeResult {
  executable: string;
  prefix: string;
  basePrefix: string;
  version: string;
  architecture: string;
  pipVersion: string | null;
  packageCount: number;
  sitePackagesPath: string;
  isVenv: boolean;
}

const PROBE_SCRIPT = `
import json, platform, site, sys
from importlib import metadata

try:
    pip_ver = metadata.version("pip")
except Exception:
    pip_ver = None

try:
    dists = list(metadata.distributions())
    pkg_count = len(dists)
except Exception:
    pkg_count = 0

try:
    sp_list = site.getsitepackages()
    sp = sp_list[-1] if sp_list else ""
except Exception:
    sp = ""

print(json.dumps({
    "executable": sys.executable,
    "prefix": sys.prefix,
    "basePrefix": getattr(sys, "base_prefix", sys.prefix),
    "version": platform.python_version(),
    "architecture": platform.machine() or platform.architecture()[0],
    "pipVersion": pip_ver,
    "packageCount": pkg_count,
    "sitePackagesPath": sp,
    "isVenv": sys.prefix != getattr(sys, "base_prefix", sys.prefix)
}))
`.trim();

const IGNORED_SCAN_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  '__pycache__',
  'site-packages',
  'dist-packages',
  '.tox',
  '.nox',
  '.mypy_cache',
  '.pytest_cache',
  '.ruff_cache',
  'dist',
  'build',
  '.next',
  '.turbo',
  'target',
  'Library',
  'AppData',
  '$Recycle.Bin',
  'System Volume Information',
]);

/**
 * Returns true if path is a Windows Store Python App Execution Alias stub
 * (which is a 0-byte reparse point under Microsoft\WindowsApps that launches the Microsoft Store).
 */
export function isWindowsAppsAlias(filePath: string): boolean {
  const normalized = filePath.replace(/\//g, '\\').toLowerCase();
  return normalized.includes('\\microsoft\\windowsapps\\python');
}

/**
 * Parse `py -0p` output into candidate Python executables.
 */
export function parsePyLauncherOutput(
  stdout: string
): Array<{ executablePath: string; isDefault: boolean; tag: string }> {
  const results: Array<{ executablePath: string; isDefault: boolean; tag: string }> = [];
  const lines = stdout.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.startsWith('-')) continue;
    // Examples:
    // -V:3.14 *        C:\Users\...\python.exe
    // -3.11-64         C:\Python311\python.exe
    const match = line.match(/^([^\s]+)\s+(\*\s+)?(.+?\.exe)$/i);
    if (match) {
      const exe = match[3].trim();
      if (!isWindowsAppsAlias(exe)) {
        results.push({
          tag: match[1],
          isDefault: Boolean(match[2]),
          executablePath: exe,
        });
      }
    }
  }
  return results;
}

/**
 * Parse key = value pairs from a pyvenv.cfg file.
 */
export function parsePyvenvCfg(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim();
    result[key] = val;
  }
  return result;
}

/**
 * Build a deterministic, URL-safe environment ID from its canonical root or executable path.
 */
export function makeEnvId(canonicalPath: string): string {
  return createHash('sha1').update(canonicalPath.toLowerCase()).digest('hex').slice(0, 12);
}

/**
 * Classify environment type cleanly.
 */
export function classifyEnvironmentType(params: {
  rootPath: string;
  executablePath: string;
  isVenv: boolean;
  pyvenvCfg?: Record<string, string>;
  isConda?: boolean;
  platform?: NodeJS.Platform;
}): EnvironmentType {
  const { rootPath, executablePath, isVenv, pyvenvCfg, isConda, platform = process.platform } = params;
  const lowerRoot = rootPath.toLowerCase().replace(/\\/g, '/');
  const lowerExe = executablePath.toLowerCase().replace(/\\/g, '/');

  if (isConda) return 'conda';
  if (pyvenvCfg && 'uv' in pyvenvCfg) return 'uv';
  if (lowerRoot.includes('/pypoetry/cache/virtualenvs') || lowerRoot.includes('/poetry/virtualenvs')) {
    return 'poetry';
  }
  if (isVenv || pyvenvCfg) {
    if (pyvenvCfg && !('include-system-site-packages' in pyvenvCfg) && 'virtualenv' in pyvenvCfg) {
      return 'virtualenv';
    }
    return 'venv';
  }
  if (lowerRoot.includes('/.pyenv/') || lowerRoot.includes('/pyenv-win/')) {
    return 'pyenv';
  }
  if (lowerRoot.includes('/uv/python/')) {
    return 'uv';
  }

  if (platform === 'win32') {
    const userPrograms = path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Python').toLowerCase().replace(/\\/g, '/');
    if (lowerRoot.startsWith(userPrograms) || lowerExe.includes('/scoop/')) {
      return 'user';
    }
    return 'global';
  }

  if (lowerRoot.startsWith('/usr/') || lowerRoot.startsWith('/system/') || lowerRoot === '/') {
    return 'system';
  }
  if (lowerRoot.startsWith(os.homedir().toLowerCase().replace(/\\/g, '/'))) {
    return 'user';
  }
  return 'global';
}

/**
 * Determine whether an environment is a protected global/system/base Python
 * that should trigger a warning before modification and disallow deletion.
 */
export function isProtectedGlobalEnvironment(type: EnvironmentType): boolean {
  return type === 'global' || type === 'system' || type === 'user' || type === 'pyenv';
}

/**
 * Derive a clean human-readable display name for an environment.
 */
export function deriveEnvironmentName(params: {
  type: EnvironmentType;
  rootPath: string;
  pythonVersion: string;
  condaName?: string;
}): string {
  const { type, rootPath, pythonVersion, condaName } = params;
  if (type === 'conda') {
    return condaName ? `conda:${condaName}` : `conda (${path.basename(rootPath)})`;
  }
  if (type === 'venv' || type === 'virtualenv' || type === 'poetry' || type === 'uv') {
    const base = path.basename(rootPath);
    if (base === '.venv' || base === 'venv' || base === 'env') {
      const parent = path.basename(path.dirname(rootPath));
      return parent ? `${parent}/${base}` : base;
    }
    return base;
  }
  const label = type === 'system' ? 'System Python' : type === 'user' ? 'User Python' : 'Global Python';
  return pythonVersion && pythonVersion !== 'unknown' ? `${label} ${pythonVersion}` : label;
}

/**
 * Resolve expected Python executable inside a virtual environment root directory.
 */
export async function findPythonInEnvRoot(
  rootPath: string,
  platform: NodeJS.Platform = process.platform
): Promise<string | null> {
  const candidates =
    platform === 'win32'
      ? [
          path.join(rootPath, 'Scripts', 'python.exe'),
          path.join(rootPath, 'python.exe'),
        ]
      : [
          path.join(rootPath, 'bin', 'python3'),
          path.join(rootPath, 'bin', 'python'),
        ];

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile() && stat.size > 0 && !isWindowsAppsAlias(candidate)) {
        return candidate;
      }
    } catch {
      // continue
    }
  }
  return null;
}

/**
 * Safely compute directory size in bytes without following external symlinks.
 */
export async function computeDirectorySizeBytes(dirPath: string): Promise<number> {
  let total = 0;
  const stack: string[] = [dirPath];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const full = path.join(current, entry.name);
      try {
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile()) {
          const st = await fs.stat(full);
          total += st.size;
        }
      } catch {
        // ignore permission/transient file errors
      }
    }
  }

  return total;
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export class DiscoveryService {
  private readonly platform: NodeJS.Platform;

  constructor(platform: NodeJS.Platform = process.platform) {
    this.platform = platform;
  }

  async discoverAll(
    settings: AppSettings,
    activeSessionEnvIds: Set<string> = new Set()
  ): Promise<PythonEnvironment[]> {
    const candidates: CandidateEnvironment[] = [];
    const brokenRoots = new Map<string, { rootPath: string; source: string; pyvenvCfg?: Record<string, string> }>();
    const condaMap = new Map<string, { name: string; isBase: boolean }>();

    // Run independent discovery probes concurrently
    const [systemCandidates, condaCandidates, folderFindings] = await Promise.all([
      this.discoverSystemAndUserPythons(),
      this.discoverCondaEnvs(condaMap),
      this.discoverFolderEnvs(settings),
    ]);

    candidates.push(...systemCandidates, ...condaCandidates);

    for (const item of folderFindings) {
      if (item.executablePath) {
        candidates.push({
          executablePath: item.executablePath,
          rootPath: item.rootPath,
          source: item.source,
        });
      } else {
        brokenRoots.set(path.resolve(item.rootPath).toLowerCase(), {
          rootPath: item.rootPath,
          source: item.source,
          pyvenvCfg: item.pyvenvCfg,
        });
      }
    }

    // Deduplicate candidate executables using realpath when available
    const uniqueByExe = new Map<string, CandidateEnvironment>();
    for (const cand of candidates) {
      if (!cand.executablePath) continue;
      if (isWindowsAppsAlias(cand.executablePath)) continue;

      let resolvedExe = path.resolve(cand.executablePath);
      try {
        const stat = await fs.stat(resolvedExe);
        if (!stat.isFile() || stat.size === 0) continue;
        // On POSIX, python3 symlink in venv points to base python, so keep venv path!
        if (this.platform === 'win32') {
          resolvedExe = await fs.realpath(resolvedExe).catch(() => resolvedExe);
        }
      } catch {
        continue;
      }

      const key = resolvedExe.toLowerCase();
      const existing = uniqueByExe.get(key);
      if (!existing) {
        uniqueByExe.set(key, { ...cand, executablePath: resolvedExe });
      } else {
        if (cand.isDefaultHint) existing.isDefaultHint = true;
        if (cand.isConda) {
          existing.isConda = true;
          existing.condaName = cand.condaName ?? existing.condaName;
        }
      }
    }

    const dedupedCandidates = Array.from(uniqueByExe.values());
    const probedEnvs = await runWithConcurrency(dedupedCandidates, 6, (cand) =>
      this.probeCandidate(cand, condaMap, activeSessionEnvIds)
    );

    // Deduplicate again by canonical prefix/rootPath (e.g. python.exe vs python3.exe in same dir)
    const finalByRoot = new Map<string, PythonEnvironment>();
    for (const env of probedEnvs) {
      if (!env) continue;
      const rootKey = path.resolve(env.rootPath).toLowerCase();
      const existing = finalByRoot.get(rootKey);
      if (!existing) {
        finalByRoot.set(rootKey, env);
      } else {
        if (env.isDefault) existing.isDefault = true;
        if (env.isActive) existing.isActive = true;
      }
    }

    // Add broken virtual environments not already represented
    for (const [rootKey, broken] of brokenRoots.entries()) {
      if (finalByRoot.has(rootKey)) continue;
      const envId = makeEnvId(path.resolve(broken.rootPath));
      const pyVer = broken.pyvenvCfg?.version ?? broken.pyvenvCfg?.version_info ?? 'unknown';
      const name = deriveEnvironmentName({
        type: 'venv',
        rootPath: broken.rootPath,
        pythonVersion: pyVer,
      });
      finalByRoot.set(rootKey, {
        id: envId,
        name,
        displayPath: broken.rootPath,
        rootPath: broken.rootPath,
        executablePath:
          this.platform === 'win32'
            ? path.join(broken.rootPath, 'Scripts', 'python.exe')
            : path.join(broken.rootPath, 'bin', 'python'),
        binDir:
          this.platform === 'win32'
            ? path.join(broken.rootPath, 'Scripts')
            : path.join(broken.rootPath, 'bin'),
        type: 'venv',
        pythonVersion: pyVer,
        pipVersion: null,
        architecture: 'unknown',
        packageCount: 0,
        outdatedCount: null,
        lastUpdateCheck: null,
        isActive: false,
        isDefault: false,
        isProtected: false,
        health: 'broken',
        healthMessage:
          'Python interpreter inside this virtual environment is missing or failed to launch.',
        pyvenvCfg: broken.pyvenvCfg,
        diskUsageBytes: null,
        discoveredFrom: broken.source,
      });
    }

    const envs = Array.from(finalByRoot.values());
    envs.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (a.health === 'broken' && b.health !== 'broken') return 1;
      if (a.health !== 'broken' && b.health === 'broken') return -1;
      if (a.isProtected !== b.isProtected) return a.isProtected ? 1 : -1;
      return a.name.localeCompare(b.name);
    });

    return envs;
  }

  private async probeCandidate(
    cand: CandidateEnvironment,
    condaMap: Map<string, { name: string; isBase: boolean }>,
    activeSessionEnvIds: Set<string>
  ): Promise<PythonEnvironment | null> {
    const exePath = cand.executablePath!;
    const res = await runCommandCapture(exePath, ['-c', PROBE_SCRIPT], { timeoutMs: 8000 });

    if (res.exitCode !== 0 || !res.stdout.trim()) {
      // If it looks like a venv folder, mark broken rather than silently hiding
      const rootGuess = cand.rootPath ?? path.dirname(path.dirname(exePath));
      const cfgPath = path.join(rootGuess, 'pyvenv.cfg');
      const cfg = await fs.readFile(cfgPath, 'utf8').then(parsePyvenvCfg).catch(() => undefined);
      if (cfg) {
        return {
          id: makeEnvId(path.resolve(rootGuess)),
          name: deriveEnvironmentName({
            type: 'venv',
            rootPath: rootGuess,
            pythonVersion: cfg.version ?? 'unknown',
          }),
          displayPath: rootGuess,
          rootPath: rootGuess,
          executablePath: exePath,
          binDir: path.dirname(exePath),
          type: 'venv',
          pythonVersion: cfg.version ?? 'unknown',
          pipVersion: null,
          architecture: 'unknown',
          packageCount: 0,
          outdatedCount: null,
          lastUpdateCheck: null,
          isActive: false,
          isDefault: false,
          isProtected: false,
          health: 'broken',
          healthMessage: res.stderr.trim() || 'Interpreter failed to execute.',
          pyvenvCfg: cfg,
          diskUsageBytes: null,
          discoveredFrom: cand.source,
        };
      }
      return null;
    }

    let probe: PythonProbeResult;
    try {
      probe = JSON.parse(res.stdout.trim()) as PythonProbeResult;
    } catch {
      return null;
    }

    const rootPath = path.resolve(probe.prefix);
    const cfgPath = path.join(rootPath, 'pyvenv.cfg');
    const pyvenvCfg = await fs.readFile(cfgPath, 'utf8').then(parsePyvenvCfg).catch(() => undefined);
    const condaMeta = condaMap.get(rootPath.toLowerCase());
    const hasCondaMeta =
      Boolean(condaMeta) ||
      Boolean(cand.isConda) ||
      (await fs
        .stat(path.join(rootPath, 'conda-meta'))
        .then((s) => s.isDirectory())
        .catch(() => false));

    const type = classifyEnvironmentType({
      rootPath,
      executablePath: probe.executable || exePath,
      isVenv: probe.isVenv,
      pyvenvCfg,
      isConda: hasCondaMeta,
      platform: this.platform,
    });

    const envId = makeEnvId(rootPath);
    const activeEnvPrefix = (process.env.VIRTUAL_ENV || process.env.CONDA_PREFIX || '').toLowerCase();
    const isActive =
      activeSessionEnvIds.has(envId) ||
      (activeEnvPrefix.length > 0 && path.resolve(activeEnvPrefix).toLowerCase() === rootPath.toLowerCase());

    const binDir = path.dirname(probe.executable || exePath);
    const name = deriveEnvironmentName({
      type,
      rootPath,
      pythonVersion: probe.version,
      condaName: condaMeta?.name ?? cand.condaName,
    });

    return {
      id: envId,
      name,
      displayPath: rootPath,
      rootPath,
      executablePath: probe.executable || exePath,
      binDir,
      type,
      pythonVersion: probe.version,
      pipVersion: probe.pipVersion,
      architecture: probe.architecture,
      packageCount: probe.packageCount,
      outdatedCount: null,
      lastUpdateCheck: null,
      isActive,
      isDefault: Boolean(cand.isDefaultHint),
      isProtected: isProtectedGlobalEnvironment(type),
      health: probe.pipVersion ? 'healthy' : 'no-pip',
      healthMessage: probe.pipVersion
        ? undefined
        : 'pip is not installed in this environment. You can still inspect it or install pip with ensurepip.',
      basePrefix: probe.basePrefix,
      sitePackagesPath: probe.sitePackagesPath || undefined,
      pyvenvCfg,
      diskUsageBytes: null,
      discoveredFrom: cand.source,
    };
  }

  private async discoverSystemAndUserPythons(): Promise<CandidateEnvironment[]> {
    const found: CandidateEnvironment[] = [];

    if (this.platform === 'win32') {
      // 1. Python Launcher `py -0p`
      const pyRes = await runCommandCapture('py', ['-0p'], { timeoutMs: 5000 });
      if (pyRes.exitCode === 0) {
        for (const item of parsePyLauncherOutput(pyRes.stdout)) {
          found.push({
            executablePath: item.executablePath,
            source: 'Windows py launcher',
            isDefaultHint: item.isDefault,
          });
        }
      }

      // 2. `where.exe python` & `where.exe python3`
      for (const cmd of ['python', 'python3']) {
        const whereRes = await runCommandCapture('where.exe', [cmd], { timeoutMs: 4000 });
        if (whereRes.exitCode === 0) {
          const lines = whereRes.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          lines.forEach((exe, idx) => {
            if (!isWindowsAppsAlias(exe)) {
              found.push({
                executablePath: exe,
                source: 'PATH (where.exe)',
                isDefaultHint: cmd === 'python' && idx === 0,
              });
            }
          });
        }
      }

      // 3. Standard Windows installation directories
      const home = os.homedir();
      const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
      const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
      const programFiles = process.env.ProgramFiles || 'C:\\Program Files';

      const dirRoots = [
        path.join(localAppData, 'Programs', 'Python'),
        path.join(home, '.pyenv', 'pyenv-win', 'versions'),
        path.join(appData, 'uv', 'python'),
        path.join(localAppData, 'uv', 'python'),
        programFiles,
        'C:\\',
      ];

      for (const dir of dirRoots) {
        const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          const lower = entry.name.toLowerCase();
          if (
            dir === 'C:\\' ||
            dir === programFiles
              ? lower.startsWith('python')
              : true
          ) {
            const candidate = path.join(dir, entry.name, 'python.exe');
            found.push({ executablePath: candidate, source: `Standard directory (${dir})` });
          }
        }
      }
    } else {
      // macOS & Linux
      for (const cmd of ['python3', 'python']) {
        const whichRes = await runCommandCapture('which', ['-a', cmd], { timeoutMs: 4000 });
        if (whichRes.exitCode === 0) {
          const lines = whichRes.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          lines.forEach((exe, idx) => {
            found.push({
              executablePath: exe,
              source: 'PATH (which)',
              isDefaultHint: cmd === 'python3' && idx === 0,
            });
          });
        }
      }

      const staticBins = [
        '/usr/bin/python3',
        '/usr/local/bin/python3',
        '/opt/homebrew/bin/python3',
      ];
      for (const exe of staticBins) {
        found.push({ executablePath: exe, source: 'System bin' });
      }

      const home = os.homedir();
      const versionDirs = [
        '/Library/Frameworks/Python.framework/Versions',
        path.join(home, '.pyenv', 'versions'),
        path.join(home, '.local', 'share', 'uv', 'python'),
      ];
      for (const vdir of versionDirs) {
        const entries = await fs.readdir(vdir, { withFileTypes: true }).catch(() => []);
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          found.push({
            executablePath: path.join(vdir, entry.name, 'bin', 'python3'),
            source: `Version manager (${vdir})`,
          });
          found.push({
            executablePath: path.join(vdir, entry.name, 'bin', 'python'),
            source: `Version manager (${vdir})`,
          });
        }
      }
    }

    return found;
  }

  private async discoverCondaEnvs(
    condaMap: Map<string, { name: string; isBase: boolean }>
  ): Promise<CandidateEnvironment[]> {
    const found: CandidateEnvironment[] = [];
    const home = os.homedir();
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');

    const condaBins =
      this.platform === 'win32'
        ? [
            'conda',
            path.join(home, 'miniconda3', 'Scripts', 'conda.exe'),
            path.join(home, 'anaconda3', 'Scripts', 'conda.exe'),
            path.join(home, 'miniforge3', 'Scripts', 'conda.exe'),
            path.join(localAppData, 'miniconda3', 'Scripts', 'conda.exe'),
            path.join(localAppData, 'anaconda3', 'Scripts', 'conda.exe'),
            'C:\\ProgramData\\miniconda3\\Scripts\\conda.exe',
            'C:\\ProgramData\\anaconda3\\Scripts\\conda.exe',
          ]
        : [
            'conda',
            path.join(home, 'miniconda3', 'bin', 'conda'),
            path.join(home, 'anaconda3', 'bin', 'conda'),
            path.join(home, 'miniforge3', 'bin', 'conda'),
            '/opt/homebrew/Caskroom/miniconda/base/bin/conda',
            '/opt/conda/bin/conda',
          ];

    for (const condaExe of condaBins) {
      const res = await runCommandCapture(condaExe, ['info', '--json'], { timeoutMs: 6000 });
      if (res.exitCode !== 0 || !res.stdout.trim()) continue;
      try {
        const info = JSON.parse(res.stdout) as {
          envs?: string[];
          root_prefix?: string;
        };
        const envDirs = info.envs ?? [];
        for (const envDir of envDirs) {
          const resolved = path.resolve(envDir);
          const isBase = info.root_prefix
            ? path.resolve(info.root_prefix).toLowerCase() === resolved.toLowerCase()
            : false;
          const condaName = isBase ? 'base' : path.basename(resolved);
          condaMap.set(resolved.toLowerCase(), { name: condaName, isBase });
          const py =
            this.platform === 'win32'
              ? path.join(resolved, 'python.exe')
              : path.join(resolved, 'bin', 'python');
          found.push({
            executablePath: py,
            rootPath: resolved,
            source: 'Conda',
            isConda: true,
            condaName,
          });
        }
        break; // One working conda binary returns all registered envs
      } catch {
        // ignore invalid json
      }
    }

    return found;
  }

  private async discoverFolderEnvs(
    settings: AppSettings
  ): Promise<
    Array<{
      rootPath: string;
      executablePath: string | null;
      source: string;
      pyvenvCfg?: Record<string, string>;
    }>
  > {
    const home = os.homedir();
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');

    const rootsToScan: Array<{ dir: string; maxDepth: number; source: string }> = [
      { dir: settings.defaultVenvFolder, maxDepth: 2, source: 'Default venv folder' },
      { dir: path.join(home, '.virtualenvs'), maxDepth: 2, source: '~/.virtualenvs' },
      { dir: path.join(home, '.venvs'), maxDepth: 2, source: '~/.venvs' },
      { dir: path.join(home, 'Envs'), maxDepth: 2, source: '~/Envs' },
      { dir: path.join(home, 'venv'), maxDepth: 2, source: '~/venv' },
      { dir: path.join(home, '.local', 'share', 'virtualenvs'), maxDepth: 2, source: 'Pipenv virtualenvs' },
      { dir: path.join(localAppData, 'pypoetry', 'Cache', 'virtualenvs'), maxDepth: 2, source: 'Poetry virtualenvs' },
      { dir: path.join(home, '.cache', 'pypoetry', 'virtualenvs'), maxDepth: 2, source: 'Poetry virtualenvs' },
    ];

    if (settings.scanCommonProjectFolders) {
      const commonProjectDirs = [
        path.join(home, 'Projects'),
        path.join(home, 'repos'),
        path.join(home, 'workspace'),
        path.join(home, 'dev'),
        path.join(home, 'code'),
        path.join(home, 'Documents', 'Projects'),
        path.join(home, 'Desktop'),
        process.cwd(),
      ];
      for (const dir of commonProjectDirs) {
        rootsToScan.push({
          dir,
          maxDepth: settings.maxScanDepth,
          source: `Project scan (${dir})`,
        });
      }
    }

    for (const customDir of settings.customScanFolders) {
      rootsToScan.push({
        dir: customDir,
        maxDepth: settings.maxScanDepth,
        source: `Custom folder (${customDir})`,
      });
    }

    // Deduplicate scan roots
    const seenRoots = new Set<string>();
    const uniqueRoots = rootsToScan.filter((r) => {
      const norm = path.resolve(r.dir).toLowerCase();
      if (seenRoots.has(norm)) return false;
      seenRoots.add(norm);
      return true;
    });

    const discovered: Array<{
      rootPath: string;
      executablePath: string | null;
      source: string;
      pyvenvCfg?: Record<string, string>;
    }> = [];
    const seenEnvRoots = new Set<string>();

    const scanDir = async (dir: string, depth: number, maxDepth: number, source: string) => {
      if (depth > maxDepth) return;
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }

      const hasPyvenvCfg = entries.some((e) => e.isFile() && e.name === 'pyvenv.cfg');
      const hasCondaMeta = entries.some((e) => e.isDirectory() && e.name === 'conda-meta');
      const hasScriptsOrBin = entries.some(
        (e) => e.isDirectory() && (e.name === 'Scripts' || e.name === 'bin')
      );

      if (hasPyvenvCfg || hasCondaMeta) {
        const normRoot = path.resolve(dir).toLowerCase();
        if (!seenEnvRoots.has(normRoot)) {
          seenEnvRoots.add(normRoot);
          const exe = await findPythonInEnvRoot(dir, this.platform);
          const pyvenvCfg = hasPyvenvCfg
            ? await fs
                .readFile(path.join(dir, 'pyvenv.cfg'), 'utf8')
                .then(parsePyvenvCfg)
                .catch(() => undefined)
            : undefined;
          discovered.push({
            rootPath: path.resolve(dir),
            executablePath: exe,
            source,
            pyvenvCfg,
          });
        }
        return; // Don't recurse inside a discovered environment
      }

      // Also detect virtualenv without pyvenv.cfg (older virtualenv) if it has Scripts/python.exe + Lib/site-packages
      if (hasScriptsOrBin && depth > 0) {
        const lowerName = path.basename(dir).toLowerCase();
        if (lowerName === '.venv' || lowerName === 'venv' || lowerName === 'env' || lowerName.includes('venv')) {
          const exe = await findPythonInEnvRoot(dir, this.platform);
          if (exe) {
            const normRoot = path.resolve(dir).toLowerCase();
            if (!seenEnvRoots.has(normRoot)) {
              seenEnvRoots.add(normRoot);
              discovered.push({
                rootPath: path.resolve(dir),
                executablePath: exe,
                source,
              });
            }
            return;
          }
        }
      }

      if (depth === maxDepth) return;

      const subDirs = entries.filter(
        (e) => e.isDirectory() && !e.isSymbolicLink() && !IGNORED_SCAN_DIRS.has(e.name)
      );

      await Promise.all(
        subDirs.map((sub) => scanDir(path.join(dir, sub.name), depth + 1, maxDepth, source))
      );
    };

    await Promise.all(uniqueRoots.map((r) => scanDir(r.dir, 0, r.maxDepth, r.source)));
    return discovered;
  }
}
