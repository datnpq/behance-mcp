import { describe, expect, it } from 'vitest'
import { parseProfileHtml } from '../src/behance/profile.js'
import { parseProjectHtml } from '../src/behance/project.js'
import { ProfileSchema, ProjectSchema } from '../src/behance/schemas.js'
import { outline, readPage } from '../src/behance/state.js'
import { fixture } from './helpers.js'

describe('parseProjectHtml', () => {
  it('reads the current page shape', () => {
    const project = parseProjectHtml(fixture('project.html'))
    expect(() => ProjectSchema.strict().parse(project)).not.toThrow()
    expect(project).toMatchObject({
      id: 100000001,
      name: 'Aurora Coffee Rebrand',
      url: 'https://www.behance.net/gallery/100000001/Aurora-Coffee-Rebrand',
      description: 'A warm identity for a neighbourhood roaster.',
      publishedOn: '2025-06-15T15:06:40.000Z',
      fields: ['Branding', 'Packaging'],
      tags: ['coffee', 'identity'],
      tools: ['Adobe Illustrator', 'Figma'],
      stats: { views: 12345, appreciations: 678, comments: 9 },
      colors: ['#f40153', '#102030'],
      license: 'Attribution-NonCommercial-NoDerivatives',
      hasMatureContent: false,
      moduleCount: 5,
      modulesTruncated: false,
      source: 'store_state',
    })
    expect(project.owners.map((o) => o.username)).toEqual(['examplestudio', 'sample_designer'])
    expect(project.cover?.url).toContain('/projects/original/')
  })

  it('reads each module type and picks the largest image', () => {
    const [image, text, grid, embed, video] = parseProjectHtml(fixture('project.html')).modules
    expect(image).toMatchObject({ type: 'image', caption: 'Logo & wordmark', images: [{ width: 3000, height: 2000 }] })
    expect(image!.images![0]!.url).toContain('/project_modules/source/')
    expect(text).toEqual({ type: 'text', id: 9002, text: 'The brief\nMake it feel like morning.\nKeep it simple.' })
    expect(grid!.images).toHaveLength(2)
    expect(embed).toMatchObject({ type: 'embed', embedUrl: 'https://player.example.com/embed/abc' })
    expect(video).toMatchObject({ type: 'video', embedUrl: 'https://video.example.com/player/xyz' })
    // Only https URLs survive.
    expect(video!.videoUrls).toEqual(['https://video.example.com/xyz/720.mp4'])
  })

  it('truncates modules on request', () => {
    const project = parseProjectHtml(fixture('project.html'), { maxModules: 2 })
    expect(project.modules).toHaveLength(2)
    expect(project).toMatchObject({ moduleCount: 5, modulesTruncated: true })
    expect(parseProjectHtml(fixture('project.html'), { maxModules: 0 }).modules).toEqual([])
  })

  it('tolerates the older page shape and unknown modules', () => {
    const project = parseProjectHtml(fixture('project-legacy.html'))
    expect(() => ProjectSchema.strict().parse(project)).not.toThrow()
    expect(project).toMatchObject({
      id: 100000002,
      publishedOn: '2019-05-04T10:00:00.000Z',
      owners: [{ id: 601, username: 'kite_maker', displayName: 'Kite Maker' }],
      fields: ['Illustration', 'Print Design'],
      tags: ['poster', 'kite'],
      tools: ['Ink'],
      stats: { views: 900, appreciations: 45 },
      license: 'All Rights Reserved',
      moduleCount: 3,
    })
    expect(project.cover?.url).toContain('/projects/404/')
    expect(project.modules[0]!.images![0]!.url).toContain('/max_1200/')
    expect(project.modules[1]).toEqual({ type: 'image', id: 2 })
    expect(project.modules[2]).toEqual({ type: 'somethingnew', id: 3 })
  })

  it('refuses to present a gated project as empty', () => {
    expect(() => parseProjectHtml(fixture('project-mature.html'))).toThrow(expect.objectContaining({ code: 'LOGIN_REQUIRED' }))
  })

  it('falls back to meta tags, and says so', () => {
    const project = parseProjectHtml(fixture('opengraph-only.html'))
    expect(() => ProjectSchema.strict().parse(project)).not.toThrow()
    expect(project).toMatchObject({ name: 'Meta Only Project', source: 'opengraph', moduleCount: 0 })
  })

  it('fails clearly on pages with no data or broken JSON', () => {
    expect(() => parseProjectHtml('<html><body>Access denied</body></html>')).toThrow(expect.objectContaining({ code: 'PARSE_ERROR' }))
    expect(() => parseProjectHtml('<script type="application/json" id="beconfig-store_state">{oops</script>')).toThrow(
      expect.objectContaining({ code: 'PARSE_ERROR' })
    )
  })
})

describe('parseProfileHtml', () => {
  it('reads a profile', () => {
    const profile = parseProfileHtml(fixture('profile.html'))
    expect(() => ProfileSchema.strict().parse(profile)).not.toThrow()
    expect(profile).toMatchObject({
      id: 501,
      username: 'examplestudio',
      displayName: 'Example Studio',
      occupation: 'Brand Designer',
      company: 'Example Studio Co.',
      location: 'Hanoi, Vietnam',
      website: 'https://example.com',
      memberSince: '2017-07-14T02:40:00.000Z',
      stats: { followers: 1200, following: 34, views: 560000, appreciations: 7800 },
      availability: { fullTime: false, freelance: true },
      source: 'store_state',
    })
    expect(profile.avatar?.url).toContain('/user/276/')
  })

  it('does not mistake a project page for a profile with data', () => {
    expect(() => parseProfileHtml(fixture('project-mature.html'))).toThrow(expect.objectContaining({ code: 'PARSE_ERROR' }))
  })
})

describe('outline', () => {
  it('shows structure without leaking values', () => {
    const { state } = readPage(fixture('project.html'))
    const text = JSON.stringify(outline(state, 3))
    expect(text).toContain('"name":"string"')
    expect(text).toContain('array(5)')
    expect(text).not.toContain('Aurora')
  })
})
