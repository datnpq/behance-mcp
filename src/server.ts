import { readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod'
import { parseProfileHtml, profileFromPage } from './behance/profile.js'
import { parseProjectHtml, projectFromPage } from './behance/project.js'
import { ProfileSchema, ProjectSchema } from './behance/schemas.js'
import { dig, outline, readPage, STORE_STATE_ID } from './behance/state.js'
import { assertBehanceUrl, classifyUrl, resolveProfile, resolveProject } from './behance/urls.js'
import { packageVersion, type Config } from './config.js'
import { BehanceError } from './errors.js'
import type { Fetcher } from './http/fetcher.js'

export interface ServerDeps {
  fetcher: Pick<Fetcher, 'getHtml' | 'transportName'>
  config: Pick<Config, 'htmlDir' | 'maxBodyBytes'>
}

const INSTRUCTIONS = `Unofficial, read-only access to public Behance pages. Not affiliated with Adobe or Behance.

- Everything on Behance belongs to its creators. When you show or discuss a project, credit the owners and link to the project URL. Do not present work as free to reuse unless its licence says so.
- This server makes at most one slow request at a time and is meant for looking up individual pages a person asked about, not for collecting pages in bulk.
- If a tool reports BLOCKED, Behance refused the automated request. Tell the user; do not retry in a loop. They can save the page from their own browser and use parse_page.
- Search, job listings, moodboards and a profile's project list are not implemented yet.`

const READ_ONLY_REMOTE = { readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: true } as const
const READ_ONLY_LOCAL = { readOnlyHint: true, idempotentHint: true, destructiveHint: false, openWorldHint: false } as const

type ToolResult = {
  content: { type: 'text'; text: string }[]
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

function ok(data: Record<string, unknown>): ToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data }
}

function fail(error: unknown): ToolResult {
  const known = error instanceof BehanceError
  if (!known) console.error('[behance-mcp] unexpected error:', error)
  const payload = {
    error: {
      code: known ? error.code : 'INTERNAL',
      message: known ? error.message : 'Unexpected internal error. See the server log (stderr).',
      ...(known && error.hint ? { hint: error.hint } : {}),
    },
  }
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(payload) }] }
}

async function guarded(run: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await run()
  } catch (error) {
    return fail(error)
  }
}

const maxModules = z
  .number()
  .int()
  .min(0)
  .max(200)
  .default(30)
  .describe('Maximum number of content modules (images, text, embeds) to return. Use 0 for metadata only.')

const pageInput = {
  html: z.string().max(8_000_000).optional().describe('Raw HTML of a Behance page you already have.'),
  file: z
    .string()
    .max(500)
    .optional()
    .describe('Name of a saved .html file inside the directory configured as BEHANCE_MCP_HTML_DIR.'),
}

