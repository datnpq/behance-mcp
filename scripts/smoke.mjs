#!/usr/bin/env node
// Offline smoke test: starts the built server over stdio, exactly as an MCP client would,
// and exercises the tools that need no network. It never contacts Behance.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'

const root = new URL('..', import.meta.url)
const fixtures = fileURLToPath(new URL('test/fixtures/', root))

const client = new Client({ name: 'smoke', version: '0.0.0' })
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('dist/index.js', root))],
    env: { ...process.env, BEHANCE_MCP_HTML_DIR: fixtures },
    stderr: 'inherit',
  })
)

function check(label, condition) {
  if (!condition) throw new Error(`smoke check failed: ${label}`)
  console.log(`ok  ${label}`)
}

const { tools } = await client.listTools()
check(`lists ${tools.length} tools`, tools.length === 5)

const resolved = await client.callTool({ name: 'resolve_url', arguments: { url: 'https://www.behance.net/gallery/42/Name' } })
check('resolve_url classifies a project link', resolved.structuredContent?.kind === 'project')

const fromFile = await client.callTool({ name: 'parse_page', arguments: { file: 'project.html' } })
check('parse_page reads a saved file', fromFile.structuredContent?.project?.moduleCount === 5)

const html = readFileSync(new URL('test/fixtures/profile.html', root), 'utf8')
const fromHtml = await client.callTool({ name: 'parse_page', arguments: { html } })
check('parse_page reads inline HTML', fromHtml.structuredContent?.profile?.username === 'examplestudio')

const refused = await client.callTool({ name: 'get_project', arguments: { project: 'https://example.com/gallery/1/x' } })
check('get_project refuses non-Behance hosts', refused.isError === true)

await client.close()
console.log('smoke test passed (offline tools only; no request was sent to Behance)')
