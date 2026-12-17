import { describe, expect, it } from 'vitest'
import { RobotsRules } from '../src/http/robots.js'

const TXT = `
# comment
User-agent: *
Disallow: /search/*?*field=
Disallow: /private/
Allow: /private/open
Disallow: /*.json$

User-agent: behance-mcp
User-agent: otherbot
Disallow: /gallery/
Allow: /gallery/1/
`

describe('RobotsRules', () => {
  const rules = RobotsRules.parse(TXT)

  it('applies the * group to unknown agents', () => {
    expect(rules.isAllowed('/gallery/5/x', 'somebot')).toBe(true)
    expect(rules.isAllowed('/private/x', 'somebot')).toBe(false)
    expect(rules.isAllowed('/private/open/x', 'somebot')).toBe(true)
    expect(rules.isAllowed('/search/projects?search=a&field=2', 'somebot')).toBe(false)
    expect(rules.isAllowed('/search/projects?search=a', 'somebot')).toBe(true)
    expect(rules.isAllowed('/a.json', 'somebot')).toBe(false)
    expect(rules.isAllowed('/a.json?x', 'somebot')).toBe(true)
  })

  it('prefers the specific group and ignores * for that agent', () => {
    expect(rules.isAllowed('/gallery/5/x', 'behance-mcp')).toBe(false)
    expect(rules.isAllowed('/gallery/1/x', 'behance-mcp')).toBe(true)
    expect(rules.isAllowed('/private/x', 'behance-mcp')).toBe(true)
  })

  it('handles the trivial policies', () => {
    expect(RobotsRules.allowAll().isAllowed('/x', 'a')).toBe(true)
    expect(RobotsRules.disallowAll().isAllowed('/x', 'a')).toBe(false)
    expect(RobotsRules.parse('User-agent: *\nDisallow:').isAllowed('/x', 'a')).toBe(true)
    expect(RobotsRules.parse('<html>not robots</html>').isAllowed('/x', 'a')).toBe(true)
  })
})
