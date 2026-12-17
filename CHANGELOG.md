# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/). Versions: [SemVer](https://semver.org/).

## [0.1.0] - unreleased

First version. An independent rewrite inspired by Arnonfr/behance-mcp-server.

### Added
- Tools: `get_project`, `get_profile`, `parse_page`, `inspect_page_state`, `resolve_url`. Prompt: `study_project`.
- Parsers that read the JSON embedded in Behance pages, with an OpenGraph fallback.
- Access policy: Behance-only allowlist checked on every redirect, robots.txt (RFC 9309), one request at a time with a minimum interval, cache, bounded retries.
- Plain HTTP backend with an identifiable user agent; experimental browser backend (optional `playwright-core`).
- Structured output (`outputSchema`) and stable error codes on every tool.
- 58 tests (5 opt-in for the browser backend), an offline smoke test, a fixture capture-and-anonymise script.

### Known limits
- Not yet verified against live Behance pages; fixtures are synthetic.
- No search, jobs, moodboards or profile project lists.
