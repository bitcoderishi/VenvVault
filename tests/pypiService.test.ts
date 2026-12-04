import { afterEach, describe, expect, it, vi } from 'vitest';
import { compareVersionsDesc, extractHomepage, PyPiService } from '../src/main/services/pypiService';

describe('pypiService helpers', () => {
  it('sorts versions descending', () => {
    const versions = ['1.2.0', '2.10.0', '2.2.1', '2.0.0'];
    expect([...versions].sort(compareVersionsDesc)).toEqual(['2.10.0', '2.2.1', '2.0.0', '1.2.0']);
  });

  it('extracts homepage from home_page or project_urls', () => {
    expect(extractHomepage({ home_page: 'https://example.com' })).toBe('https://example.com');
    expect(
      extractHomepage({
        home_page: '',
        project_urls: { Repository: 'https://github.com/org/repo' },
      })
    ).toBe('https://github.com/org/repo');
  });
});

describe('PyPiService HTTP handling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses PyPI package JSON and handles 404 gracefully', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/requests/json')) {
        return new Response(
          JSON.stringify({
            info: {
              name: 'requests',
              version: '2.32.3',
              summary: 'Python HTTP for Humans.',
              home_page: 'https://requests.readthedocs.io',
              author: 'Kenneth Reitz',
              license: 'Apache-2.0',
              requires_python: '>=3.8',
            },
            releases: {
              '2.31.0': [{ yanked: false }],
              '2.32.3': [{ yanked: false }],
              '0.0.1': [{ yanked: true }],
            },
          }),
          { status: 200 }
        );
      }
      return new Response('Not Found', { status: 404 });
    });

    const service = new PyPiService();
    const ok = await service.getPackageInfo('requests');
    expect(ok.info?.name).toBe('requests');
    expect(ok.info?.versions).toEqual(['2.32.3', '2.31.0']);

    const missing = await service.getPackageInfo('nonexistent-xyz-pkg');
    expect(missing.info).toBeNull();
    expect(missing.error).toContain('not found');
  });
});
