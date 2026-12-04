import { describe, expect, it } from 'vitest';
import { classifyPipError, parsePipSpecArgs } from '../src/main/services/commandRunner';

describe('parsePipSpecArgs', () => {
  it('parses simple package specs and version constraints', () => {
    expect(parsePipSpecArgs('requests')).toEqual(['requests']);
    expect(parsePipSpecArgs('django==5.1.2')).toEqual(['django==5.1.2']);
    expect(parsePipSpecArgs('pandas>=2.0,<3.0')).toEqual(['pandas>=2.0,<3.0']);
    expect(parsePipSpecArgs('fastapi[standard] uvicorn')).toEqual(['fastapi[standard]', 'uvicorn']);
  });

  it('supports git URLs and quoted local paths', () => {
    expect(parsePipSpecArgs('git+https://github.com/psf/requests.git')).toEqual([
      'git+https://github.com/psf/requests.git',
    ]);
    expect(parsePipSpecArgs('-e "C:\\My Projects\\my-pkg"')).toEqual([
      '-e',
      'C:\\My Projects\\my-pkg',
    ]);
  });

  it('rejects empty inputs, unclosed quotes, and shell metacharacters', () => {
    expect(() => parsePipSpecArgs('   ')).toThrow();
    expect(() => parsePipSpecArgs('"unclosed')).toThrow();
    expect(() => parsePipSpecArgs('requests; rm -rf /')).toThrow();
    expect(() => parsePipSpecArgs('requests && whoami')).toThrow();
    expect(() => parsePipSpecArgs('requests | cat')).toThrow();
  });
});

describe('classifyPipError', () => {
  it('classifies common pip and OS failure scenarios clearly', () => {
    expect(classifyPipError('ERROR: No module named pip', 1)).toContain('pip is not installed');
    expect(classifyPipError('error: externally-managed-environment', 1)).toContain('PEP 668');
    expect(classifyPipError('PermissionError: [WinError 5] Access is denied', 1)).toContain(
      'Permission denied'
    );
    expect(classifyPipError('NewConnectionError: Failed to establish a new connection', 1)).toContain(
      'Network error'
    );
    expect(classifyPipError('ERROR: Invalid requirement: "bad===spec"', 1)).toContain(
      'Invalid package specification'
    );
    expect(classifyPipError('ENOENT: no such file or directory', 1)).toContain('not found');
  });
});
