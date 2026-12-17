# Publishing checklist

The source is public on GitHub. Nothing has been published to npm or the MCP Registry yet. Before the first release, a maintainer must:

## 1. Fill in the placeholders

- [x] `package.json` (`repository`, `bugs`, `homepage`, `mcpName`) and `server.json` point at `datnpq/behance-mcp`. Keep `server.json` `name` identical to `mcpName`.
- [ ] `README.md` / `README.vi.md`: switch the install section to `npx -y behance-mcp` once the package is on npm.
- [ ] Confirm the npm name `behance-mcp` is still free (`npm view behance-mcp`). It was on 17 Dec 2026.

## 2. Verify against reality

- [ ] Run the server against a handful of real pages with each backend and record the outcome in the README status table.
- [ ] Add at least one anonymised real fixture per parser.
- [ ] Have someone read Adobe's General Terms and the Behance Additional Terms and confirm the README's wording.

## 3. Release

```bash
npm version <patch|minor>      # also update CHANGELOG.md and server.json versions
npm publish --access public    # runs typecheck, tests and build first
mcp-publisher login github
mcp-publisher publish          # lists the server in the official MCP Registry
```

Registry details change; check https://modelcontextprotocol.io/registry/quickstart before running these.
