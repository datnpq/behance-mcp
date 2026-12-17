#!/usr/bin/env node
// Turns a Behance page you saved from your own browser into a small, anonymised test fixture.
//
//   npm run capture-fixture -- <saved-page.html> <fixture-name>
//
// Only the embedded JSON state and OpenGraph tags are kept. Structure (keys, types, module kinds,
// image size names) is preserved; names, text, ids, file names and non-Behance hosts are replaced
// with placeholders. Object keys are kept as they are: check that none of them is a name.
// ALWAYS read the output before committing it. This script makes no network request.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as cheerio from 'cheerio'

const [input, name] = process.argv.slice(2)
if (!input || !name || !/^[a-z0-9-]+$/.test(name)) {
  console.error('usage: npm run capture-fixture -- <saved-page.html> <fixture-name (a-z, 0-9, -)>')
  process.exit(1)
}

/** Values that describe structure rather than a person or a work, kept as they are. */
const KEEP_KEYS = new Set(['__typename', 'type', 'matureAccess', 'privacyLevel', 'entityType', 'size'])
/** URL path segments that are part of Behance's URL scheme, not of anyone's content. */
const STRUCTURAL = /^(gallery|moodboard|collection|joblist|search|project_modules|projects|user|v1|rendition|source|original|disp|fs|hd|max_\d+|\d{2,4}|\d+_opt_\d+)$/
const MAX_ARRAY = 6
/** Hosts kept as they are. Every other host (a creator's website, a video service...) becomes example.com. */
const KEEP_HOST = /(^|\.)behance\.net$/

let nextId = 1000

function scrubUrl(value) {
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value)
    const segments = url.pathname.split('/').filter(Boolean)
    const path = segments.map((segment, i) => {
      if (STRUCTURAL.test(segment)) return segment
      const ext = i === segments.length - 1 ? (segment.match(/\.[a-z0-9]{2,5}$/i)?.[0] ?? '') : ''
      return `x${ext}`
    })
    return `https://${KEEP_HOST.test(url.hostname) ? url.hostname : 'example.com'}/${path.join('/')}`
  } catch {
    return 'text'
  }
}

function scrub(value, key) {
  if (Array.isArray(value)) return value.slice(0, MAX_ARRAY).map((item) => scrub(item, key))
  if (value !== null && typeof value === 'object') {
    // Keys are schema names and are kept, except long numeric keys, which are somebody's id.
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [/^\d{5,}$/.test(k) ? String(nextId++) : k, scrub(v, k)])
    )
  }
  if (typeof value === 'number') return /(^id$|Id$|^oid$)/.test(key ?? '') ? nextId++ : value
  if (typeof value !== 'string') return value
  if (KEEP_KEYS.has(key)) return value
  if (/^(https?:)?\/\//.test(value)) return scrubUrl(value)
  if (/<iframe/i.test(value)) return '<iframe src="https://player.example.com/embed/x"></iframe>'
  if (/^\d+$/.test(value)) return String(nextId++)
  if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return value
  return value.includes('<') ? '<p>text</p>' : 'text'
}

const $ = cheerio.load(readFileSync(input, 'utf8'))
const raw = $('script#beconfig-store_state').first().text()
if (!raw.trim()) {
  console.error('No <script id="beconfig-store_state"> found in this file. Is it a saved Behance page?')
  process.exit(1)
}
const state = scrub(JSON.parse(raw))

const meta = []
$('meta[property^="og:"]').each((_, el) => {
  const property = $(el).attr('property')
  const content = $(el).attr('content') ?? ''
  const safe = /^https?:/.test(content) ? scrubUrl(content) : 'text'
  meta.push(`<meta property="${property}" content="${safe}">`)
})

const output = fileURLToPath(new URL(`../test/fixtures/${name}.html`, import.meta.url))
writeFileSync(
  output,
  `<!doctype html>
<!-- CAPTURED FIXTURE: structure from a real Behance page, anonymised by scripts/capture-fixture.mjs on ${new Date().toISOString().slice(0, 10)}. -->
<html><head>
${meta.join('\n')}
<script type="application/json" id="beconfig-store_state">
${JSON.stringify(state, null, 1).replace(/</g, '\\u003c')}
</script>
</head><body></body></html>
`
)
console.log(`Wrote ${output}\nRead it through before committing: check that no personal data or real content remains.`)
