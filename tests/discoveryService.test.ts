import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  classifyEnvironmentType,
  DiscoveryService,
  isProtectedGlobalEnvironment,
  isWindowsAppsAlias,
  parsePyLauncherOutput,
  parsePyvenvCfg,
} from '../src/main/services/discoveryService';
import { getDefaultSettings } from '../src/main/services/settingsService';
import { runCommandCapture } from '../src/main/services/commandRunner';

const tempDirs: string[] = [];

afterAll(async () => {
  for (const dir of tempDirs) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

describe('discoveryService helpers', () => {
  it('filters Windows Store App Execution Aliases', () => {
    expect(
      isWindowsAppsAlias('C:\\Users\\Alice\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe')
    ).toBe(true);
    expect(
      isWindowsAppsAlias('C:/Users/Alice/AppData/Local/Microsoft/WindowsApps/python3.exe')
    ).toBe(true);
    expect(
      isWindowsAppsAlias('C:\\Users\\Alice\\AppData\\Local\\Programs\\Python\\Python314\\python.exe')
    ).toBe(false);
  });

  it('parses Windows py -0p launcher output', () => {
    const sample = [
      ' -V:3.14 *        C:\\Users\\RISHABH\\AppData\\Local\\Programs\\Python\\Python314\\python.exe',
      ' -V:3.12          C:\\Python312\\python.exe',
      ' -V:3.11          C:\\Users\\RISHABH\\AppData\\Local\\Microsoft\\WindowsApps\\python.exe',
    ].join('\n');

    const parsed = parsePyLauncherOutput(sample);
    expect(parsed).toEqual([
      {
        tag: '-V:3.14',
        isDefault: true,
        executablePath: 'C:\\Users\\RISHABH\\AppData\\Local\\Programs\\Python\\Python314\\python.exe',
      },
      {
        tag: '-V:3.12',
        isDefault: false,
        executablePath: 'C:\\Python312\\python.exe',
      },
    ]);
  });

  it('parses pyvenv.cfg files cleanly', () => {
    const cfg = parsePyvenvCfg(
      'home = C:\\Python314\ninclude-system-site-packages = false\nversion = 3.14.6\n'
    );
    expect(cfg).toEqual({
      home: 'C:\\Python314',
      'include-system-site-packages': 'false',
      version: '3.14.6',
    });
  });

  it('classifies environment types and protected flags accurately', () => {
    expect(
      classifyEnvironmentType({
        rootPath: 'C:\\proj\\.venv',
        executablePath: 'C:\\proj\\.venv\\Scripts\\python.exe',
        isVenv: true,
        pyvenvCfg: { 'include-system-site-packages': 'false' },
        platform: 'win32',
      })
    ).toBe('venv');

    expect(
      classifyEnvironmentType({
        rootPath: 'C:\\Users\\me\\miniconda3\\envs\\ml',
        executablePath: 'C:\\Users\\me\\miniconda3\\envs\\ml\\python.exe',
        isVenv: false,
        isConda: true,
        platform: 'win32',
      })
    ).toBe('conda');

    expect(isProtectedGlobalEnvironment('global')).toBe(true);
    expect(isProtectedGlobalEnvironment('system')).toBe(true);
    expect(isProtectedGlobalEnvironment('user')).toBe(true);
    expect(isProtectedGlobalEnvironment('venv')).toBe(false);
    expect(isProtectedGlobalEnvironment('conda')).toBe(false);
  });
});

describe('DiscoveryService integration', () => {
  it('discovers system Python, healthy venvs, and broken venvs in custom scan folders', async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'venvvault-disc-'));
    tempDirs.push(tempRoot);

    const brokenVenvDir = path.join(tempRoot, 'broken-env');
    await fs.mkdir(brokenVenvDir, { recursive: true });
    await fs.writeFile(
      path.join(brokenVenvDir, 'pyvenv.cfg'),
      'home = C:\\NonExistent\\Python\nversion = 3.12.0\n',
      'utf8'
    );

    // Create a lightweight venv without pip for fast discovery test
    const healthyVenvDir = path.join(tempRoot, 'healthy-venv');
    const createRes = await runCommandCapture('python', ['-m', 'venv', '--without-pip', healthyVenvDir], {
      timeoutMs: 15000,
    });
    expect(createRes.exitCode).toBe(0);

    const service = new DiscoveryService();
    const settings = {
      ...getDefaultSettings(),
      scanCommonProjectFolders: false,
      customScanFolders: [tempRoot],
    };

    const envs = await service.discoverAll(settings);
    const brokenFound = envs.find(
      (e) => path.resolve(e.rootPath).toLowerCase() === path.resolve(brokenVenvDir).toLowerCase()
    );
    const healthyFound = envs.find(
      (e) => path.resolve(e.rootPath).toLowerCase() === path.resolve(healthyVenvDir).toLowerCase()
    );

    expect(brokenFound).toBeDefined();
    expect(brokenFound?.health).toBe('broken');

    expect(healthyFound).toBeDefined();
    expect(healthyFound?.type).toBe('venv');
    expect(healthyFound?.isProtected).toBe(false);
    // Created with --without-pip, so health should report 'no-pip'
    expect(healthyFound?.health).toBe('no-pip');
  }, 25000);
});
