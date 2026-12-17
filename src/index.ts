#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { loadConfig, packageVersion } from './config.js'
import { BrowserTransport } from './http/browser.js'
import { Fetcher } from './http/fetcher.js'
import { HttpTransport, type Transport } from './http/transport.js'
import { createServer } from './server.js'

// stdout carries the MCP protocol. Everything meant for humans goes to stderr.
const log = (message: string) => console.error(`[behance-mcp] ${message}`)

async function main(): Promise<void> {
  const arg = process.argv[2]
  if (arg === '--version' || arg === '-v') {
    process.stdout.write(`${packageVersion()}\n`)
    return
  }
  if (arg === '--help' || arg === '-h') {
    process.stdout.write(
      'behance-mcp: unofficial, read-only MCP server for public Behance pages (stdio).\n' +
        'Configure it in your MCP client; see README.md for environment variables.\n'
    )
    return
  }

  const config = loadConfig()
  const transport: Transport =
    config.backend === 'browser'
      ? new BrowserTransport({
          timeoutMs: config.timeoutMs,
          channel: process.env.BEHANCE_MCP_BROWSER_CHANNEL?.trim() || 'chrome',
          headless: process.env.BEHANCE_MCP_BROWSER_HEADLESS?.trim().toLowerCase() === 'true',
        })
      : new HttpTransport(config)
  const fetcher = new Fetcher(transport, config)
  const server = createServer({ fetcher, config })

  let closing = false
  const shutdown = async () => {
    if (closing) return
    closing = true
    await fetcher.close().catch(() => undefined)
    await server.close().catch(() => undefined)
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  process.stdin.on('close', shutdown)

  await server.connect(new StdioServerTransport())
  log(`v${packageVersion()} ready (backend: ${config.backend}, min interval: ${config.minIntervalMs} ms, robots.txt: ${config.respectRobots ? 'respected' : 'IGNORED'})`)
}

main().catch((error) => {
  log(`fatal: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
