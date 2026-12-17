import { BehanceError } from '../errors.js'
import type { Image, Person, Project, ProjectModule } from './schemas.js'
import { dig, readPage, type PageData } from './state.js'
import { arr, bool, compact, count, htmlToText, iframeSrc, isoDate, label, largestImage, num, obj, pick, str, type Json } from './util.js'

export interface ProjectOptions {
  /** Maximum number of modules to include. */
  maxModules?: number
}

export function parsePerson(value: unknown): Person | undefined {
  const o = obj(value)
  if (!o) {
    const name = str(value)
    return name ? { displayName: name } : undefined
  }
  const person = compact<Person>({
    id: num(o.id),
    username: str(o.username),
    displayName: pick(o, ['displayName', 'display_name'], str),
    url: str(o.url),
    location: str(o.location),
  })
  return Object.keys(person).length > 0 ? person : undefined
}

function moduleType(module: Json): string {
  const typename = str(module.__typename) ?? str(module.type) ?? 'unknown'
  return typename.replace(/Module$/, '').replace(/_/g, '').toLowerCase()
}

function parseModule(module: Json): ProjectModule {
  const type = moduleType(module)
  const out: ProjectModule = { type }
  const id = num(module.id)
  if (id !== undefined) out.id = id
  const caption = pick(module, ['captionPlain', 'caption'], str)
  if (caption) out.caption = htmlToText(caption)

  if (type === 'image') {
    const image = largestImage(module.imageSizes)
    if (image) out.images = [image]
  } else if (type === 'mediacollection') {
    const images = arr(module.components)
      .map((component) => largestImage(obj(component)?.imageSizes))
      .filter((i): i is Image => i !== undefined)
    if (images.length > 0) out.images = images
  } else if (type === 'text') {
    const text = pick(module, ['text', 'textPlain'], str)
    if (text) out.text = htmlToText(text)
  } else if (type === 'embed' || type === 'video' || type === 'audio') {
    const embedUrl =
      iframeSrc(module.originalEmbed) ?? iframeSrc(module.fluidEmbed) ?? iframeSrc(module.embed)
    if (embedUrl) out.embedUrl = embedUrl
    const videoUrls = arr(obj(module.videoData)?.renditions)
      .map((r) => str(obj(r)?.url))
      .filter((u): u is string => u !== undefined && u.startsWith('https://'))
    if (videoUrls.length > 0) out.videoUrls = videoUrls
  }
  return out
}

function hex(color: unknown): string | undefined {
  const c = obj(color)
  const parts = [num(c?.r), num(c?.g), num(c?.b)]
  if (parts.some((p) => p === undefined || p < 0 || p > 255)) return undefined
  return `#${parts.map((p) => Math.round(p!).toString(16).padStart(2, '0')).join('')}`
}

function fromState(project: Json, options: ProjectOptions): Project {
  const rawModules = arr(project.modules).length > 0 ? arr(project.modules) : arr(project.allModules)

  // A project that withholds its modules behind an age/login gate must not look like an empty project.
  const matureAccess = str(project.matureAccess)
  if (rawModules.length === 0 && matureAccess && matureAccess !== 'allowed') {
    throw new BehanceError('LOGIN_REQUIRED', 'This project is marked as mature content and is only shown to signed-in adults.', {
      hint: 'This server does not sign in. Open the project in your own browser instead.',
    })
  }

  const maxModules = options.maxModules ?? 50
  const modules = rawModules
    .map(obj)
    .filter((m): m is Json => m !== undefined)
    .map(parseModule)

  const owners = arr(project.owners)
    .map(parsePerson)
    .filter((p): p is Person => p !== undefined)
  const creator = parsePerson(project.creator)
  if (owners.length === 0 && creator) owners.push(creator)

  const stats = obj(project.stats)
  const license = obj(project.license)
  const colors = arr(project.colors)
    .map(hex)
    .filter((c): c is string => c !== undefined)
  const description = str(project.description)

  return compact<Project>({
    id: num(project.id),
    name: str(project.name),
    url: str(project.url),
    description: description ? htmlToText(description) : undefined,
    publishedOn: isoDate(project.publishedOn),
    modifiedOn: isoDate(project.modifiedOn),
    owners,
    fields: arr(project.fields)
      .map((f) => label(f, ['label', 'name']))
      .filter((f): f is string => f !== undefined),
    tags: arr(project.tags)
      .map((t) => label(t, ['title', 'name']))
      .filter((t): t is string => t !== undefined),
    tools: arr(project.tools)
      .map((t) => label(t, ['title', 'name']))
      .filter((t): t is string => t !== undefined),
    stats: compact({
      views: count(stats?.views),
      appreciations: count(stats?.appreciations),
      comments: count(stats?.comments),
    }),
    cover: largestImage(project.covers),
    colors: colors.length > 0 ? colors : undefined,
    license: label(license, ['label', 'license']) ?? str(project.license),
    hasMatureContent: bool(project.hasMatureContent),
    moduleCount: modules.length,
    modules: modules.slice(0, maxModules),
    modulesTruncated: modules.length > maxModules,
    source: 'store_state',
  })
}

function fromMeta(meta: Record<string, string>): Project | undefined {
  const name = meta['og:title']
  if (!name) return undefined
  const cover = meta['og:image']
  return compact<Project>({
    name,
    url: meta['og:url'] ?? meta.canonical,
    description: meta['og:description'] ?? meta.description,
    owners: [],
    fields: [],
    tags: [],
    tools: [],
    stats: {},
    cover: cover?.startsWith('https://') ? { url: cover } : undefined,
    moduleCount: 0,
    modules: [],
    modulesTruncated: false,
    source: 'opengraph',
  })
}

export function projectFromPage(page: PageData, options: ProjectOptions = {}): Project {
  const project = dig(page.state, 'project.project')
  if (project) return fromState(project, options)
  const fallback = fromMeta(page.meta)
  if (fallback) return fallback
  throw new BehanceError('PARSE_ERROR', 'No project data found in this page.', {
    hint: 'Behance may have changed its page structure. Run inspect_page_state on the same page and open an issue with the outline.',
  })
}

/** Parses a Behance project page. Pure: no network. */
export function parseProjectHtml(html: string, options: ProjectOptions = {}): Project {
  return projectFromPage(readPage(html), options)
}
