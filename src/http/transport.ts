import { BehanceError } from '../errors.js'

export interface PageResponse {
  status: number
  /** The URL the body was finally served from, after redirects. */
  url: string
  body: string
  /** Seconds, from a Retry-After header, when the server sent one. */
  retryAfter?: number
}

export interface TransportRequest {
  url: string
  /** Called for the initial URL and for every redirect hop. Throws to refuse. */
  guard: (url: string) => void
}

/**
 * How a page is physically retrieved. Policy (allowlist, robots.txt, throttling, caching)
 * lives in `Fetcher`, so a transport only has to get bytes and report honestly what happened.
 *
 * Transports must not attempt to defeat access controls: no challenge solving,
 * no forged tokens, no impersonation. If the site says no, return the status.
 */
export interface Transport {
  readonly name: string
  get(request: TransportRequest): Promise<PageResponse>
  close?(): Promise<void>
}

export interface HttpTransportOptions {
  userAgent: string
  timeoutMs: number
  maxBodyBytes: number
  fetchImpl?: typeof fetch
}

const MAX_REDIRECTS = 5

/** Plain HTTPS GET with an identifiable user agent. No cookies, no JavaScript. */
export class HttpTransport implements Transport {
  readonly name = 'http'
  private readonly fetchImpl: typeof fetch

  constructor(private readonly options: HttpTransportOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  async get({ url, guard }: TransportRequest): Promise<PageResponse> {
    let current = url
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      guard(current)
      let response: Response
      try {
        response = await this.fetchImpl(current, {
          // Redirects are followed by hand so that every hop passes the guard.
          redirect: 'manual',
          signal: AbortSignal.timeout(this.options.timeoutMs),
          headers: {
            'User-Agent': this.options.userAgent,
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.8',
            'Accept-Language': 'en',
          },
        })
      } catch (cause) {
        throw new BehanceError('NETWORK', `Request to ${current} failed: ${(cause as Error).message}`, { cause })
      }

      const location = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel()
        current = new URL(location, current).toString()
        continue
      }

      const retryAfter = Number(response.headers.get('retry-after'))
      return {
        status: response.status,
        url: current,
        body: await readCapped(response, this.options.maxBodyBytes),
        retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      }
    }
    throw new BehanceError('UPSTREAM', `Too many redirects starting from ${url}`)
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new BehanceError('UPSTREAM', `Response exceeded the ${maxBytes}-byte limit`)
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}
