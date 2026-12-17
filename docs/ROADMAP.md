# Roadmap

Ordered by how much each item unblocks. Pick one and open an issue to say you are on it.

## 1. Ground truth (most needed)

- [ ] Reports from real use: which backend, which tool, what came back.
- [ ] Anonymised real fixtures for a project page and a profile page (`npm run capture-fixture`).
- [ ] Confirm or correct the field paths in `docs/ARCHITECTURE.md` against those fixtures.
- [ ] Read Behance's `robots.txt` and document which paths the server may fetch.

## 2. More of the project and profile pages

- [ ] Project: comments count vs. comments, credits/co-owners roles, "tools" categories, source files flag, AI-generated label and Content Credentials if the page exposes them.
- [ ] Profile: bio / about sections, social links, work experience, the first page of projects if it is in the page state.
- [ ] Module details: captions, alt text, image colour data.

## 3. New page types

Each needs a real fixture first, because nothing public documents where their data lives in the page.

- [ ] **Moodboards** (`/moodboard/<id>`): does the page state include the first items?
- [ ] **Search** (`/search/projects?search=`): is the first page of results in the page state? Which query parameters does robots.txt allow?
- [ ] **Jobs** (`/joblist`): listing and detail pages.
- [ ] **Curated galleries** (`/galleries/...`).

`inspect_page_state` works on any Behance page: run it on a saved page of the type you want to add and attach the outline to an issue.

Listings beyond the first page are loaded by the site's internal API, which requires tokens the site issues to its own front end. That is out of scope (see ground rule 1 in CONTRIBUTING.md) unless Behance offers a sanctioned way.

## 4. Distribution

- [ ] Publish to npm, then the MCP Registry (`docs/PUBLISHING.md`).
- [ ] Claude Desktop extension bundle (`.mcpb`).
- [ ] Verified setup snippets for Cursor, VS Code, Codex CLI, Gemini CLI, Windsurf.

## 5. Nice to have

- [ ] MCP resources (`behance://project/{id}`) with completion.
- [ ] On-disk cache option.
- [ ] A legacy Behance API v2 backend for people who still hold a key (the API is closed to new clients).

## Watching

If Adobe publishes an official Behance API or MCP server, this project should point to it and, where possible, become a thin client of it.
