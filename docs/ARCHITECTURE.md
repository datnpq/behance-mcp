# Architecture

Three layers, each replaceable without touching the others.

```
MCP client (Claude, Cursor, ...)
        │  stdio
┌───────▼────────────────────────────────────────────┐
│ src/server.ts        tools, prompts, error mapping │  MCP layer
└───────┬───────────────────────────┬────────────────┘
        │ getHtml(url)              │ html
┌───────▼──────────────┐   ┌────────▼───────────────────────────┐
│ src/http/fetcher.ts  │   │ src/behance/*.ts                   │
│ the access policy    │   │ pure parsers: HTML → typed objects │
└───────┬──────────────┘   └────────────────────────────────────┘
        │ Transport.get()
┌───────▼────────────────────────────────┐
│ src/http/transport.ts  HttpTransport   │  how bytes are fetched
│ src/http/browser.ts    BrowserTransport│
└────────────────────────────────────────┘
```

## Where the data comes from

Behance pages are a JavaScript app. The server renders the app's initial data into the page as JSON:

```html
<script type="application/json" id="beconfig-store_state">{ "project": { "project": { ... } } }</script>
```

Parsers read that element instead of the visible markup. CSS class names on Behance are build-generated hashes that change with every release; this JSON is the app's own data model and changes far less often. The paths used today:

| Data | Path in the state |
|------|-------------------|
| Project | `project.project` (modules under `modules`, formerly `allModules`) |
| Profile | `profile.user` or `profile.owner` |

When the element is missing, parsers fall back to OpenGraph meta tags and mark the result `source: "opengraph"`.

The shape is undocumented, so parsers read defensively through `src/behance/util.ts`: every field may be missing, a label may be a string or an object, a counter may be a number or `{ all }`. See [RESEARCH.md](RESEARCH.md) for what is known and how it is known.

## The access policy (`Fetcher`)

Every request, whatever the transport, goes through one method, in this order:

1. **Allowlist.** `https://www.behance.net` only. Checked for the first URL and every redirect hop.
2. **robots.txt.** Fetched once a day and obeyed (RFC 9309). While it cannot be retrieved, nothing is fetched and the lookup is retried after a minute.
3. **Cache.** Ten minutes by default.
4. **Throttle.** One request at a time, at least two seconds apart.
5. **Transport.** Fetch the page.
6. **Honest status mapping.** 403 becomes `BLOCKED`, 429 becomes `RATE_LIMITED` after bounded retries. Nothing tries again in a different disguise.

Tools cannot reach the network any other way: `server.ts` receives only `getHtml`.

**Browser backend caveat.** The policy governs the page the server asks for. A real browser then runs that page's scripts, which load further resources from Behance and third parties on their own schedule; images, media and fonts are blocked, the rest is not. The HTTP backend makes exactly one request per page and nothing else.

## Why not do what other scrapers do

Tools that fetch Behance reliably without a browser do it by answering a JavaScript challenge by hand, presenting a browser's network fingerprint, and generating the tokens the site's own front end uses for its internal API. That is working around an access control. This project does not, because:

- it is against the terms the site sets for its users,
- a shared community tool multiplies whatever behaviour it ships,
- it is an arms race that breaks every few months.

The cost is real: the default backend may be refused on most requests. The design absorbs that by making the parsers useful on their own (`parse_page`) and the page source pluggable.

## Decisions worth knowing

- **stdio only.** A remote HTTP deployment would concentrate many users' traffic on one address. Local use keeps each person responsible for their own requests.
- **No image downloading.** Tools return URLs. Fetching and storing other people's artwork is out of scope.
- **`outputSchema` on every tool.** The zod schemas in `schemas.ts` are the contract, the documentation and the test oracle.
- **Errors are data.** `BehanceError` has a stable `code` and a `hint` written for the model, so an assistant can explain the failure instead of retrying blindly.
