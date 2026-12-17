# Contributing

Thanks for helping. This project is small on purpose, so most contributions take an afternoon.

## Ground rules

These are what keep the project safe to share. Pull requests that break them will not be merged.

1. **No circumvention.** No challenge solving, browser or TLS impersonation, forged tokens or headers, stored logins, proxies or rotation. If Behance refuses a request, the code reports `BLOCKED`.
2. **No bulk tools.** No crawling, no "download all", no parallel requests. Every request goes through `Fetcher` (allowlist, robots.txt, throttle, cache).
3. **No invented data.** A parser returns what the page says or leaves the field out. Do not guess endpoints or field names: show a fixture.
4. **No other people's data in the repository.** Fixtures are anonymised (see below).
5. **Licence hygiene.** This project is MIT. Do not paste code, queries or test data from GPL projects (gallery-dl is GPL-2.0). Reading them to learn how Behance pages are structured is fine.

## Setup

```bash
npm install
npm test          # everything runs offline
npm run typecheck && npm run lint
npm run build && npm run smoke
```

Code style: TypeScript strict, no semicolons, single quotes, 2 spaces. Comments explain why, not what.

## The most useful contribution: a real fixture

The fixtures in `test/fixtures/` are synthetic. A real page shape is worth more than any amount of guessing.

1. Open a Behance page in your own browser and save it (`Ctrl+S`, "Webpage, HTML only").
2. Run `npm run capture-fixture -- path/to/saved.html my-fixture-name`.
   The script keeps only the embedded JSON and meta tags, and replaces names, text, ids and file names with placeholders.
3. **Read the output.** Make sure nothing personal or creative is left.
4. Add a test in `test/parsers.test.ts` that parses it, and fix whatever fails.

## Fixing a parser after Behance changes

Symptoms: `PARSE_ERROR`, or fields that used to be filled coming back empty.

1. Get the page HTML (your own saved page).
2. Ask the server where things are: call `inspect_page_state` with the HTML and a `path` such as `project.project`, raising `depth` as needed. It prints key names and types only.
3. Capture a fixture (above), add a failing test, then adjust the parser in `src/behance/`.
   Keep the old key working too: read both with `pick(obj, ['newKey', 'oldKey'], str)`.

## Adding a tool

1. Describe the output in `src/behance/schemas.ts` (zod). Everything Behance might omit is optional.
2. Write a pure parser in `src/behance/<thing>.ts`: HTML in, typed object out, no network. Use the helpers in `util.ts`.
3. Register the tool in `src/server.ts` with `inputSchema`, `outputSchema`, annotations, and the `guarded()` wrapper.
4. Fetch pages only through `fetcher.getHtml(url)`.
5. Tests: a fixture-based parser test, and an in-process call in `test/server.test.ts`.
6. Document it in both READMEs.

Tool descriptions are read by a model: say what the tool returns, what input it takes, and how it fails, in plain sentences.

## Adding a page source (transport)

Implement the `Transport` interface in `src/http/transport.ts`. A transport only retrieves a page and reports the status truthfully; it must call `guard(url)` for the first URL and every redirect. Read the note on that interface before starting.

## Commits and pull requests

- Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- One change per pull request, with tests.
- Say how you verified it. If you tested against live pages, say which backend and what happened.

## Reporting what you saw on real pages

Even without code, a report helps: which tool, which backend, the error code, the date. Do not paste full pages into issues; an `inspect_page_state` outline is enough and contains no content.
