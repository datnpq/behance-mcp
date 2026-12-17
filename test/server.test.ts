import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/client'
import { InMemoryTransport } from '@modelcontextprotocol/server'
import { afterEach, describe, expect, it } from 'vitest'
import { BehanceError } from '../src/errors.js'
import { createServer, type ServerDeps } from '../src/server.js'
import { fixture } from './helpers.js'

const closers: (() => Promise<void>)[] = []
afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()))
})

async function connect(pages: Record<string, string | Error>, htmlDir?: string) {
  const requested: string[] = []
  const fetcher: ServerDeps['fetcher'] = {
    transportName: 'fake',
    async getHtml(url) {
      requested.push(url)
      const page = pages[url]
      if (page === undefined) throw new BehanceError('NOT_FOUND', `no page at ${url}`)
      if (page instanceof Error) throw page
      return page
    },
  }
  const server = createServer({ fetcher, config: { htmlDir, maxBodyBytes: 1_000_000 } })
  const client = new Client({ name: 'test-client', version: '0.0.0' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverSide), client.connect(clientSide)])
  closers.push(() => client.close(), () => server.close())
  return { client, requested }
}

const errorOf = (result: { content?: unknown }) =>
  JSON.parse((result.content as { text: string }[])[0]!.text).error as { code: string; message: string; hint?: string }

