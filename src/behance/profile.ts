import { BehanceError } from '../errors.js'
import type { Profile } from './schemas.js'
import { dig, readPage, type PageData } from './state.js'
import { bool, compact, count, isoDate, largestImage, num, obj, pick, str, type Json } from './util.js'

function fromState(user: Json): Profile {
  const stats = obj(user.stats)
  const availability = obj(user.availabilityInfo)
  const availabilityOut = compact({
    fullTime: bool(availability?.isAvailableFullTime),
    freelance: bool(availability?.isAvailableFreelance),
  })

  return compact<Profile>({
    id: num(user.id),
    username: str(user.username),
    displayName: pick(user, ['displayName', 'display_name'], str),
    url: str(user.url),
    occupation: str(user.occupation),
    company: str(user.company),
    location: str(user.location),
    city: str(user.city),
    country: str(user.country),
    website: str(user.website),
    memberSince: isoDate(user.createdOn),
    avatar: largestImage(user.images),
    bannerUrl: str(user.bannerImageUrl),
    stats: compact({
      followers: count(stats?.followers),
      following: count(stats?.following),
      views: count(stats?.views),
      appreciations: count(stats?.appreciations),
    }),
    availability: Object.keys(availabilityOut).length > 0 ? availabilityOut : undefined,
    source: 'store_state',
  })
}

function fromMeta(meta: Record<string, string>): Profile | undefined {
  const displayName = meta['og:title']
  if (!displayName) return undefined
  const avatar = meta['og:image']
  return compact<Profile>({
    displayName,
    url: meta['og:url'] ?? meta.canonical,
    avatar: avatar?.startsWith('https://') ? { url: avatar } : undefined,
    stats: {},
    source: 'opengraph',
  })
}

export function profileFromPage(page: PageData): Profile {
  const user = dig(page.state, 'profile.user', 'profile.owner')
  if (user) return fromState(user)
  const fallback = fromMeta(page.meta)
  if (fallback) return fallback
  throw new BehanceError('PARSE_ERROR', 'No profile data found in this page.', {
    hint: 'Behance may have changed its page structure. Run inspect_page_state on the same page and open an issue with the outline.',
  })
}

/** Parses a Behance profile page. Pure: no network. */
export function parseProfileHtml(html: string): Profile {
  return profileFromPage(readPage(html))
}
