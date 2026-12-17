# Test fixtures

**Every file here is synthetic.** They were written by hand to mirror the *shape* of the JSON that
Behance embeds in its pages (`<script type="application/json" id="beconfig-store_state">`), as
documented by open-source tools that read it. They contain no real projects, people or images, and
they have **not** been compared against a live Behance page.

| File | What it exercises |
|------|-------------------|
| `project.html` | Current shape: `modules`, object fields/tags/tools, `imageSizes.allAvailable` |
| `project-legacy.html` | Older shape: `allModules`, string fields, `display_name`, `size_*` image maps |
| `project-mature.html` | A gated project: no modules, `matureAccess` not `allowed` |
| `profile.html` | `profile.owner` user data |
| `opengraph-only.html` | No embedded state at all, only meta tags |

## Adding a real fixture

Real pages are the best regression tests. Save a page from your own browser, then run
`npm run capture-fixture -- <saved.html> <name>`. The script keeps only the embedded JSON and meta
tags, and replaces names, usernames, text, ids and non-Behance hosts with placeholders. Review the result before committing:
do not commit other people's personal data or artwork.