describe('MCP server', () => {
  it('lists read-only tools with schemas, and a prompt', async () => {
    const { client } = await connect({})
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual(['get_profile', 'get_project', 'inspect_page_state', 'parse_page', 'resolve_url'])
    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy()
      expect(tool.annotations?.readOnlyHint, tool.name).toBe(true)
      expect(tool.outputSchema, tool.name).toBeTruthy()
    }
    const { prompts } = await client.listPrompts()
    expect(prompts.map((p) => p.name)).toEqual(['study_project'])
  })

  it('get_project returns structured data for an id or a URL', async () => {
    const url = 'https://www.behance.net/gallery/100000001/project'
    const { client, requested } = await connect({ [url]: fixture('project.html') })
    const result = await client.callTool({ name: 'get_project', arguments: { project: '100000001', max_modules: 1 } })
    expect(result.isError).toBeFalsy()
    expect(requested).toEqual([url])
    expect(result.structuredContent).toMatchObject({ name: 'Aurora Coffee Rebrand', moduleCount: 5, modulesTruncated: true })
    expect((result.structuredContent as { modules: unknown[] }).modules).toHaveLength(1)
    expect(JSON.parse((result.content as { text: string }[])[0]!.text)).toEqual(result.structuredContent)
  })

  it('reports upstream refusals as tool errors with a code and a hint', async () => {
    const url = 'https://www.behance.net/gallery/5/project'
    const { client } = await connect({ [url]: new BehanceError('BLOCKED', 'Behance refused this automated request (HTTP 403).', { hint: 'use parse_page' }) })
    const result = await client.callTool({ name: 'get_project', arguments: { project: '5' } })
    expect(result.isError).toBe(true)
    expect(errorOf(result)).toEqual({ code: 'BLOCKED', message: 'Behance refused this automated request (HTTP 403).', hint: 'use parse_page' })
  })

  it('does not leak internals for unexpected errors', async () => {
    const url = 'https://www.behance.net/gallery/6/project'
    const { client } = await connect({ [url]: new Error('secret stack detail') })
    const result = await client.callTool({ name: 'get_project', arguments: { project: '6' } })
    expect(result.isError).toBe(true)
    expect(errorOf(result).code).toBe('INTERNAL')
    expect(JSON.stringify(result)).not.toContain('secret stack detail')
  })

  it('refuses URLs outside Behance before fetching anything', async () => {
    const { client, requested } = await connect({})
    for (const args of [
      { name: 'get_project', arguments: { project: 'https://evil.example/gallery/1/x' } },
      { name: 'get_profile', arguments: { profile: 'https://evil.example/user' } },
      { name: 'inspect_page_state', arguments: { url: 'http://169.254.169.254/latest/meta-data' } },
    ]) {
      const result = await client.callTool(args)
      expect(result.isError, args.name).toBe(true)
      expect(errorOf(result).code, args.name).toBe('INVALID_INPUT')
    }
    expect(requested).toEqual([])
  })

  it('get_profile accepts a username', async () => {
    const { client } = await connect({ 'https://www.behance.net/examplestudio': fixture('profile.html') })
    const result = await client.callTool({ name: 'get_profile', arguments: { profile: '@examplestudio' } })
    expect(result.structuredContent).toMatchObject({ username: 'examplestudio', stats: { followers: 1200 } })
  })

  it('parse_page works offline on supplied HTML and detects the kind', async () => {
    const { client, requested } = await connect({})
    const project = await client.callTool({ name: 'parse_page', arguments: { html: fixture('project-legacy.html') } })
    expect(project.structuredContent).toMatchObject({ kind: 'project', project: { id: 100000002 } })
    const profile = await client.callTool({ name: 'parse_page', arguments: { html: fixture('profile.html') } })
    expect(profile.structuredContent).toMatchObject({ kind: 'profile', profile: { username: 'examplestudio' } })
    const gated = await client.callTool({ name: 'parse_page', arguments: { html: fixture('project-mature.html') } })
    expect(errorOf(gated).code).toBe('LOGIN_REQUIRED')
    const unknown = await client.callTool({ name: 'parse_page', arguments: { html: '<html></html>' } })
    expect(errorOf(unknown).code).toBe('PARSE_ERROR')
    expect(requested).toEqual([])
  })

  it('parse_page reads files only from the configured folder', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'behance-mcp-'))
    const inside = path.join(dir, 'pages')
    const { mkdirSync } = await import('node:fs')
    mkdirSync(inside)
    writeFileSync(path.join(inside, 'saved.html'), fixture('project.html'))
    writeFileSync(path.join(dir, 'outside.html'), fixture('project.html'))
    writeFileSync(path.join(inside, 'notes.txt'), 'secret')

    const { client } = await connect({}, inside)
    const good = await client.callTool({ name: 'parse_page', arguments: { file: 'saved.html' } })
    expect(good.structuredContent).toMatchObject({ kind: 'project' })

    for (const file of ['../outside.html', path.join(dir, 'outside.html'), 'notes.txt', 'missing.html']) {
      const result = await client.callTool({ name: 'parse_page', arguments: { file } })
      expect(result.isError, file).toBe(true)
      expect(JSON.stringify(result), file).not.toContain('secret')
    }

    const disabled = await connect({})
    const off = await disabled.client.callTool({ name: 'parse_page', arguments: { file: 'saved.html' } })
    expect(errorOf(off).message).toMatch(/disabled/)
  })

  it('inspect_page_state outlines structure without values', async () => {
    const { client } = await connect({})
    const result = await client.callTool({
      name: 'inspect_page_state',
      arguments: { html: fixture('project.html'), path: 'project.project.stats', depth: 2 },
    })
    expect(result.structuredContent).toMatchObject({
      found: true,
      metaKeys: ['canonical', 'og:image', 'og:title', 'og:url'],
      outline: { views: { all: 'number' }, appreciations: { all: 'number' }, comments: { all: 'number' } },
    })
    expect(JSON.stringify(result.structuredContent)).not.toContain('Aurora')
    const none = await client.callTool({ name: 'inspect_page_state', arguments: { html: '<html></html>' } })
    expect(none.structuredContent).toMatchObject({ found: false, outline: null })
  })

  it('resolve_url classifies links offline', async () => {
    const { client, requested } = await connect({})
    const project = await client.callTool({ name: 'resolve_url', arguments: { url: 'https://www.behance.net/gallery/42/Name' } })
    expect(project.structuredContent).toEqual({ kind: 'project', id: '42', slug: 'Name', url: 'https://www.behance.net/gallery/42/Name', supported: true })
    const search = await client.callTool({ name: 'resolve_url', arguments: { url: 'https://www.behance.net/search/projects?search=logo' } })
    expect(search.structuredContent).toMatchObject({ kind: 'search', supported: false })
    expect(requested).toEqual([])
  })

  it('rejects malformed arguments', async () => {
    const { client } = await connect({})
    const result = await client.callTool({ name: 'get_project', arguments: { project: '1', max_modules: 9999 } }).catch((e: Error) => e)
    const failed = result instanceof Error || (result as { isError?: boolean }).isError === true
    expect(failed).toBe(true)
  })
})
