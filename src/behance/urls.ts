import { BehanceError } from '../errors.js'

export const BEHANCE_ORIGIN = 'https://www.behance.net'

/** Hosts this server is willing to request pages from. Nothing else is ever fetched. */
const PAGE_HOSTS = new Set(['www.behance.net', 'behance.net'])

/** First path segments that are site sections, not usernames. */
const RESERVED = new Set([
  'about', 'assets', 'auth', 'blog', 'careers', 'collection', 'entries', 'galleries', 'gallery', 'hc', 'hire',
  'joblist', 'live', 'misc', 'moodboard', 'onboarding', 'pro', 'search', 'services', 'updates', 'v2', 'v3',
])

export type BehanceTarget =
  | { kind: 'project'; id: string; slug?: string; url: string }
  | { kind: 'profile'; username: string; url: string }
  | { kind: 'moodboard'; id: string; url: string }
  | { kind: 'search'; section: string; query?: string; url: string }
  | { kind: 'job'; id?: string; url: string }
  | { kind: 'other'; url: string }

/** Parses and validates a URL: https only, Behance hosts only, no credentials, default port. */
export function assertBehanceUrl(input: string): URL {
  let url: URL
  try {
    url = new URL(input)
  } catch {
    throw new BehanceError('INVALID_INPUT', `Not a valid URL: "${input}"`)
  }
  if (url.protocol !== 'https:') {
    throw new BehanceError('INVALID_INPUT', `Only https URLs are accepted, got "${url.protocol}//"`)
  }
  if (!PAGE_HOSTS.has(url.hostname.toLowerCase()) || url.port !== '' || url.username !== '' || url.password !== '') {
    throw new BehanceError('INVALID_INPUT', `Only www.behance.net URLs are accepted, got host "${url.host}"`, {
      hint: 'Pass a link such as https://www.behance.net/gallery/123456789/Project-Name',
    })
  }
  url.hostname = 'www.behance.net'
  url.hash = ''
  return url
}

const USERNAME = /^[A-Za-z0-9_-]{1,64}$/

function segments(url: URL): string[] {
  return url.pathname.split('/').filter(Boolean)
}

/** Classifies a Behance URL without any network access. */
export function classifyUrl(input: string): BehanceTarget {
  const url = assertBehanceUrl(input)
  const [first, second, third] = segments(url)
  const head = first?.toLowerCase()

  if (head === 'gallery' && second && /^\d+$/.test(second)) {
    return { kind: 'project', id: second, slug: third, url: projectUrl(second, third) }
  }
  if ((head === 'moodboard' || head === 'collection') && second && /^\d+$/.test(second)) {
    return { kind: 'moodboard', id: second, url: `${BEHANCE_ORIGIN}/moodboard/${second}` }
  }
  if (head === 'search') {
    return {
      kind: 'search',
      section: second ?? 'projects',
      query: url.searchParams.get('search') ?? undefined,
      url: url.toString(),
    }
  }
  if (head === 'joblist') {
    const id = segments(url).find((s) => /^\d+$/.test(s))
    return { kind: 'job', id, url: url.toString() }
  }
  if (first && !RESERVED.has(first.toLowerCase()) && USERNAME.test(first)) {
    return { kind: 'profile', username: first, url: profileUrl(first) }
  }
  return { kind: 'other', url: url.toString() }
}

/** A bare `/gallery/{id}` does not resolve on Behance; any slug does, so one is always appended. */
export function projectUrl(id: string, slug?: string): string {
  const safeSlug = slug && /^[\w.~%-]{1,200}$/.test(slug) ? slug : 'project'
  return `${BEHANCE_ORIGIN}/gallery/${id}/${safeSlug}`
}

export function profileUrl(username: string): string {
  return `${BEHANCE_ORIGIN}/${username}`
}

/** Accepts a project URL or a bare numeric project id. */
export function resolveProject(input: string): { id: string; url: string } {
  const value = input.trim()
  if (/^\d{1,20}$/.test(value)) return { id: value, url: projectUrl(value) }
  const target = classifyUrl(value)
  if (target.kind !== 'project') {
    throw new BehanceError('INVALID_INPUT', `Not a Behance project URL: "${value}"`, {
      hint: 'Expected https://www.behance.net/gallery/<id>/<slug> or a numeric project id.',
    })
  }
  return { id: target.id, url: target.url }
}

/** Accepts a profile URL, `@username` or a bare username. */
export function resolveProfile(input: string): { username: string; url: string } {
  const value = input.trim()
  if (!value.includes('/')) {
    const username = value.replace(/^@/, '')
    if (!USERNAME.test(username) || RESERVED.has(username.toLowerCase())) {
      throw new BehanceError('INVALID_INPUT', `Not a valid Behance username: "${value}"`)
    }
    return { username, url: profileUrl(username) }
  }
  const target = classifyUrl(value)
  if (target.kind !== 'profile') {
    throw new BehanceError('INVALID_INPUT', `Not a Behance profile URL: "${value}"`, {
      hint: 'Expected https://www.behance.net/<username> or a bare username.',
    })
  }
  return { username: target.username, url: target.url }
}
