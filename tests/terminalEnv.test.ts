import path from 'path';
import { describe, expect, it } from 'vitest';
import type { PythonEnvironment } from '../src/shared/types';
import { buildActivatedEnvVars } from '../src/main/services/terminalService';

describe('buildActivatedEnvVars', () => {
  it('prepends venv binDir and sets VIRTUAL_ENV while clearing PYTHONHOME on Windows', () => {
    const venv: PythonEnvironment = {
      id: 'v1',
      name: 'app/.venv',
      displayPath: 'D:\\Projects\\app\\.venv',
      rootPath: 'D:\\Projects\\app\\.venv',
      executablePath: 'D:\\Projects\\app\\.venv\\Scripts\\python.exe',
      binDir: 'D:\\Projects\\app\\.venv\\Scripts',
      type: 'venv',
      pythonVersion: '3.14.6',
      pipVersion: '26.1.2',
      architecture: 'AMD64',
      packageCount: 10,
      outdatedCount: null,
      lastUpdateCheck: null,
      isActive: false,
      isDefault: false,
      isProtected: false,
      health: 'healthy',
      diskUsageBytes: null,
      discoveredFrom: 'test',
    };

    const envVars = buildActivatedEnvVars(
      venv,
      {
        Path: 'C:\\Windows\\System32;C:\\Python314',
        PYTHONHOME: 'C:\\BadPythonHome',
      },
      'win32'
    );

    expect(envVars.Path.startsWith(`D:\\Projects\\app\\.venv\\Scripts${path.delimiter}`)).toBe(true);
    expect(envVars.VIRTUAL_ENV).toBe('D:\\Projects\\app\\.venv');
    expect(envVars.PYTHONHOME).toBeUndefined();
    expect(envVars.VENVVAULT_ENV_LABEL).toBe('app/.venv');
  });

  it('sets CONDA_PREFIX and CONDA_DEFAULT_ENV for Conda environments on POSIX', () => {
    const condaEnv: PythonEnvironment = {
      id: 'c1',
      name: 'conda:ml',
      displayPath: '/opt/conda/envs/ml',
      rootPath: '/opt/conda/envs/ml',
      executablePath: '/opt/conda/envs/ml/bin/python',
      binDir: '/opt/conda/envs/ml/bin',
      type: 'conda',
      pythonVersion: '3.12.0',
      pipVersion: '24.0',
      architecture: 'x86_64',
      packageCount: 50,
      outdatedCount: null,
      lastUpdateCheck: null,
      isActive: false,
      isDefault: false,
      isProtected: false,
      health: 'healthy',
      diskUsageBytes: null,
      discoveredFrom: 'Conda',
    };

    const envVars = buildActivatedEnvVars(
      condaEnv,
      { PATH: '/usr/bin:/bin', VIRTUAL_ENV: '/old/venv' },
      'linux'
    );

    expect(envVars.PATH.startsWith(`/opt/conda/envs/ml/bin${path.delimiter}`)).toBe(true);
    expect(envVars.CONDA_PREFIX).toBe('/opt/conda/envs/ml');
    expect(envVars.CONDA_DEFAULT_ENV).toBe('ml');
    expect(envVars.VIRTUAL_ENV).toBeUndefined();
  });
});
