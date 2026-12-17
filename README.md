<div align="center">

# behance-mcp

**Give your AI assistant eyes on Behance.**

A community [Model Context Protocol](https://modelcontextprotocol.io/) server that turns public [Behance](https://www.behance.net/) projects and profiles into clean, structured data.
Read-only · no API key · no login · polite by design.

[![CI](https://github.com/datnpq/behance-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/datnpq/behance-mcp/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/datnpq/behance-mcp?style=flat&logo=github)](https://github.com/datnpq/behance-mcp/stargazers)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](package.json)
[![MCP SDK](https://img.shields.io/badge/MCP%20SDK-v2-8A2BE2)](https://modelcontextprotocol.io/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Good first issues](https://img.shields.io/github/issues/datnpq/behance-mcp/good%20first%20issue?label=good%20first%20issues&color=7057ff)](https://github.com/datnpq/behance-mcp/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)

[Tiếng Việt](README.vi.md) · [Quick start](#quick-start) · [Tools](#tools) · [Roadmap](#roadmap) · [Contribute](#build-it-with-us) · [Architecture](docs/ARCHITECTURE.md)

</div>

> [!NOTE]
> **Unofficial.** Not affiliated with, endorsed by, or supported by Adobe or Behance.

> [!IMPORTANT]
> **What to expect before you install.** Behance is reported to refuse plain automated requests, so the default backend will most likely answer `BLOCKED`. In practice the page reaches this server through **a browser on your machine**: either the experimental `browser` backend, or a page you saved yourself. See [When Behance says no](#when-behance-says-no).
>
> So what is the MCP server for? **MCP is how your assistant calls the tools; the browser is only how the page is fetched.** This server's own work is everything after the fetch: turning a Behance page into validated, structured JSON, at a polite pace. If your assistant already has a browser tool and you only need a quick look at one page, you may not need this. If you want the same clean fields every time, this is what it is for.

## Contents

- [Why this exists](#why-this-exists)
- [Tools](#tools)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Project status](#project-status)
- [When Behance says no](#when-behance-says-no)
- [Configuration](#configuration)
- [Error codes](#error-codes)
- [Roadmap](#roadmap)
- [Build it with us](#build-it-with-us)
- [Star history](#star-history)
- [Use it responsibly](#use-it-responsibly)
- [Credits](#credits) · [Licence](#licence)

## Why this exists

Designers keep their best work on Behance, but there is no public API for new developers and no official MCP server. Assistants are left guessing from a link.

`behance-mcp` is the community's answer: a small, well-tested, honest server that anyone can read, run and extend.

- **Structured, not scraped by selector.** It reads the data Behance already embeds in each page, so output is stable JSON validated with zod, not brittle CSS selectors.
- **Polite by default.** One request at a time, a 2-second gap, a cache, and a `robots.txt` check before every request.
- **No tricks.** No challenge solving, no fake browser fingerprints, no forged tokens, no login. If Behance refuses, you get a clear `BLOCKED` error and two clean ways forward.
- **Built to be extended.** Pure parsers, a pluggable transport, 58 tests, and a tool (`inspect_page_state`) made specifically so contributors can map new page types.

## Tools

| Tool | What you get | Network |
|------|--------------|---------|
| `get_project` | Title, owners, description, creative fields, tags, tools, stats, cover, colours, licence, and content modules (image URLs, text, embeds) | 1 request |
| `get_profile` | Name, occupation, company, location, website, stats, avatar, availability | 1 request |
| `parse_page` | The same data, from HTML you already have (pasted, or a saved file) | none |
| `inspect_page_state` | The *structure* of a page's embedded data (keys and types, no values). For fixing parsers and mapping new page types | 0–1 request |
| `resolve_url` | What a Behance link points to, its id or username, and a canonical URL | none |

Plus one prompt, `study_project`, which turns a project into a short design study with credit to its creators.

Try asking your assistant:

- *"Study this Behance project and summarise its visual system: `<link>`"*
- *"Parse the saved page `case-study.html` and list every image with its dimensions."*
- *"What does this Behance link point to?"*

**Not implemented yet:** search, job listings, moodboards, a profile's project list. They are on the [roadmap](#roadmap), waiting for someone like you.

## Quick start

Requires Node.js 20 or newer. The package is not on npm yet, so run it from source:

```bash
git clone https://github.com/datnpq/behance-mcp.git
cd behance-mcp
npm install
npm run build
npm run smoke   # offline check: starts the server and calls the tools that need no network
```

Then pick how pages get in: set `BEHANCE_MCP_HTML_DIR` to a folder of saved pages, or `BEHANCE_MCP_BACKEND=browser` (needs `npm install playwright-core`). With neither, expect `BLOCKED` from Behance. Details in [When Behance says no](#when-behance-says-no).

<details open>
<summary><b>Claude Code</b></summary>

```bash
claude mcp add --transport stdio behance -- node /absolute/path/to/behance-mcp/dist/index.js
```

</details>

<details>
<summary><b>Claude Desktop and other clients</b></summary>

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

Most MCP clients accept the same `command` / `args` pair; the file name and top-level key differ by client, so check your client's documentation. Verified snippets for Cursor, VS Code, Codex CLI, Gemini CLI and Windsurf are a [wanted contribution](#build-it-with-us).

</details>

## How it works

```mermaid
flowchart LR
    A[AI assistant] -- MCP / stdio --> S[behance-mcp]
    S --> G{Allowed host?<br/>robots.txt OK?}
    G -- no --> E[Clear error]
    G -- yes --> C[Cache]
    C -- miss --> T[Throttle<br/>1 at a time, 2 s gap]
    T --> X[Transport<br/>http or browser]
    X --> B[(behance.net)]
    C --> P[Pure parsers<br/>embedded page state]
    X --> P
    H[Saved HTML] -- parse_page --> P
    P --> Z[zod-validated JSON]
    Z --> A
```

Parsers never touch the network and the transport never parses, so each can be tested and replaced on its own. Details in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project status

Early, and honest about it.

| | |
|---|---|
| Parsers, URL handling, rate limiting, robots.txt, MCP layer | Covered by 58 automated tests (5 of them opt-in, for the browser backend) |
| CI | Linux and Windows, Node 22 and 24, plus a Node 20 runtime check |
| Test fixtures | **Synthetic** (hand-written from the page structure documented by other open-source tools) |
| Tested against live Behance | **Not yet.** No live request was made while building v0.1 |
| Likely first-run experience with the default backend | Behance is reported to refuse most non-browser clients, so expect `BLOCKED`. See [When Behance says no](#when-behance-says-no) |

If you try it against real pages, please [tell us what happened](https://github.com/datnpq/behance-mcp/issues/new/choose). That single report is the most valuable contribution right now.

## When Behance says no

Behance has no public API for new developers, and it is reported to turn away most requests that do not come from a browser. This server **does not try to get around that**. When a request is refused, the tool returns a `BLOCKED` error and says so.

You then have two clean options:

1. **Bring the page yourself.** Open the project in your browser, save the page (`Ctrl+S`, "Webpage, HTML only") into a folder, start the server with `BEHANCE_MCP_HTML_DIR` pointing at that folder, and ask the assistant to use `parse_page` with the file name. No request leaves the server.
2. **Use the browser backend** (experimental). `npm install playwright-core`, then set `BEHANCE_MCP_BACKEND=browser`. Pages are loaded in the real Chrome or Edge already on your machine, in a fresh window with no cookies and no login, at the same slow pace and under the same robots.txt check. A page the site refuses is still reported as `BLOCKED`. Unlike the plain backend, a browser also runs the page's own scripts, which make extra requests this server does not control. It has been tested against a local test server only.

## Configuration

All settings are optional environment variables.

| Variable | Default | Meaning |
|----------|---------|---------|
| `BEHANCE_MCP_BACKEND` | `http` | `http`: plain request. `browser`: load pages in a browser on your machine (experimental, see above) |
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

## Roadmap

| Stage | Goal | Status |
|-------|------|--------|
| **v0.1** | Projects, profiles, offline parsing, page-state inspector, access policy, tests, CI | ✅ Shipped |
| **1. Ground truth** | Real-use reports, anonymised real fixtures, field paths confirmed | 🙋 Help wanted |
| **2. Richer pages** | Credits and roles, profile bio and links, captions and alt text | 🙋 Help wanted |
| **3. New page types** | Moodboards, search, jobs, curated galleries | 🔭 Needs a fixture first |
| **4. Distribution** | npm, MCP Registry, `.mcpb` bundle, verified client snippets | 📦 Planned |
| **5. Nice to have** | MCP resources, on-disk cache, legacy API v2 backend | 💡 Ideas welcome |

The full, itemised list is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Build it with us

This project was started so the community could own it. You do not need permission: pick something, open an issue to say you are on it, and send a pull request.

**No code required (10 minutes):**

- 🧪 **Run it and report back.** Which backend, which tool, what came back. [Open a field report](https://github.com/datnpq/behance-mcp/issues/new/choose).
- 🐛 **Found a field that is wrong or missing?** [Report a broken parser](https://github.com/datnpq/behance-mcp/issues/new/choose).
- ⭐ **Star the repo** so other designers and developers can find it.

**A first pull request (an evening):**

- 📄 **Add an anonymised real fixture.** Save a page, run `npm run capture-fixture`, and commit the result. Every fixture makes the parsers more trustworthy.
- 🔌 **Verify a client setup** (Cursor, VS Code, Codex CLI, Gemini CLI, Windsurf) and add the snippet to this README.
- 🌍 **Translate the README** into your language.

**Bigger pieces (own a feature):**

- 🗺️ **Map a new page type.** Run `inspect_page_state` on a moodboard, search or job page, attach the outline to an issue, then write the parser.
- 📦 **Lead distribution**: npm, the MCP Registry, a Claude Desktop bundle.
- 💡 **Propose a tool** with the [new capability template](https://github.com/datnpq/behance-mcp/issues/new/choose).

Start with [CONTRIBUTING.md](CONTRIBUTING.md): it explains how to fix a parser when Behance changes, how to add a real fixture safely, and how to add a tool. Questions and ideas are welcome in [Discussions](https://github.com/datnpq/behance-mcp/discussions).

```bash
npm test            # unit + in-process MCP tests (no network)
npm run typecheck
npm run lint
npm run smoke       # builds must exist: npm run build first
BEHANCE_MCP_TEST_BROWSER=chrome npm test   # also run the browser-backend tests against a local server
```

There is one rule that is not up for negotiation: **no circumvention**. No challenge solving, no impersonation, no forged tokens, no bulk download tools. It keeps the project safe to use and safe to contribute to.

### Contributors

[![Contributors](https://contrib.rocks/image?repo=datnpq/behance-mcp)](https://github.com/datnpq/behance-mcp/graphs/contributors)

## Star history

[![Star History Chart](https://api.star-history.com/svg?repos=datnpq/behance-mcp&type=Date)](https://www.star-history.com/#datnpq/behance-mcp&Date)

The chart updates by itself. If this project is useful to you, a star helps the next person find it.

## Use it responsibly

- **The work belongs to its creators.** Credit them and link to the project. A licence field that is empty does not mean "free to use".
- **Adobe's terms apply to you.** The [Adobe General Terms of Use](https://www.adobe.com/legal/terms.html) restrict automated data gathering and using content to train machine-learning models. Read them and decide whether your use is acceptable; that responsibility is yours, not this project's.
- **This is a lookup tool, not a crawler.** One request at a time, a 2-second gap, a cache, and no bulk or download tools. Please keep it that way in forks.

Security issues: see [SECURITY.md](SECURITY.md).

## Credits

Inspired by [Arnonfr/behance-mcp-server](https://github.com/Arnonfr/behance-mcp-server), which showed the demand for a free Behance MCP. This is an independent rewrite with a different design (embedded-data parsing instead of CSS selectors, explicit access policy, tests). Knowledge of Behance's page structure comes from reading how open-source projects such as gallery-dl, behance-dl and danbooru describe it; no code was copied from them. See [docs/RESEARCH.md](docs/RESEARCH.md).

## Licence

[MIT](LICENSE). Behance is a trademark of Adobe Inc.
