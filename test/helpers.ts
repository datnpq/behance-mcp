import { readFileSync } from 'node:fs'
import type { PageResponse, Transport, TransportRequest } from '../src/http/transport.js'

export const fixture = (name: string): string => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

/** A transport that serves canned responses and records what was asked of it. */
export class FakeTransport implements Transport {
  readonly name = 'fake'
  readonly calls: string[] = []

  constructor(private readonly routes: Record<string, Partial<PageResponse>[] | Partial<PageResponse>>) {}

  async get({ url, guard }: TransportRequest): Promise<PageResponse> {
    guard(url)
    this.calls.push(url)
    const path = new URL(url).pathname
    const route = this.routes[path]
    if (!route) return { status: 404, url, body: '' }
    const next = Array.isArray(route) ? (route.length > 1 ? route.shift()! : route[0]!) : route
    return { status: 200, url, body: '', ...next }
  }

  pageCalls(): string[] {
    return this.calls.filter((u) => !u.endsWith('/robots.txt'))
  }
}

export const fastConfig = { minIntervalMs: 500, maxRetries: 2, cacheTtlMs: 60_000, cacheMaxEntries: 10, respectRobots: true }
export const noSleep = async (): Promise<void> => undefined
