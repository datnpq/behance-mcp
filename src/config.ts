import { readFileSync } from 'node:fs'

export type Backend = 'http' | 'browser'

export interface Config {
  backend: Backend
  /** Directory from which `parse_page` may read saved HTML files. Unset = file reading disabled. */
  htmlDir?: string
  userAgent: string
  /** Minimum delay between two requests to Behance, in ms. */
  minIntervalMs: number
  timeoutMs: number
  maxRetries: number
  cacheTtlMs: number
  cacheMaxEntries: number
  /** Whether robots.txt is consulted before each request. On by default; disabling is the operator's responsibility. */
  respectRobots: boolean
  /** Hard cap on the size of a single response body, in bytes. */
  maxBodyBytes: number
}

export function packageVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string }
    return pkg.version ?? '0.0.0'
  } catch {
    return '0.0.0'
  }
}

function int(env: NodeJS.ProcessEnv, key: string, fallback: number, min: number, max: number): number {
  const raw = env[key]
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  if (!Number.isFinite(n)) throw new Error(`${key} must be a number, got "${raw}"`)
  return Math.min(max, Math.max(min, Math.trunc(n)))
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const backend = (env.BEHANCE_MCP_BACKEND?.trim().toLowerCase() || 'http') as Backend
  if (backend !== 'http' && backend !== 'browser') {
    throw new Error(`BEHANCE_MCP_BACKEND must be "http" or "browser", got "${backend}"`)
  }
  return {
    backend,
    htmlDir: env.BEHANCE_MCP_HTML_DIR?.trim() || undefined,
    // An honest, identifiable user agent: no browser impersonation. Operators can add a contact via BEHANCE_MCP_CONTACT.
    userAgent:
      env.BEHANCE_MCP_USER_AGENT?.trim() ||
      `behance-mcp/${packageVersion()} (unofficial community MCP server; read-only${
        env.BEHANCE_MCP_CONTACT?.trim() ? `; ${env.BEHANCE_MCP_CONTACT.trim()}` : ''
      })`,
    // The floor of 500 ms is deliberate: this server is for interactive lookups, not crawling.
    minIntervalMs: int(env, 'BEHANCE_MCP_MIN_INTERVAL_MS', 2000, 500, 60_000),
    timeoutMs: int(env, 'BEHANCE_MCP_TIMEOUT_MS', 20_000, 1000, 120_000),
    maxRetries: int(env, 'BEHANCE_MCP_MAX_RETRIES', 2, 0, 5),
    cacheTtlMs: int(env, 'BEHANCE_MCP_CACHE_TTL_SECONDS', 600, 0, 86_400) * 1000,
    cacheMaxEntries: int(env, 'BEHANCE_MCP_CACHE_MAX_ENTRIES', 200, 0, 5000),
    respectRobots: env.BEHANCE_MCP_RESPECT_ROBOTS?.trim().toLowerCase() !== 'false',
    maxBodyBytes: int(env, 'BEHANCE_MCP_MAX_BODY_BYTES', 8_000_000, 100_000, 50_000_000),
  }
}
