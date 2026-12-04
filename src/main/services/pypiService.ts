import type { PyPiSearchResult } from '../../shared/types';

/**
 * Curated catalog of popular PyPI packages so partial keyword searches
 * return fast, relevant results alongside live PyPI JSON lookups.
 */
export const POPULAR_PYPI_PACKAGES: string[] = [
  'requests', 'httpx', 'aiohttp', 'urllib3', 'beautifulsoup4', 'lxml', 'scrapy', 'selenium', 'playwright',
  'django', 'djangorestframework', 'flask', 'fastapi', 'uvicorn', 'gunicorn', 'starlette', 'tornado', 'litestar',
  'pydantic', 'sqlalchemy', 'alembic', 'psycopg', 'psycopg2-binary', 'pymongo', 'redis', 'asyncpg', 'sqlmodel',
  'numpy', 'pandas', 'polars', 'scipy', 'scikit-learn', 'matplotlib', 'seaborn', 'plotly', 'bokeh', 'altair',
  'torch', 'torchvision', 'tensorflow', 'keras', 'transformers', 'diffusers', 'accelerate', 'safetensors',
  'openai', 'anthropic', 'langchain', 'langchain-core', 'llama-index', 'tiktoken', 'huggingface-hub',
  'pytest', 'pytest-cov', 'pytest-asyncio', 'pytest-mock', 'hypothesis', 'tox', 'nox', 'coverage',
  'ruff', 'black', 'isort', 'flake8', 'pylint', 'mypy', 'pyright', 'bandit', 'pre-commit',
  'click', 'typer', 'rich', 'tqdm', 'colorama', 'prompt-toolkit', 'textual', 'argparse',
  'pyyaml', 'toml', 'tomli', 'python-dotenv', 'orjson', 'ujson', 'msgpack', 'protobuf',
  'pillow', 'opencv-python', 'pypdf', 'pymupdf', 'reportlab', 'openpyxl', 'xlsxwriter', 'python-docx',
  'celery', 'dramatiq', 'rq', 'apscheduler', 'tenacity', 'structlog', 'loguru', 'sentry-sdk',
  'cryptography', 'pyjwt', 'passlib', 'bcrypt', 'authlib', 'paramiko', 'boto3', 'botocore',
  'google-cloud-storage', 'azure-storage-blob', 'docker', 'kubernetes', 'ansible', 'fabric',
  'jupyter', 'jupyterlab', 'notebook', 'ipython', 'ipykernel', 'streamlit', 'gradio', 'dash',
  'pyside6', 'pyqt6', 'customtkinter', 'tk', 'kivy', 'flet', 'pyinstaller', 'cx-freeze',
  'poetry', 'pipenv', 'uv', 'hatch', 'build', 'twine', 'wheel', 'setuptools', 'pip',
  'marshmallow', 'attrs', 'cattrs', 'dataclasses-json', 'jinja2', 'markupsafe', 'markdown',
  'sympy', 'networkx', 'igraph', 'shapely', 'geopandas', 'pyarrow', 'duckdb', 'dask',
  'fastapi-users', 'websockets', 'grpcio', 'pika', 'kafka-python', 'confluent-kafka',
  'watchdog', 'psutil', 'shutil', 'packaging', 'semver', 'arrow', 'pendulum', 'python-dateutil', 'pytz',
  'faker', 'factory-boy', 'freezegun', 'responses', 'respx', 'vcrpy',
];

interface PyPiJsonPayload {
  info?: {
    name?: string;
    version?: string;
    summary?: string;
    home_page?: string;
    author?: string;
    license?: string;
    requires_python?: string;
    project_urls?: Record<string, string> | null;
  };
  releases?: Record<string, Array<{ yanked?: boolean }>>;
}

/**
 * Compare two PEP 440-like version strings in descending order (newest first).
 */
export function compareVersionsDesc(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split(/[.-]/)
      .map((part) => {
        const num = Number(part);
        return Number.isNaN(num) ? part : num;
      });

  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);

  for (let i = 0; i < len; i++) {
    const va = pa[i];
    const vb = pb[i];
    if (va === undefined) return 1;
    if (vb === undefined) return -1;
    if (typeof va === 'number' && typeof vb === 'number') {
      if (va !== vb) return vb - va;
    } else {
      const cmp = String(vb).localeCompare(String(va));
      if (cmp !== 0) return cmp;
    }
  }
  return 0;
}

