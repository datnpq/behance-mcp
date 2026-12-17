import { BehanceError } from '../errors.js'
import type { PageResponse, Transport, TransportRequest } from './transport.js'

export interface BrowserTransportOptions {
  timeoutMs: number
  /** Playwright browser channel, e.g. "chrome" or "msedge": a browser already installed on this machine. */
  channel: string
  headless: boolean
}

// Structural types for the small part of Playwright used here, so `playwright-core` stays an optional install.
interface PwRoute {
  request(): { isNavigationRequest(): boolean; url(): string; resourceType(): string; frame(): { parentFrame(): unknown } }
  abort(): Promise<void>
  continue(): Promise<void>
}
interface PwResponse {
  status(): number
  headers(): Record<string, string>
  text(): Promise<string>
  request(): PwRequest
}
interface PwRequest {
  url(): string
  redirectedFrom(): PwRequest | null
}
interface PwPage {
  route(pattern: string, handler: (route: PwRoute) => Promise<void>): Promise<void>
  goto(url: string, options: { waitUntil: 'domcontentloaded'; timeout: number }): Promise<PwResponse | null>
  waitForSelector(selector: string, options: { state: 'attached'; timeout: number }): Promise<unknown>
  content(): Promise<string>
  url(): string
  close(): Promise<void>
}
interface PwBrowser {
  newContext(): Promise<{ newPage(): Promise<PwPage>; close(): Promise<void> }>
  close(): Promise<void>
}

const STATE_SELECTOR = 'script#beconfig-store_state'

/**
 * EXPERIMENTAL. Loads pages in a real, unmodified browser installed on the user's machine.
 *
 * This is the interface Behance provides to people, driven on the user's behalf: no stealth
 * plugins, no patched fingerprints, no stored login. Each page load starts from a fresh context
 * with no cookies. Requires `npm install playwright-core` next to this server.
 *
 * Be aware of what a browser does that the plain HTTP transport does not: it runs the page's
 * scripts, which make their own requests (to Behance and to third parties) outside this
 * server's throttle and allowlist, and it keeps cookies the site sets for the duration of
 * that one page load. Only the top-level document is guarded and counted.
 */
export class BrowserTransport implements Transport {
  readonly name = 'browser'
  private browser?: Promise<PwBrowser>

  constructor(private readonly options: BrowserTransportOptions) {}

  private launch(): Promise<PwBrowser> {
    this.browser ??= (async () => {
      let playwright: { chromium: { launch(o: { channel: string; headless: boolean }): Promise<PwBrowser> } }
      try {
        // A variable specifier keeps TypeScript from requiring the optional package at build time.
        const specifier = 'playwright-core'
        playwright = await import(specifier)
      } catch (cause) {
        throw new BehanceError('UPSTREAM', 'The browser backend needs the optional package "playwright-core".', {
          hint: 'Run: npm install playwright-core   (it uses the Chrome or Edge already installed on your machine)',
          cause,
        })
      }
      return playwright.chromium.launch({ channel: this.options.channel, headless: this.options.headless })
    })()
    this.browser.catch(() => (this.browser = undefined))
    return this.browser
  }

  async get({ url, guard }: TransportRequest): Promise<PageResponse> {
    guard(url)
    const browser = await this.launch()
    const context = await browser.newContext()
    try {
      const page = await context.newPage()
      let refused: unknown

      await page.route('**/*', async (route) => {
        const request = route.request()
        if (request.isNavigationRequest() && request.frame().parentFrame() === null) {
          try {
            guard(request.url())
          } catch (error) {
            refused = error
            return route.abort()
          }
        }
        // Pages are read for their data, so heavy assets are never downloaded.
        if (['image', 'media', 'font'].includes(request.resourceType())) return route.abort()
        return route.continue()
      })

      let response: PwResponse | null
      try {
        response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: this.options.timeoutMs })
      } catch (cause) {
        if (refused) throw refused
        throw new BehanceError('NETWORK', `The browser could not load ${url}: ${(cause as Error).message}`, { cause })
      }
      if (!response) throw new BehanceError('NETWORK', `The browser got no response for ${url}`)

      // Route handlers are not called again for server-side redirects, so the whole chain is checked here,
      // before any content is read. A page that ended up somewhere unexpected is discarded.
      for (let hop: PwRequest | null = response.request(); hop; hop = hop.redirectedFrom()) guard(hop.url())
      guard(page.url())

      const contentType = response.headers()['content-type'] ?? ''
      if (!contentType.includes('html')) {
        return { status: response.status(), url: page.url(), body: await response.text() }
      }

      // The status reported is always the one the site gave for the document itself. If that was a refusal,
      // it stays a refusal, whatever scripts on the page do afterwards.
      const status = response.status()
      if (status >= 200 && status < 300) {
        // A successful page may still attach its data a moment after the document arrives.
        await page
          .waitForSelector(STATE_SELECTOR, { state: 'attached', timeout: Math.min(8000, this.options.timeoutMs) })
          .catch(() => undefined)
      }
      if (refused) throw refused
      // Scripts may have navigated the page since the first check.
      guard(page.url())

      const retryAfter = Number(response.headers()['retry-after'])
      return {
        status,
        url: page.url(),
        body: await page.content(),
        retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      }
    } finally {
      await context.close().catch(() => undefined)
    }
  }

  async close(): Promise<void> {
    const pending = this.browser
    this.browser = undefined
    if (pending) await pending.then((b) => b.close()).catch(() => undefined)
  }
}
