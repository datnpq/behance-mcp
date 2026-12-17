import { describe, expect, it } from 'vitest'
import { TtlCache } from '../src/http/cache.js'
import { Fetcher } from '../src/http/fetcher.js'
import { Throttle } from '../src/http/throttle.js'
import { HttpTransport } from '../src/http/transport.js'
import { FakeTransport, fastConfig, noSleep } from './helpers.js'

const PAGE = 'https://www.behance.net/gallery/1/x'
const robotsOk = { '/robots.txt': { body: 'User-agent: *\nDisallow: /search/' } }

describe('Fetcher', () => {
  it('returns HTML and serves repeats from cache', async () => {
    const transport = new FakeTransport({ ...robotsOk, '/gallery/1/x': { body: '<html>hi</html>' } })
    const fetcher = new Fetcher(transport, fastConfig, noSleep)
    expect(await fetcher.getHtml(PAGE)).toBe('<html>hi</html>')
    expect(await fetcher.getHtml('https://behance.net/gallery/1/x#frag')).toBe('<html>hi</html>')
    expect(transport.pageCalls()).toHaveLength(1)
    expect(transport.calls.filter((u) => u.endsWith('/robots.txt'))).toHaveLength(1)
  })

  it('never contacts a non-Behance host', async () => {
    const transport = new FakeTransport({})
    const fetcher = new Fetcher(transport, fastConfig, noSleep)
    await expect(fetcher.getHtml('https://evil.example/gallery/1/x')).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    expect(transport.calls).toHaveLength(0)
  })

  it('obeys robots.txt', async () => {
    const transport = new FakeTransport(robotsOk)
    const fetcher = new Fetcher(transport, fastConfig, noSleep)
    await expect(fetcher.getHtml('https://www.behance.net/search/projects?search=a')).rejects.toMatchObject({ code: 'ROBOTS_DISALLOWED' })
    expect(transport.pageCalls()).toHaveLength(0)
  })

  it('fetches nothing while robots.txt is unreachable, says so, and recovers after a minute', async () => {
    for (const failure of [{ status: 503 }, { status: 429 }]) {
      let clock = 0
      const transport = new FakeTransport({ '/robots.txt': [failure, { body: 'User-agent: *\nDisallow:' }], '/gallery/1/x': { body: 'ok' } })
      const fetcher = new Fetcher(transport, { ...fastConfig, minIntervalMs: 0 }, noSleep, () => clock)
      await expect(fetcher.getHtml(PAGE)).rejects.toMatchObject({ code: 'UPSTREAM', message: expect.stringContaining('robots.txt') })
      clock = 30_000
      await expect(fetcher.getHtml(PAGE)).rejects.toMatchObject({ code: 'UPSTREAM' })
      expect(transport.calls).toHaveLength(1)
      clock = 61_000
      expect(await fetcher.getHtml(PAGE)).toBe('ok')
    }
  })

  it('treats a missing robots.txt as allow-all', async () => {

    const missing = new Fetcher(new FakeTransport({ '/gallery/1/x': { body: 'ok' } }), fastConfig, noSleep)
    expect(await missing.getHtml(PAGE)).toBe('ok')
  })

  it('can be told to skip robots.txt', async () => {
    const transport = new FakeTransport({ '/gallery/1/x': { body: 'ok' } })
    await new Fetcher(transport, { ...fastConfig, respectRobots: false }, noSleep).getHtml(PAGE)
    expect(transport.calls).toEqual([PAGE])
  })

  it('reports a refusal as BLOCKED, once, without retrying', async () => {
    const transport = new FakeTransport({ ...robotsOk, '/gallery/1/x': { status: 403, body: 'js_challenge_value=abc;' } })
    const fetcher = new Fetcher(transport, fastConfig, noSleep)
    await expect(fetcher.getHtml(PAGE)).rejects.toMatchObject({ code: 'BLOCKED', status: 403 })
    expect(transport.pageCalls()).toHaveLength(1)
  })

  it('maps 404 and 5xx', async () => {
    const fetcher = new Fetcher(new FakeTransport({ ...robotsOk, '/gallery/2/x': { status: 500 } }), fastConfig, noSleep)
    await expect(fetcher.getHtml(PAGE)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(fetcher.getHtml('https://www.behance.net/gallery/2/x')).rejects.toMatchObject({ code: 'UPSTREAM' })
  })

  it('retries 429 with backoff, then gives up as RATE_LIMITED', async () => {
    const sleeps: number[] = []
    const sleep = async (ms: number) => void sleeps.push(ms)

    const recovers = new FakeTransport({ ...robotsOk, '/gallery/1/x': [{ status: 429, retryAfter: 3 }, { body: 'ok' }] })
    expect(await new Fetcher(recovers, { ...fastConfig, minIntervalMs: 0 }, sleep).getHtml(PAGE)).toBe('ok')
    expect(sleeps).toContain(3000)

    const stuck = new FakeTransport({ ...robotsOk, '/gallery/1/x': { status: 429 } })
    await expect(new Fetcher(stuck, { ...fastConfig, minIntervalMs: 0 }, sleep).getHtml(PAGE)).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    expect(stuck.pageCalls()).toHaveLength(3)

    const longWait = new FakeTransport({ ...robotsOk, '/gallery/1/x': { status: 429, retryAfter: 3600 } })
    await expect(new Fetcher(longWait, { ...fastConfig, minIntervalMs: 0 }, sleep).getHtml(PAGE)).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    expect(longWait.pageCalls()).toHaveLength(1)
  })
})

describe('HttpTransport', () => {
  const options = { userAgent: 'test-agent', timeoutMs: 1000, maxBodyBytes: 1000 }
  const guard = (url: string) => {
    if (new URL(url).hostname !== 'www.behance.net') throw new Error(`refused ${url}`)
  }

  it('sends an honest user agent and no cookies', async () => {
    let seen: RequestInit | undefined
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      seen = init
      return new Response('body', { status: 200 })
    }) as unknown as typeof fetch
    const response = await new HttpTransport({ ...options, fetchImpl }).get({ url: 'https://www.behance.net/a', guard })
    expect(response).toMatchObject({ status: 200, body: 'body' })
    const headers = seen!.headers as Record<string, string>
    expect(headers['User-Agent']).toBe('test-agent')
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain('cookie')
    expect(seen!.redirect).toBe('manual')
  })

  it('checks every redirect hop and refuses to leave Behance', async () => {
    const visited: string[] = []
    const fetchImpl = (async (url: string) => {
      visited.push(url)
      if (url.endsWith('/a')) return new Response(null, { status: 302, headers: { location: '/b' } })
      return new Response(null, { status: 302, headers: { location: 'https://evil.example/steal' } })
    }) as unknown as typeof fetch
    await expect(new HttpTransport({ ...options, fetchImpl }).get({ url: 'https://www.behance.net/a', guard })).rejects.toThrow(/refused https:\/\/evil\.example/)
    expect(visited).toEqual(['https://www.behance.net/a', 'https://www.behance.net/b'])
  })

  it('caps the body size and reports network failures', async () => {
    const big = (async () => new Response('x'.repeat(5000))) as unknown as typeof fetch
    await expect(new HttpTransport({ ...options, fetchImpl: big }).get({ url: 'https://www.behance.net/a', guard })).rejects.toMatchObject({ code: 'UPSTREAM' })
    const down = (async () => { throw new Error('ECONNRESET') }) as unknown as typeof fetch
    await expect(new HttpTransport({ ...options, fetchImpl: down }).get({ url: 'https://www.behance.net/a', guard })).rejects.toMatchObject({ code: 'NETWORK' })
  })
})

describe('Throttle', () => {
  it('runs one job at a time, spaced by the minimum interval', async () => {
    let clock = 0
    const starts: number[] = []
    const throttle = new Throttle(1000, async (ms) => void (clock += ms), () => clock)
    await Promise.all([1, 2, 3].map(() => throttle.run(async () => void starts.push(clock))))
    expect(starts).toEqual([0, 1000, 2000])
  })

  it('keeps working after a job fails', async () => {
    const throttle = new Throttle(0)
    await expect(throttle.run(async () => { throw new Error('boom') })).rejects.toThrow('boom')
    expect(await throttle.run(async () => 'fine')).toBe('fine')
  })
})

describe('TtlCache', () => {
  it('expires entries and evicts the least recently used', () => {
    let clock = 0
    const cache = new TtlCache<string>(100, 2, () => clock)
    cache.set('a', '1'); cache.set('b', '2')
    expect(cache.get('a')).toBe('1')
    cache.set('c', '3')
    expect(cache.get('b')).toBeUndefined()
    expect(cache.get('a')).toBe('1')
    clock = 101
    expect(cache.get('a')).toBeUndefined()
  })
})
