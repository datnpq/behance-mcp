# behance-mcp

A community [Model Context Protocol](https://modelcontextprotocol.io/) server that lets AI assistants read public [Behance](https://www.behance.net/) pages: projects and profiles, as clean structured data.

**Unofficial.** Not affiliated with, endorsed by, or supported by Adobe or Behance. Read-only. No API key, no login.

[Tiếng Việt](README.vi.md) · [Architecture](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md) · [Research notes](docs/RESEARCH.md)

## Status: early, and honest about it

| | |
|---|---|
| Parsers, URL handling, rate limiting, robots.txt, MCP layer | Covered by 58 automated tests (5 of them opt-in, for the browser backend) |
| Test fixtures | **Synthetic** (hand-written from the page structure documented by other open-source tools) |
| Tested against live Behance | **Not yet.** No live request was made while building v0.1 |
| Likely first-run experience with the default backend | Behance is reported to refuse most non-browser clients, so expect `BLOCKED`. See [When Behance says no](#when-behance-says-no) |

If you try it against real pages, please [tell us what happened](https://github.com/datnpq/behance-mcp/issues/new/choose). Real-page reports and anonymised fixtures are the most useful contribution right now.

## What it does

| Tool | What you get | Network |
|------|--------------|---------|
| `get_project` | Title, owners, description, creative fields, tags, tools, stats, cover, colours, licence, and content modules (image URLs, text, embeds) | 1 request |
| `get_profile` | Name, occupation, company, location, website, stats, avatar, availability | 1 request |
| `parse_page` | The same data, from HTML you already have (pasted, or a saved file) | none |
| `inspect_page_state` | The *structure* of a page's embedded data (keys and types, no values). For fixing parsers and mapping new page types | 0–1 request |
| `resolve_url` | What a Behance link points to, its id or username, and a canonical URL | none |

Plus one prompt, `study_project`, which turns a project into a short design study with credit to its creators.

**Not implemented yet:** search, job listings, moodboards, a profile's project list. See the [roadmap](docs/ROADMAP.md) for why and how to help.

## Install

Requires Node.js 20 or newer. The package is not on npm yet, so run it from source:

```bash
git clone https://github.com/datnpq/behance-mcp.git
cd behance-mcp
npm install
npm run build
npm run smoke   # offline check: starts the server and calls the tools that need no network
```

### Claude Code

```bash
claude mcp add --transport stdio behance -- node /absolute/path/to/behance-mcp/dist/index.js
```

### Claude Desktop and other clients

Add this to your client's MCP configuration (for Claude Desktop: `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "behance": {
      "command": "node",
      "args": ["/absolute/path/to/behance-mcp/dist/index.js"]
    }
  }
}
```

Most MCP clients accept the same `command` / `args` pair; the file name and top-level key differ by client, so check your client's documentation.

## Configuration

All settings are optional environment variables.

| Variable | Default | Meaning |
|----------|---------|---------|
| `BEHANCE_MCP_BACKEND` | `http` | `http`: plain request. `browser`: load pages in a browser on your machine (experimental, see below) |
| `BEHANCE_MCP_MIN_INTERVAL_MS` | `2000` | Minimum gap between requests to Behance. Cannot go below 500 |
| `BEHANCE_MCP_CACHE_TTL_SECONDS` | `600` | How long a fetched page is reused. `0` disables the cache |
| `BEHANCE_MCP_TIMEOUT_MS` | `20000` | Per-request timeout |
| `BEHANCE_MCP_MAX_RETRIES` | `2` | Retries for HTTP 429 / 503 only, honouring `Retry-After` |
| `BEHANCE_MCP_RESPECT_ROBOTS` | `true` | Check `robots.txt` before every request. Turning this off is your responsibility |
| `BEHANCE_MCP_HTML_DIR` | unset | Folder from which `parse_page` may read saved `.html` files. Unset means file reading is off |
| `BEHANCE_MCP_CONTACT` | unset | A URL or address added to the user agent so the site can reach the operator |
| `BEHANCE_MCP_USER_AGENT` | `behance-mcp/<version> (unofficial community MCP server; read-only)` | Full user agent override |
| `BEHANCE_MCP_BROWSER_CHANNEL` | `chrome` | Browser for the `browser` backend (`chrome`, `msedge`, ...) |
| `BEHANCE_MCP_BROWSER_HEADLESS` | `false` | Run that browser without a window |

## When Behance says no

Behance has no public API for new developers, and it is reported to turn away most requests that do not come from a browser. This server **does not try to get around that**: it does not solve challenges, fake browser fingerprints, forge tokens, or sign in. When a request is refused, the tool returns a `BLOCKED` error and says so.

You then have two clean options:

1. **Bring the page yourself.** Open the project in your browser, save the page (`Ctrl+S`, "Webpage, HTML only") into a folder, start the server with `BEHANCE_MCP_HTML_DIR` pointing at that folder, and ask the assistant to use `parse_page` with the file name. No request leaves the server.
2. **Use the browser backend** (experimental). `npm install playwright-core`, then set `BEHANCE_MCP_BACKEND=browser`. Pages are loaded in the real Chrome or Edge already on your machine, in a fresh window with no cookies and no login, at the same slow pace and under the same robots.txt check. A page the site refuses is still reported as `BLOCKED`. Unlike the plain backend, a browser also runs the page's own scripts, which make extra requests this server does not control. It has been tested against a local test server only.

## Use it responsibly

- **The work belongs to its creators.** Credit them and link to the project. A licence field that is empty does not mean "free to use".
- **Adobe's terms apply to you.** The [Adobe General Terms of Use](https://www.adobe.com/legal/terms.html) restrict automated data gathering and using content to train machine-learning models. Read them and decide whether your use is acceptable; that responsibility is yours, not this project's.
- **This is a lookup tool, not a crawler.** One request at a time, a 2-second gap, a cache, and no bulk or download tools. Please keep it that way in forks.

## Error codes

Tools return `isError: true` with `{ "error": { "code", "message", "hint" } }`.

| Code | Meaning |
|------|---------|
| `INVALID_INPUT` | Not a Behance URL, id or username |
| `NOT_FOUND` | No such page (deleted, private or mistyped) |
| `BLOCKED` | Behance refused the automated request |
| `RATE_LIMITED` | Behance asked the client to slow down |
| `ROBOTS_DISALLOWED` | `robots.txt` asks automated clients not to fetch this path |
| `LOGIN_REQUIRED` | Mature-content project, visible only to signed-in adults |
| `PARSE_ERROR` | The page has no data the parser recognises (Behance may have changed) |
| `NETWORK` / `UPSTREAM` | Connection failure, an unexpected answer from Behance, or robots.txt could not be retrieved |

## Development

```bash
npm test            # unit + in-process MCP tests (no network)
npm run typecheck
npm run lint
npm run smoke       # builds must exist: npm run build first
BEHANCE_MCP_TEST_BROWSER=chrome npm test   # also run the browser-backend tests against a local server
```

Start with [CONTRIBUTING.md](CONTRIBUTING.md): it explains how to fix a parser when Behance changes, how to add a real fixture safely, and how to add a tool.

## Credits

Inspired by [Arnonfr/behance-mcp-server](https://github.com/Arnonfr/behance-mcp-server), which showed the demand for a free Behance MCP. This is an independent rewrite with a different design (embedded-data parsing instead of CSS selectors, explicit access policy, tests). Knowledge of Behance's page structure comes from reading how open-source projects such as gallery-dl, behance-dl and danbooru describe it; no code was copied from them. See [docs/RESEARCH.md](docs/RESEARCH.md).

## Licence

[MIT](LICENSE). Behance is a trademark of Adobe Inc.