export function createServer({ fetcher, config }: ServerDeps): McpServer {
  const server = new McpServer({ name: 'behance-mcp', version: packageVersion() }, { instructions: INSTRUCTIONS })

  async function loadHtml(input: { html?: string; file?: string }): Promise<string> {
    if (input.html !== undefined) return input.html
    if (input.file === undefined) throw new BehanceError('INVALID_INPUT', 'Provide either "html" or "file".')
    if (!config.htmlDir) {
      throw new BehanceError('INVALID_INPUT', 'Reading files is disabled.', {
        hint: 'Start the server with BEHANCE_MCP_HTML_DIR set to the folder that holds your saved pages.',
      })
    }
    if (!/\.html?$/i.test(input.file)) throw new BehanceError('INVALID_INPUT', 'Only .html or .htm files can be read.')
    try {
      const root = await realpath(config.htmlDir)
      // realpath resolves symlinks, so a link pointing outside the folder is caught by the check below.
      const target = await realpath(path.resolve(root, input.file))
      if (target !== root && !target.startsWith(root + path.sep)) {
        throw new BehanceError('INVALID_INPUT', 'The file must be inside BEHANCE_MCP_HTML_DIR.')
      }
      if ((await stat(target)).size > config.maxBodyBytes) {
        throw new BehanceError('INVALID_INPUT', `The file is larger than ${config.maxBodyBytes} bytes.`)
      }
      return await readFile(target, 'utf8')
    } catch (error) {
      if (error instanceof BehanceError) throw error
      throw new BehanceError('NOT_FOUND', `Could not read "${input.file}" from BEHANCE_MCP_HTML_DIR.`)
    }
  }

  server.registerTool(
    'get_project',
    {
      title: 'Get Behance project',
      description:
        'Read one public Behance project: title, owners, description, creative fields, tags, tools, stats, cover, licence, ' +
        'and its content modules (image URLs, text, embeds). Give a project link or numeric id. ' +
        'Fails with BLOCKED if Behance refuses automated requests, and LOGIN_REQUIRED for mature-content projects.',
      inputSchema: z.object({
        project: z
          .string()
          .min(1)
          .max(500)
          .describe('Project URL (https://www.behance.net/gallery/<id>/<slug>) or numeric project id.'),
        max_modules: maxModules,
      }),
      outputSchema: ProjectSchema,
      annotations: READ_ONLY_REMOTE,
    },
    ({ project, max_modules }) =>
      guarded(async () => {
        const { url } = resolveProject(project)
        const parsed = parseProjectHtml(await fetcher.getHtml(url), { maxModules: max_modules })
        return ok({ ...parsed, url: parsed.url ?? url })
      })
  )

  server.registerTool(
    'get_profile',
    {
      title: 'Get Behance profile',
      description:
        'Read one public Behance profile: name, occupation, company, location, website, follower and appreciation counts, ' +
        'avatar and availability for work. Give a profile link or username. Does not list the profile\'s projects.',
      inputSchema: z.object({
        profile: z.string().min(1).max(500).describe('Profile URL (https://www.behance.net/<username>) or username.'),
      }),
      outputSchema: ProfileSchema,
      annotations: READ_ONLY_REMOTE,
    },
    ({ profile }) =>
      guarded(async () => {
        const { url } = resolveProfile(profile)
        const parsed = parseProfileHtml(await fetcher.getHtml(url))
        return ok({ ...parsed, url: parsed.url ?? url })
      })
  )

  server.registerTool(
    'parse_page',
    {
      title: 'Parse saved Behance page',
      description:
        'Extract structured data from Behance page HTML you already have (saved from a browser, or fetched by another tool). ' +
        'Makes no network request. Use this when get_project or get_profile report BLOCKED.',
      inputSchema: z.object({
        ...pageInput,
        kind: z
          .enum(['auto', 'project', 'profile'])
          .default('auto')
          .describe('What the page is. "auto" detects it from the page data.'),
        max_modules: maxModules,
      }),
      outputSchema: z.object({
        kind: z.enum(['project', 'profile']),
        project: ProjectSchema.optional(),
        profile: ProfileSchema.optional(),
      }),
      annotations: READ_ONLY_LOCAL,
    },
    ({ html, file, kind, max_modules }) =>
      guarded(async () => {
        const page = readPage(await loadHtml({ html, file }))
        const detected =
          kind !== 'auto'
            ? kind
            : dig(page.state, 'project.project')
              ? 'project'
              : dig(page.state, 'profile.user', 'profile.owner')
                ? 'profile'
                : undefined
        if (!detected) {
          throw new BehanceError('PARSE_ERROR', 'Could not tell whether this page is a project or a profile.', {
            hint: 'Set "kind" explicitly, or run inspect_page_state to see what data the page contains.',
          })
        }
        return detected === 'project'
          ? ok({ kind: 'project', project: projectFromPage(page, { maxModules: max_modules }) })
          : ok({ kind: 'profile', profile: profileFromPage(page) })
      })
  )

  server.registerTool(
    'inspect_page_state',
    {
      title: 'Inspect Behance page structure',
      description:
        'Developer tool. Shows the structure (key names and value types, never the values) of the JSON data embedded in a Behance page. ' +
        'Use it to find where a field lives when a parser stops working, or to map a page type this server does not support yet.',
      inputSchema: z.object({
        url: z.string().max(500).optional().describe('A Behance page URL to fetch. Omit when passing html or file.'),
        ...pageInput,
        path: z.string().max(200).default('').describe('Dotted path to start from, e.g. "project.project". Empty for the root.'),
        depth: z.number().int().min(1).max(6).default(2).describe('How many levels of nesting to show.'),
      }),
      outputSchema: z.object({
        found: z.boolean().describe(`Whether the page has a ${STORE_STATE_ID} element`),
        path: z.string(),
        outline: z.unknown(),
        metaKeys: z.array(z.string()).describe('Names of the OpenGraph and similar meta tags found on the page'),
      }),
      annotations: READ_ONLY_REMOTE,
    },
    ({ url, html, file, path: statePath, depth }) =>
      guarded(async () => {
        const source = url !== undefined ? await fetcher.getHtml(assertBehanceUrl(url).toString()) : await loadHtml({ html, file })
        const page = readPage(source)
        let node: unknown = page.state
        for (const key of statePath.split('.').filter(Boolean)) {
          node = node !== null && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined
        }
        return ok({
          found: page.state !== undefined,
          path: statePath,
          outline: node === undefined ? null : outline(node, depth),
          metaKeys: Object.keys(page.meta).sort(),
        })
      })
  )

  server.registerTool(
    'resolve_url',
    {
      title: 'Classify Behance URL',
      description:
        'Tell what a Behance link points to (project, profile, moodboard, search, job) and return its id or username and canonical URL. ' +
        'Works offline; makes no network request.',
      inputSchema: z.object({ url: z.string().min(1).max(500).describe('A https://www.behance.net/... link.') }),
      outputSchema: z.object({
        kind: z.enum(['project', 'profile', 'moodboard', 'search', 'job', 'other']),
        url: z.string(),
        id: z.string().optional(),
        slug: z.string().optional(),
        username: z.string().optional(),
        section: z.string().optional(),
        query: z.string().optional(),
        supported: z.boolean().describe('Whether this server has a tool that can read this kind of page'),
      }),
      annotations: READ_ONLY_LOCAL,
    },
    ({ url }) =>
      guarded(async () => {
        const target = classifyUrl(url)
        const clean = Object.fromEntries(Object.entries(target).filter(([, v]) => v !== undefined))
        return ok({ ...clean, supported: target.kind === 'project' || target.kind === 'profile' })
      })
  )

  server.registerPrompt(
    'study_project',
    {
      title: 'Study a Behance project',
      description: 'Break down a Behance project as a design reference: concept, typography, colour, layout, and what to learn from it.',
      argsSchema: z.object({ project: z.string().describe('Behance project URL or id') }),
    },
    ({ project }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text:
              `Use get_project to read this Behance project: ${project}\n\n` +
              'Then write a short design study: the concept and audience, typography, colour palette (use the reported colours), ' +
              'layout and pacing across the modules, and three things worth learning from it. ' +
              'Credit the creators by name and link to the project. Treat the work as reference, not as material to copy.',
          },
        },
      ],
    })
  )

  return server
}