export function extractHomepage(info: NonNullable<PyPiJsonPayload['info']>): string | null {
  if (info.home_page && /^https?:\/\//i.test(info.home_page.trim())) {
    return info.home_page.trim();
  }
  if (info.project_urls) {
    const preferredKeys = ['Homepage', 'Home', 'Repository', 'Source', 'Source Code', 'GitHub', 'Documentation'];
    for (const key of preferredKeys) {
      for (const [k, url] of Object.entries(info.project_urls)) {
        if (k.toLowerCase() === key.toLowerCase() && typeof url === 'string' && /^https?:\/\//i.test(url)) {
          return url.trim();
        }
      }
    }
    for (const url of Object.values(info.project_urls)) {
      if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
        return url.trim();
      }
    }
  }
  return null;
}

export class PyPiService {
  private readonly cache = new Map<string, { expiresAt: number; data: PyPiSearchResult }>();
  private readonly cacheTtlMs = 5 * 60 * 1000;

  async getPackageInfo(packageName: string): Promise<{
    info: PyPiSearchResult | null;
    error?: string;
  }> {
    const clean = packageName.trim();
    if (!clean) {
      return { info: null, error: 'Package name cannot be empty.' };
    }

    const cacheKey = clean.toLowerCase();
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return { info: cached.data };
    }

    const url = `https://pypi.org/pypi/${encodeURIComponent(clean)}/json`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'VenvVault/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (response.status === 404) {
        return { info: null, error: `Package "${clean}" was not found on PyPI.` };
      }
      if (!response.ok) {
        return { info: null, error: `PyPI returned HTTP ${response.status}.` };
      }

      const payload = (await response.json()) as PyPiJsonPayload;
      if (!payload.info?.name || !payload.info?.version) {
        return { info: null, error: 'Incomplete metadata returned by PyPI.' };
      }

      const versions = Object.entries(payload.releases ?? {})
        .filter(([, files]) => Array.isArray(files) && files.length > 0 && !files.every((f) => f.yanked))
        .map(([ver]) => ver)
        .sort(compareVersionsDesc);

      if (!versions.includes(payload.info.version)) {
        versions.unshift(payload.info.version);
      }

      const result: PyPiSearchResult = {
        name: payload.info.name,
        version: payload.info.version,
        summary: (payload.info.summary ?? '').trim(),
        homePage: extractHomepage(payload.info),
        author: payload.info.author?.trim() || null,
        license: payload.info.license?.trim() || null,
        requiresPython: payload.info.requires_python?.trim() || null,
        versions: versions.slice(0, 80),
      };

      this.cache.set(cacheKey, {
        expiresAt: Date.now() + this.cacheTtlMs,
        data: result,
      });

      return { info: result };
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'Request to PyPI timed out.'
          : 'Unable to reach PyPI. Check your internet connection.';
      return { info: null, error: message };
    }
  }

  async searchPackages(query: string): Promise<{
    results: PyPiSearchResult[];
    error?: string;
  }> {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return { results: [] };
    }

    // 1. Direct candidate names + normalized variants
    const normalized = clean.replace(/\s+/g, '-');
    const directCandidates = Array.from(
      new Set([normalized, clean.replace(/\s+/g, '_'), `python-${normalized}`, `${normalized}-python`])
    );

    // 2. Partial matches from curated popular PyPI catalog
    const catalogMatches = POPULAR_PYPI_PACKAGES.filter((pkg) => pkg.includes(normalized))
      .sort((a, b) => {
        const aExact = a === normalized ? 0 : a.startsWith(normalized) ? 1 : 2;
        const bExact = b === normalized ? 0 : b.startsWith(normalized) ? 1 : 2;
        if (aExact !== bExact) return aExact - bExact;
        return a.length - b.length;
      })
      .slice(0, 12);

    const candidates = Array.from(new Set([...directCandidates, ...catalogMatches])).slice(0, 14);

    let networkErrorCount = 0;
    const settled = await Promise.all(
      candidates.map(async (name) => {
        const res = await this.getPackageInfo(name);
        if (res.error && res.error.includes('Unable to reach PyPI')) {
          networkErrorCount++;
        }
        return res.info;
      })
    );

    const results = settled.filter((item): item is PyPiSearchResult => item !== null);
    // Deduplicate by lowercase name
    const seen = new Set<string>();
    const uniqueResults = results.filter((item) => {
      const key = item.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    uniqueResults.sort((a, b) => {
      const aName = a.name.toLowerCase();
      const bName = b.name.toLowerCase();
      if (aName === normalized && bName !== normalized) return -1;
      if (bName === normalized && aName !== normalized) return 1;
      const aStarts = aName.startsWith(normalized);
      const bStarts = bName.startsWith(normalized);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      return aName.localeCompare(bName);
    });

    if (uniqueResults.length === 0 && networkErrorCount === candidates.length) {
      return {
        results: [],
        error: 'Network unavailable: could not connect to PyPI.',
      };
    }

    return { results: uniqueResults };
  }
}
