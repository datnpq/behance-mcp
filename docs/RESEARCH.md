# Research notes (December 2026)

What was learned before writing v0.1, and how sure each point is. None of this came from requests to Behance; it came from Adobe's public pages, npm, and reading open-source projects. Correct it when you know better.

Confidence: **read** = a primary source was read · **reported** = secondhand or a search excerpt · **unknown** = not found.

## Official access

| Finding | Confidence | Source |
|---------|-----------|--------|
| The public Behance API (v2) no longer accepts new clients. Existing keys were said to keep working | reported | Behance Help Center reply quoted on Stack Overflow (question 63322822) |
| "The Behance API is unavailable ... We hope to make it available on adobe.io in the future" (May 2021); users in 2024 still could not create keys | read | [Adobe community thread](https://experienceleaguecommunities.adobe.com/adobe-developer-20/where-can-i-find-behance-api-144990) |
| No Behance API on the Adobe Developer Console, no official oEmbed endpoint, no documented RSS feed | unknown (not found) | |
| Adobe's 2025–2026 MCP and ChatGPT integrations cover Photoshop, Express, Acrobat, Illustrator, After Effects, Premiere. None mentions Behance | reported | Adobe newsroom (Dec 2025), TechCrunch (10 Nov 2026) |

## Terms

| Finding | Confidence | Source |
|---------|-----------|--------|
| Adobe General Terms of Use restrict data mining / automated extraction, access by means other than the provided interface, and using content to train ML models | read (via a summarising fetch; re-read the exact wording yourself) | [adobe.com/legal/terms.html](https://www.adobe.com/legal/terms.html) |
| Behance Additional Terms exist as PDFs (2016, 2018, 2021, 2022 versions) | unknown (could not be read) | adobe.com legal pages |
| Contents of Behance's robots.txt | unknown. One commercial scraper's listing claims category, country and sort filters on search are disallowed | vendor claim |
| Creators can attach Content Credentials and a "do not train" preference; Behance labels AI-generated work | reported | Adobe help pages |

## How other tools read Behance

| Project | Approach | Last confirmed |
|---------|----------|----------------|
| gallery-dl (GPL-2.0) | Page HTML → `beconfig-store_state` → `project.project`; internal GraphQL for user and moodboard listings | Sept 2026 |
| kevinkwee/behance-dl | Same embedded JSON; `modules` or `allModules` | Nov 2026 |
| danbooru | Same embedded JSON; largest of `imageSizes.allAvailable` | Dec 2026 |
| soxoj/socid-extractor | Profile from `profile.user` / `profile.owner` | not checked |
| Arnonfr/behance-mcp-server | Puppeteer + build-hashed CSS classes | March 2026 |
| Other Behance MCP servers found | Browser DOM scraping, a search-engine image API, or a paid remote endpoint | 2026 |

All three maintained tools had to add workarounds for Behance refusing non-browser clients during 2025–2026 (issues reporting HTTP 403, then fixes). This project deliberately does not adopt those workarounds; see ARCHITECTURE.md.

## Page data shape (as described by those projects, not verified here)

- Project: `id name slug url description publishedOn modifiedOn matureAccess hasMatureContent`, `owners[]`, `creator`, `fields[]` (objects with `label`/`name`, formerly strings), `tags[]` (`title`), `tools[]` (`title`), `stats.{views,appreciations,comments}.all`, `covers.size_*`, `colors[{r,g,b}]`, `license`, `modules[]`.
- Module kinds by `__typename`: `ImageModule` (`imageSizes.allAvailable[{url,width,height}]`), `MediaCollectionModule` (`components[].imageSizes`), `TextModule` (`text`, HTML), `EmbedModule` (`originalEmbed` / `fluidEmbed`), `VideoModule` (`embed`, `videoData.renditions`).
- Profile: `id username displayName url occupation company city country location website createdOn bannerImageUrl images stats.{followers,following,views,appreciations} availabilityInfo`.
- Image CDN: `mir-s3-cdn-cf.behance.net/project_modules/{disp|fs|max_1200|1400|source}/…`, covers under `/projects/{202|404|808|original}/…`.
- A bare `/gallery/<id>` is reported not to resolve; `/gallery/<id>/<any-slug>` does.

## MCP tooling (verified on npm, 17 Dec 2026)

- TypeScript SDK v2 is split into `@modelcontextprotocol/server` and `@modelcontextprotocol/client` (2.5.0), Node 20+, zod 4. The v1 package `@modelcontextprotocol/sdk` (1.32.2) is in maintenance.
- Latest spec revision: 2026-07-28.
- MCP Registry publishing needs `mcpName` in `package.json` and a `server.json`; see PUBLISHING.md.
