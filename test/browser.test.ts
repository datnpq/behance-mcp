import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BrowserTransport } from '../src/http/browser.js'
import { parseProjectHtml } from '../src/behance/project.js'
import { fixture } from './helpers.js'

// Opt-in: needs playwright-core and a local Chrome/Edge. Loads pages from a local server only.
//   BEHANCE_MCP_TEST_BROWSER=chrome npx vitest run test/browser.test.ts
const channel = process.env.BEHANCE_MCP_TEST_BROWSER

describe.skipIf(!channel)('BrowserTransport (local server only)', () => {
  let server: Server
  let origin: string
  const transport = new BrowserTransport({ timeoutMs: 15_000, channel: channel ?? 'chrome', headless: true })

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/project') {
        res.writeHead(200, { 'content-type': 'text/html' }).end(fixture('project.html'))
      } else if (req.url === '/robots.txt') {
        res.writeHead(200, { 'content-type': 'text/plain' }).end('User-agent: *\nDisallow: /x')
      } else if (req.url === '/late') {
        // A refusal whose page then builds the data element with a script.
        res.writeHead(403, { 'content-type': 'text/html' }).end(
          '<html><body><script>const s=document.createElement("script");s.type="application/json";s.id="beconfig-store_state";s.textContent="{}";document.head.appendChild(s)</script></body></html>'
        )
      } else if (req.url === '/leave') {
        // Same server under another host name: a different origin as far as the guard is concerned.
        res.writeHead(302, { location: `http://localhost:${(server.address() as AddressInfo).port}/project` }).end()
      } else {
        res.writeHead(403, { 'content-type': 'text/html' }).end('<html><body>denied</body></html>')
      }
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await transport.close()
    await new Promise((resolve) => server.close(resolve))
  })

  const sameOrigin = (url: string) => {
    if (!url.startsWith(origin)) throw new Error(`refused ${url}`)
  }

  it('returns page HTML that the parser understands', async () => {
    const response = await transport.get({ url: `${origin}/project`, guard: sameOrigin })
    expect(response.status).toBe(200)
    expect(parseProjectHtml(response.body).name).toBe('Aurora Coffee Rebrand')
  }, 30_000)

  it('returns plain text bodies unwrapped', async () => {
    const response = await transport.get({ url: `${origin}/robots.txt`, guard: sameOrigin })
    expect(response).toMatchObject({ status: 200, body: 'User-agent: *\nDisallow: /x' })
  }, 30_000)

  it('reports a refusal status as it is', async () => {
    const response = await transport.get({ url: `${origin}/denied`, guard: sameOrigin })
    expect(response.status).toBe(403)
  }, 30_000)

  it('keeps a refusal a refusal even if the page fills in afterwards', async () => {
    const response = await transport.get({ url: `${origin}/late`, guard: sameOrigin })
    expect(response.status).toBe(403)
    expect(response.body).toContain('beconfig-store_state')
  }, 30_000)

  it('aborts navigations that the guard refuses', async () => {
    await expect(transport.get({ url: `${origin}/leave`, guard: sameOrigin })).rejects.toThrow(/refused/)
  }, 30_000)
})
