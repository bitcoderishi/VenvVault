import { randomUUID } from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import type {
  CreateVenvOptions,
  ExportFormat,
  InstalledPackage,
  PythonEnvironment,
} from '../../shared/types';
import {
  classifyPipError,
  parsePipSpecArgs,
  runCommandCapture,
  runStreamingCommand,
  type StreamingCallbacks,
} from './commandRunner';
import { findPythonInEnvRoot } from './discoveryService';

const LIST_PACKAGES_SCRIPT = `
import json
from importlib import metadata

items = []
seen = set()
for dist in metadata.distributions():
    try:
        meta = dist.metadata
        name = meta.get("Name") or getattr(dist, "name", None) or "unknown"
        norm = name.lower().replace("_", "-")
        if norm in seen:
            continue
        seen.add(norm)
        version = dist.version or "0.0.0"
        summary = (meta.get("Summary") or "").strip()
        home_page = (meta.get("Home-page") or "").strip() or None
        if not home_page:
            for url_entry in (meta.get_all("Project-URL") or []):
                parts = [p.strip() for p in url_entry.split(",", 1)]
                if len(parts) == 2 and parts[0].lower() in ("homepage", "home", "repository", "source", "github"):
                    home_page = parts[1]
                    break
        try:
            location = str(dist.locate_file(""))
        except Exception:
            location = ""
        try:
            installer = dist.read_text("INSTALLER")
            installer = installer.strip() if installer else None
        except Exception:
            installer = None
        requires_count = len(dist.requires or [])
        items.append({
            "name": name,
            "normalizedName": norm,
            "version": version,
            "location": location,
            "summary": summary,
            "homePage": home_page,
            "installer": installer,
            "requiresCount": requires_count,
        })
    except Exception:
        continue

items.sort(key=lambda x: x["name"].lower())
print(json.dumps(items))
`.trim();

export function normalizePackageName(name: string): string {
  return name.trim().toLowerCase().replace(/[-_.]+/g, '-');
}

export function formatPackagesExport(
  env: PythonEnvironment,
  format: ExportFormat,
  packages: InstalledPackage[],
  freezeOutput?: string
): string {
  const sorted = [...packages].sort((a, b) => a.name.localeCompare(b.name));

  if (format === 'requirements.txt') {
    if (freezeOutput && freezeOutput.trim().length > 0) {
      return freezeOutput.trim() + '\n';
    }
    return sorted.map((p) => `${p.name}==${p.version}`).join('\n') + '\n';
  }

  if (format === 'requirements.lock') {
    const header = [
      `# VenvVault Lockfile`,
      `# Generated: ${new Date().toISOString()}`,
      `# Environment: ${env.name} (${env.rootPath})`,
      `# Python: ${env.pythonVersion} (${env.architecture})`,
      `# Packages: ${sorted.length}`,
      ``,
    ].join('\n');
    const body =
      freezeOutput && freezeOutput.trim().length > 0
        ? freezeOutput.trim()
        : sorted.map((p) => `${p.name}==${p.version}`).join('\n');
    return `${header}${body}\n`;
  }

  if (format === 'json') {
    return (
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          environment: {
            name: env.name,
            type: env.type,
            pythonVersion: env.pythonVersion,
            pipVersion: env.pipVersion,
            executablePath: env.executablePath,
            rootPath: env.rootPath,
          },
          packageCount: sorted.length,
          packages: sorted,
        },
        null,
        2
      ) + '\n'
    );
  }

  // CSV
  const escapeCsv = (val: string | null | undefined): string => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = [
    ['name', 'installed_version', 'latest_version', 'update_status', 'location', 'homepage', 'summary'].join(','),
    ...sorted.map((p) =>
      [
        escapeCsv(p.name),
        escapeCsv(p.version),
        escapeCsv(p.latestVersion ?? ''),
        escapeCsv(p.updateStatus),
        escapeCsv(p.location),
        escapeCsv(p.homePage ?? ''),
        escapeCsv(p.summary),
      ].join(',')
    ),
  ];
  return rows.join('\n') + '\n';
}

export class PipService {
  async listPackages(env: PythonEnvironment): Promise<{
    packages: InstalledPackage[];
    error?: string;
  }> {
    if (env.health === 'broken') {
      return {
        packages: [],
        error: env.healthMessage || 'Cannot inspect packages: Python environment is broken.',
      };
    }

    // Fast single-shot metadata collection via importlib.metadata
    const metaRes = await runCommandCapture(env.executablePath, ['-c', LIST_PACKAGES_SCRIPT], {
      timeoutMs: 15000,
    });

    if (metaRes.exitCode === 0 && metaRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(metaRes.stdout.trim()) as Array<{
          name: string;
          normalizedName: string;
          version: string;
          location: string;
          summary: string;
          homePage: string | null;
          installer: string | null;
          requiresCount: number;
        }>;
        return {
          packages: parsed.map((p) => ({
            ...p,
            latestVersion: null,
            updateStatus: 'unknown',
          })),
        };
      } catch {
        // Fallback to pip list below
      }
    }

