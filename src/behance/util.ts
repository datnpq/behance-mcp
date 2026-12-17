/**
 * Defensive accessors. Behance's embedded JSON is undocumented and drifts over time
 * (keys renamed, strings becoming objects), so parsers read it through these helpers
 * and treat every field as possibly missing.
 */
import * as cheerio from 'cheerio'
import type { Image } from './schemas.js'

export type Json = Record<string, unknown>

export function obj(value: unknown): Json | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : undefined
}

export function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function str(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

export function num(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) return Number(value)
  return undefined
}

export function bool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

/** First defined result among several candidate keys of the same object. */
export function pick<T>(source: Json | undefined, keys: string[], read: (v: unknown) => T | undefined): T | undefined {
  if (!source) return undefined
  for (const key of keys) {
    const value = read(source[key])
    if (value !== undefined) return value
  }
  return undefined
}

/** A value that is either a plain string or an object carrying the label under one of `keys`. */
export function label(value: unknown, keys: string[]): string | undefined {
  return str(value) ?? pick(obj(value), keys, str)
}

/** Counters appear either as a number or as `{ all: number }`. */
export function count(value: unknown): number | undefined {
  return num(value) ?? num(obj(value)?.all)
}

/** Epoch seconds or milliseconds, or an ISO string, to ISO 8601. */
export function isoDate(value: unknown): string | undefined {
  const n = num(value)
  if (n !== undefined && n > 0) {
    const date = new Date(n < 1e12 ? n * 1000 : n)
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  }
  const s = str(value)
  if (s) {
    const date = new Date(s)
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  }
  return undefined
}

export function htmlToText(html: string): string {
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h[1-6]|li)>/gi, '$&\n')
  return cheerio
    .load(`<body>${withBreaks}</body>`)('body')
    .text()
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function toImage(value: unknown): Image | undefined {
  const url = str(value) ?? str(obj(value)?.url)
  if (!url || !/^https:\/\//.test(url)) return undefined
  const o = obj(value)
  const image: Image = { url }
  const width = num(o?.width)
  const height = num(o?.height)
  if (width !== undefined) image.width = width
  if (height !== undefined) image.height = height
  return image
}

/** Rank used when image dimensions are unknown: higher means larger. */
function sizeRank(key: string): number {
  if (/source|original/.test(key)) return 1e9
  const digits = key.match(/\d+/)
  return digits ? Number(digits[0]) : 0
}

/**
 * Picks the largest rendition from the shapes Behance uses for image sets:
 * `{ allAvailable: [{ url, width, height }] }` or `{ size_808: { url }, size_original: { url } }`
 * (values may also be bare URL strings).
 */
export function largestImage(sizes: unknown): Image | undefined {
  const source = obj(sizes)
  if (!source) return undefined

  const listed = arr(source.allAvailable)
    .map(toImage)
    .filter((i): i is Image => i !== undefined)
  if (listed.length > 0) {
    return listed.reduce((best, cur) => ((cur.width ?? 0) > (best.width ?? 0) ? cur : best))
  }

  let best: { image: Image; rank: number } | undefined
  for (const [key, value] of Object.entries(source)) {
    const image = toImage(value)
    if (!image) continue
    const rank = image.width ?? sizeRank(key)
    if (!best || rank > best.rank) best = { image, rank }
  }
  return best?.image
}

/** The `src` of the first iframe in an embed snippet, if it is an https URL. */
export function iframeSrc(html: unknown): string | undefined {
  const s = str(html)
  if (!s) return undefined
  const src = cheerio.load(s)('iframe').first().attr('src')
  if (!src) return undefined
  const absolute = src.startsWith('//') ? `https:${src}` : src
  return /^https:\/\//.test(absolute) ? absolute : undefined
}

/** Drops `undefined` values so outputs stay compact and schema-clean. */
export function compact<T extends object>(value: T): T {
  for (const key of Object.keys(value) as (keyof T)[]) {
    if (value[key] === undefined) delete value[key]
  }
  return value
}
