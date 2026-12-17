import { assertBehanceUrl, BEHANCE_ORIGIN } from '../behance/urls.js'
import type { Config } from '../config.js'
import { BehanceError } from '../errors.js'
import { TtlCache } from './cache.js'
import { RobotsRules } from './robots.js'
import { realSleep, Throttle, type Sleep } from './throttle.js'
import type { PageResponse, Transport } from './transport.js'

/** Token matched against `User-agent:` lines in robots.txt. */
export const ROBOTS_TOKEN = 'behance-mcp'

const ROBOTS_TTL_MS = 24 * 60 * 60 * 1000
/** A failed robots.txt lookup is retried after this long, so one hiccup does not disable the server for a day. */
const ROBOTS_RETRY_MS = 60 * 1000
/** Never wait longer than this for a Retry-After; report RATE_LIMITED instead. */
const MAX_RETRY_WAIT_S = 30

export type FetcherConfig = Pick<Config, 'minIntervalMs' | 'maxRetries' | 'cacheTtlMs' | 'cacheMaxEntries' | 'respectRobots'>

/**
 * The single door to Behance. Every request, whatever the transport, passes through here:
 * host allowlist -> robots.txt -> cache -> throttle -> transport -> honest status mapping.
 */
export class Fetcher {
  private readonly cache: TtlCache<string>
  private readonly throttle: Throttle
  /** `rules` is undefined while robots.txt is unreachable. */
  private robots?: { rules?: RobotsRules; expires: number }

  constructor(
    private readonly transport: Transport,
    private readonly config: FetcherConfig,
    private readonly sleep: Sleep = realSleep,
    private readonly now: () => number = Date.now
  ) {
    this.cache = new TtlCache(config.cacheTtlMs, config.cacheMaxEntries, now)
    this.throttle = new Throttle(config.minIntervalMs, sleep, now)
  }

  get transportName(): string {
    return this.transport.name
  }

  /** Fetches a Behance page and returns its HTML, or throws a `BehanceError` explaining why not. */
  async getHtml(input: string): Promise<string> {
    const url = assertBehanceUrl(input)
    const key = url.toString()

    const cached = this.cache.get(key)
    if (cached !== undefined) return cached

    if (this.config.respectRobots) {
      const rules = await this.robotsRules()
      if (!rules.isAllowed(url.pathname + url.search, ROBOTS_TOKEN)) {
        throw new BehanceError('ROBOTS_DISALLOWED', `Behance's robots.txt asks automated clients not to fetch ${url.pathname}`, {
          hint: 'Open the page in your own browser instead. This server will not fetch it.',
        })
      }
    }

    const response = await this.request(key)
    const html = this.unwrap(response, key)
    this.cache.set(key, html)
    return html
  }

  private async request(url: string): Promise<PageResponse> {
    const guard = (hop: string) => void assertBehanceUrl(hop)
    for (let attempt = 0; ; attempt++) {
      const response = await this.throttle.run(() => this.transport.get({ url, guard }))
      const retryable = response.status === 429 || response.status === 503
      if (!retryable || attempt >= this.config.maxRetries) return response

      const waitS = response.retryAfter ?? 2 ** attempt * 2
      if (waitS > MAX_RETRY_WAIT_S) return response
      await this.sleep(waitS * 1000)
    }
  }

  private unwrap(response: PageResponse, url: string): string {
    const { status } = response
    if (status >= 200 && status < 300) return response.body
    if (status === 404 || status === 410) {
      throw new BehanceError('NOT_FOUND', `Behance has no page at ${url}`, {
        status,
        hint: 'Check the link. The project or profile may be private, renamed or deleted.',
      })
    }
    if (status === 401 || status === 403 || status === 400) {
      // No workaround is attempted: a refusal is reported as a refusal.
      throw new BehanceError('BLOCKED', `Behance refused this automated request (HTTP ${status}).`, {
        status,
        hint:
          'Behance often refuses non-browser clients, and this server does not try to get around that. ' +
          'Options: (1) save the page from your own browser and use parse_page; ' +
          '(2) run the server with BEHANCE_MCP_BACKEND=browser to load pages in a real browser on your machine.',
      })
    }
    if (status === 429) {
      throw new BehanceError('RATE_LIMITED', 'Behance is rate limiting this client.', {
        status,
        hint: `Wait${response.retryAfter ? ` at least ${response.retryAfter} seconds` : ' a few minutes'} before trying again.`,
      })
    }
    throw new BehanceError('UPSTREAM', `Behance answered HTTP ${status} for ${url}`, { status })
  }

  /**
   * robots.txt handling per RFC 9309 section 2.3.1:
   * - 2xx: parse and obey
   * - 4xx ("unavailable"): no rules are published, so nothing is disallowed.
   *   Note that a bot wall answering 403 here will answer 403 for pages too, which surfaces as BLOCKED.
   * - 5xx, 429 or network failure ("unreachable"): nothing may be fetched. This is not cached as a
   *   rule: it is retried after a minute and reported as a lookup failure, not as Behance's wish.
   */
  private async robotsRules(): Promise<RobotsRules> {
    if (!this.robots || this.robots.expires <= this.now()) {
      let rules: RobotsRules | undefined
      try {
        const url = `${BEHANCE_ORIGIN}/robots.txt`
        const response = await this.throttle.run(() =>
          this.transport.get({ url, guard: (hop) => void assertBehanceUrl(hop) })
        )
        if (response.status >= 200 && response.status < 300) rules = RobotsRules.parse(response.body)
        else if (response.status >= 400 && response.status < 500 && response.status !== 429) rules = RobotsRules.allowAll()
      } catch {
        rules = undefined
      }
      this.robots = { rules, expires: this.now() + (rules ? ROBOTS_TTL_MS : ROBOTS_RETRY_MS) }
    }
    if (!this.robots.rules) {
      throw new BehanceError('UPSTREAM', "Could not retrieve Behance's robots.txt, so no page was requested.", {
        hint: 'This is usually temporary. Try again in a minute.',
      })
    }
    return this.robots.rules
  }

  async close(): Promise<void> {
    await this.transport.close?.()
  }
}
