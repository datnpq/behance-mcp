import * as cheerio from 'cheerio'
import { BehanceError } from '../errors.js'
import { obj, str, type Json } from './util.js'

/** The id of the `<script type="application/json">` element that carries the page's data. */
export const STORE_STATE_ID = 'beconfig-store_state'

export interface PageData {
  /** The embedded application state, when the page has one. */
  state?: Json
  /** OpenGraph / standard meta tags: a sparse but stable fallback. */
  meta: Record<string, string>
}

/** Reads everything parsers need out of a Behance HTML page. Pure: no network. */
export function readPage(html: string): PageData {
  const $ = cheerio.load(html)

  let state: Json | undefined
  const raw = $(`script#${STORE_STATE_ID}`).first().text()
  if (raw.trim() !== '') {
    try {
      state = obj(JSON.parse(raw))
    } catch (cause) {
      throw new BehanceError('PARSE_ERROR', `The ${STORE_STATE_ID} element is not valid JSON`, { cause })
    }
  }

  const meta: Record<string, string> = {}
  $('meta[property^="og:"], meta[name="description"], meta[name^="twitter:"]').each((_, el) => {
    const key = $(el).attr('property') ?? $(el).attr('name')
    const content = str($(el).attr('content'))
    if (key && content && !(key in meta)) meta[key] = content
  })
  const canonical = str($('link[rel="canonical"]').attr('href'))
  if (canonical) meta.canonical = canonical

  return { state, meta }
}

/** Walks a dotted path, returning the first path that leads to an object. */
export function dig(state: Json | undefined, ...paths: string[]): Json | undefined {
  for (const path of paths) {
    let node: unknown = state
    for (const key of path.split('.')) node = obj(node)?.[key]
    const found = obj(node)
    if (found && Object.keys(found).length > 0) return found
  }
  return undefined
}

/**
 * Describes the *shape* of a JSON value (keys and types, never the data itself).
 * This is the contributor's tool for discovering where Behance keeps a field after a redesign.
 */
export function outline(value: unknown, depth: number, maxKeys = 40): unknown {
  if (Array.isArray(value)) {
    if (value.length === 0) return 'array(0)'
    return depth <= 0 ? `array(${value.length})` : { [`array(${value.length}) of`]: outline(value[0], depth - 1, maxKeys) }
  }
  const o = obj(value)
  if (!o) return value === null ? 'null' : typeof value
  const keys = Object.keys(o)
  if (depth <= 0) return `object(${keys.length} keys)`
  const out: Json = {}
  for (const key of keys.slice(0, maxKeys)) out[key] = outline(o[key], depth - 1, maxKeys)
  if (keys.length > maxKeys) out['…'] = `${keys.length - maxKeys} more keys`
  return out
}
