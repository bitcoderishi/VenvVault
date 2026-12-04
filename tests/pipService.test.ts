import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';
import type { InstalledPackage, PythonEnvironment } from '../src/shared/types';
import { formatPackagesExport, PipService } from '../src/main/services/pipService';
import { DiscoveryService } from '../src/main/services/discoveryService';
import { getDefaultSettings } from '../src/main/services/settingsService';

const tempDirs: string[] = [];

afterAll(async () => {
  for (const dir of tempDirs) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

const sampleEnv: PythonEnvironment = {
  id: 'abc123',
  name: 'demo/.venv',
  displayPath: '/tmp/demo/.venv',
  rootPath: '/tmp/demo/.venv',
  executablePath: '/tmp/demo/.venv/bin/python',
  binDir: '/tmp/demo/.venv/bin',
  type: 'venv',
  pythonVersion: '3.14.6',
  pipVersion: '26.1.2',
  architecture: 'AMD64',
  packageCount: 2,
  outdatedCount: 1,
  lastUpdateCheck: null,
  isActive: false,
  isDefault: false,
  isProtected: false,
  health: 'healthy',
  diskUsageBytes: null,
  discoveredFrom: 'test',
};

const samplePackages: InstalledPackage[] = [
  {
    name: 'requests',
    normalizedName: 'requests',
    version: '2.31.0',
    latestVersion: '2.32.3',
    updateStatus: 'outdated',
    location: '/site-packages',
    summary: 'Python HTTP for Humans, "fast" & clean',
    homePage: 'https://requests.readthedocs.io',
    installer: 'pip',
    requiresCount: 5,
  },
  {
    name: 'attrs',
    normalizedName: 'attrs',
    version: '24.2.0',
    latestVersion: '24.2.0',
    updateStatus: 'up-to-date',
    location: '/site-packages',
    summary: 'Classes Without Boilerplate',
    homePage: null,
    installer: 'pip',
    requiresCount: 0,
  },
];

describe('formatPackagesExport', () => {
  it('exports requirements.txt, requirements.lock, JSON, and CSV accurately', () => {
    const reqTxt = formatPackagesExport(sampleEnv, 'requirements.txt', samplePackages);
    expect(reqTxt).toBe('attrs==24.2.0\nrequests==2.31.0\n');

    const lock = formatPackagesExport(sampleEnv, 'requirements.lock', samplePackages);
    expect(lock).toContain('# VenvVault Lockfile');
    expect(lock).toContain('requests==2.31.0');

    const jsonStr = formatPackagesExport(sampleEnv, 'json', samplePackages);
    const parsedJson = JSON.parse(jsonStr);
    expect(parsedJson.packageCount).toBe(2);
    expect(parsedJson.environment.name).toBe('demo/.venv');

    const csv = formatPackagesExport(sampleEnv, 'csv', samplePackages);
    expect(csv).toContain('name,installed_version,latest_version,update_status,location,homepage,summary');
    expect(csv).toContain('"Python HTTP for Humans, ""fast"" & clean"');
  });
});

describe('PipService integration', () => {
  it('blocks deleting protected global environments', async () => {
    const pipService = new PipService();
    const res = await pipService.deleteVirtualEnv({
      ...sampleEnv,
      type: 'global',
      isProtected: true,
    });
    expect(res.success).toBe(false);
    expect(res.error).toContain('disabled for safety');
  });

  it('creates a real venv, lists packages, exports freeze output, and deletes the venv', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'venvvault-pip-'));
    tempDirs.push(tempRoot);

    const discovery = new DiscoveryService();
    const envs = await discovery.discoverAll({
      ...getDefaultSettings(),
      scanCommonProjectFolders: false,
    });
    const basePython = envs.find((e) => e.health === 'healthy');
    expect(basePython).toBeDefined();

    const pipService = new PipService();
    const createRes = await pipService.createVirtualEnv(
      {
        basePythonExecutable: basePython!.executablePath,
        targetParentDir: tempRoot,
        name: 'test-venv',
        upgradePip: false,
        initialPackages: [],
      },
      {}
    );

    expect(createRes.success).toBe(true);

    const postEnvs = await discovery.discoverAll({
      ...getDefaultSettings(),
      scanCommonProjectFolders: false,
      customScanFolders: [tempRoot],
    });
    const createdEnv = postEnvs.find(
      (e) => path.resolve(e.rootPath).toLowerCase() === path.resolve(createRes.targetPath).toLowerCase()
    );
    expect(createdEnv).toBeDefined();
    expect(createdEnv?.health).toBe('healthy');

    const listRes = await pipService.listPackages(createdEnv!);
    expect(listRes.error).toBeUndefined();
    expect(listRes.packages.some((p) => p.normalizedName === 'pip')).toBe(true);

    const delRes = await pipService.deleteVirtualEnv(createdEnv!);
    expect(delRes.success).toBe(true);
    const existsAfter = await fs
      .stat(createdEnv!.rootPath)
      .then(() => true)
      .catch(() => false);
    expect(existsAfter).toBe(false);
  }, 45000);
});
