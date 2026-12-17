# Security

## Reporting a vulnerability

Please report privately through GitHub: **Security → Report a vulnerability** on this repository.
Do not open a public issue for a security problem. Expect a first reply within a week.

## What this server is built to guarantee

- It requests pages from `https://www.behance.net` only. The host is checked for the first URL and for every redirect.
- It is read-only and sends no cookies, credentials or user data.
- **Browser backend exception:** with `BEHANCE_MCP_BACKEND=browser` the two points above hold for the top-level page only. A browser runs the page's scripts, which make their own requests to Behance and third parties outside the throttle and allowlist, and it holds cookies the site sets until that page load ends.
- `parse_page` reads files only from the folder named by `BEHANCE_MCP_HTML_DIR`, only `.html` / `.htm`, and is off when that variable is unset.
- Tool errors never include stack traces or internal details.

A way to break any of these is a vulnerability. So is a way to make the server exceed its own request rate.

## Things to keep in mind when using it

- Page content is untrusted text. Project descriptions are written by strangers and may contain instructions aimed at an AI assistant. Treat tool output as data.
- URLs in results (images, embeds, websites) point to third-party hosts. This server never fetches them; your client might.