    // Fallback: explicit `python -m pip list --format=json`
    const pipRes = await runCommandCapture(
      env.executablePath,
      ['-m', 'pip', 'list', '--format=json'],
      { timeoutMs: 15000 }
    );

    if (pipRes.exitCode !== 0) {
      return {
        packages: [],
        error: classifyPipError(pipRes.stderr || pipRes.stdout, pipRes.exitCode),
      };
    }

    try {
      const pipList = JSON.parse(pipRes.stdout.trim()) as Array<{ name: string; version: string }>;
      return {
        packages: pipList.map((p) => ({
          name: p.name,
          normalizedName: normalizePackageName(p.name),
          version: p.version,
          latestVersion: null,
          updateStatus: 'unknown',
          location: env.sitePackagesPath ?? '',
          summary: '',
          homePage: null,
          installer: 'pip',
          requiresCount: 0,
        })),
      };
    } catch {
      return {
        packages: [],
        error: 'Failed to parse output from python -m pip list.',
      };
    }
  }

  async checkUpdates(
    env: PythonEnvironment,
    existingPackages?: InstalledPackage[]
  ): Promise<{
    packages: InstalledPackage[];
    outdatedCount: number;
    error?: string;
  }> {
    if (env.health === 'broken') {
      return {
        packages: existingPackages ?? [],
        outdatedCount: 0,
        error: env.healthMessage || 'Environment is broken.',
      };
    }

    const baseList = existingPackages ?? (await this.listPackages(env)).packages;

    const res = await runCommandCapture(
      env.executablePath,
      ['-m', 'pip', 'list', '--outdated', '--format=json'],
      { timeoutMs: 45000 }
    );

    if (res.exitCode !== 0) {
      return {
        packages: baseList.map((p) => ({ ...p, updateStatus: 'error' })),
        outdatedCount: 0,
        error: classifyPipError(res.stderr || res.stdout, res.exitCode),
      };
    }

    let outdatedItems: Array<{ name: string; version: string; latest_version: string }> = [];
    try {
      outdatedItems = JSON.parse(res.stdout.trim() || '[]');
    } catch {
      return {
        packages: baseList,
        outdatedCount: 0,
        error: 'Unexpected response from pip list --outdated.',
      };
    }

    const outdatedMap = new Map<string, string>();
    for (const item of outdatedItems) {
      outdatedMap.set(normalizePackageName(item.name), item.latest_version);
    }

    const updatedPackages: InstalledPackage[] = baseList.map((pkg) => {
      const latest = outdatedMap.get(normalizePackageName(pkg.name));
      if (latest) {
        return {
          ...pkg,
          latestVersion: latest,
          updateStatus: 'outdated',
        };
      }
      return {
        ...pkg,
        latestVersion: pkg.version,
        updateStatus: 'up-to-date',
      };
    });

    return {
      packages: updatedPackages,
      outdatedCount: outdatedItems.length,
    };
  }

  async installPackageSpec(
    env: PythonEnvironment,
    specInput: string,
    callbacks: StreamingCallbacks
  ) {
    const operationId = randomUUID();
    let parsedArgs: string[];
    try {
      parsedArgs = parsePipSpecArgs(specInput);
    } catch (err) {
      return {
        success: false,
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }

    return runStreamingCommand(
      {
        operationId,
        kind: 'install',
        envId: env.id,
        envName: env.name,
        title: `Install ${specInput.trim()}`,
        executable: env.executablePath,
        args: ['-m', 'pip', 'install', ...parsedArgs],
      },
      callbacks
    );
  }

  async uninstallPackages(
    env: PythonEnvironment,
    packageNames: string[],
    callbacks: StreamingCallbacks
  ) {
    const cleaned = packageNames.map((n) => n.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { success: false, errorMessage: 'No packages selected to uninstall.' };
    }

    const operationId = randomUUID();
    return runStreamingCommand(
      {
        operationId,
        kind: 'uninstall',
        envId: env.id,
        envName: env.name,
        title: `Uninstall ${cleaned.length === 1 ? cleaned[0] : `${cleaned.length} packages`}`,
        executable: env.executablePath,
        args: ['-m', 'pip', 'uninstall', '-y', ...cleaned],
      },
      callbacks
    );
  }

  async upgradePackages(
    env: PythonEnvironment,
    packageNames: string[],
    callbacks: StreamingCallbacks
  ) {
    const cleaned = packageNames.map((n) => n.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { success: false, errorMessage: 'No packages selected to upgrade.' };
    }

    const operationId = randomUUID();
    return runStreamingCommand(
      {
        operationId,
        kind: 'upgrade',
        envId: env.id,
        envName: env.name,
        title: `Upgrade ${cleaned.length === 1 ? cleaned[0] : `${cleaned.length} packages`}`,
        executable: env.executablePath,
        args: ['-m', 'pip', 'install', '--upgrade', ...cleaned],
      },
      callbacks
    );
  }

  async reinstallPackage(
    env: PythonEnvironment,
    packageName: string,
    version: string | undefined,
    callbacks: StreamingCallbacks
  ) {
    const targetSpec = version ? `${packageName}==${version}` : packageName;
    const operationId = randomUUID();
    return runStreamingCommand(
      {
        operationId,
        kind: version ? 'downgrade' : 'reinstall',
        envId: env.id,
        envName: env.name,
        title: version ? `Install ${targetSpec}` : `Reinstall ${packageName}`,
        executable: env.executablePath,
        args: ['-m', 'pip', 'install', '--force-reinstall', targetSpec],
      },
      callbacks
    );
  }

  async installRequirementsFile(
    env: PythonEnvironment,
    filePath: string,
    callbacks: StreamingCallbacks
  ) {
    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        return { success: false, errorMessage: 'Selected requirements path is not a file.' };
      }
    } catch {
      return { success: false, errorMessage: 'Requirements file does not exist.' };
    }

    const operationId = randomUUID();
    return runStreamingCommand(
      {
        operationId,
        kind: 'import-requirements',
        envId: env.id,
        envName: env.name,
        title: `Install from ${path.basename(filePath)}`,
        executable: env.executablePath,
        args: ['-m', 'pip', 'install', '-r', filePath],
        cwd: path.dirname(filePath),
      },
      callbacks
    );
  }

  async generateExportContent(
    env: PythonEnvironment,
    format: ExportFormat,
    packages: InstalledPackage[]
  ): Promise<string> {
    let freezeOutput: string | undefined;
    if (format === 'requirements.txt' || format === 'requirements.lock') {
      const freezeRes = await runCommandCapture(env.executablePath, ['-m', 'pip', 'freeze'], {
        timeoutMs: 15000,
      });
      if (freezeRes.exitCode === 0 && freezeRes.stdout.trim()) {
        freezeOutput = freezeRes.stdout;
      }
    }
    return formatPackagesExport(env, format, packages, freezeOutput);
  }

  async createVirtualEnv(
    options: CreateVenvOptions,
    callbacks: StreamingCallbacks
  ): Promise<{ success: boolean; targetPath: string; errorMessage?: string }> {
    const cleanName = options.name.trim();
    if (!cleanName || /[<>:"/\\|?*]/.test(cleanName)) {
      return {
        success: false,
        targetPath: '',
        errorMessage: 'Invalid environment name. Avoid special path characters.',
      };
    }

    const targetPath = path.resolve(options.targetParentDir, cleanName);
    try {
      const existing = await fs.readdir(targetPath).catch(() => null);
      if (existing && existing.length > 0) {
        return {
          success: false,
          targetPath,
          errorMessage: `Target directory "${targetPath}" already exists and is not empty.`,
        };
      }
    } catch {
      // ok
    }

    await fs.mkdir(path.dirname(targetPath), { recursive: true });

    const operationId = randomUUID();
    const createRes = await runStreamingCommand(
      {
        operationId,
        kind: 'create-venv',
        envName: cleanName,
        title: `Create virtual environment "${cleanName}"`,
        executable: options.basePythonExecutable,
        args: ['-m', 'venv', targetPath],
      },
      callbacks
    );

    if (!createRes.success) {
      return {
        success: false,
        targetPath,
        errorMessage: createRes.errorMessage,
      };
    }

    const newPython = await findPythonInEnvRoot(targetPath);
    if (!newPython) {
      return {
        success: false,
        targetPath,
        errorMessage: 'Virtual environment was created, but Python executable could not be located.',
      };
    }

    if (options.upgradePip) {
      await runStreamingCommand(
        {
          operationId: randomUUID(),
          kind: 'create-venv',
          envName: cleanName,
          title: `Upgrade pip in "${cleanName}"`,
          executable: newPython,
          args: ['-m', 'pip', 'install', '--upgrade', 'pip'],
        },
        callbacks
      );
    }

    if (options.initialPackages.length > 0) {
      const joined = options.initialPackages.join(' ');
      let args: string[];
      try {
        args = parsePipSpecArgs(joined);
      } catch (err) {
        return {
          success: false,
          targetPath,
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
      const pkgRes = await runStreamingCommand(
        {
          operationId: randomUUID(),
          kind: 'install',
          envName: cleanName,
          title: `Install initial packages in "${cleanName}"`,
          executable: newPython,
          args: ['-m', 'pip', 'install', ...args],
        },
        callbacks
      );
      if (!pkgRes.success) {
        return {
          success: false,
          targetPath,
          errorMessage: pkgRes.errorMessage,
        };
      }
    }

    return { success: true, targetPath };
  }

  async deleteVirtualEnv(env: PythonEnvironment): Promise<{ success: boolean; error?: string }> {
    if (env.isProtected) {
      return {
        success: false,
        error: 'Deleting global, system, or user base Python installations is disabled for safety.',
      };
    }

    if (env.type === 'conda') {
      const res = await runCommandCapture('conda', ['env', 'remove', '-p', env.rootPath, '-y'], {
        timeoutMs: 30000,
      });
      if (res.exitCode === 0) {
        return { success: true };
      }
      // Fall back to fs.rm if conda CLI isn't directly on PATH
    }

    try {
      await fs.rm(env.rootPath, { recursive: true, force: true });
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : 'Failed to remove environment directory. Ensure no processes are locking files inside it.',
      };
    }
  }
}
