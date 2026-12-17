/**
 * Minimal robots.txt evaluation following RFC 9309:
 * - the most specific matching user-agent group applies, else `*`
 * - the longest matching rule wins; on a tie, `Allow` wins
 * - `*` matches any run of characters, a trailing `$` anchors the end
 */
interface Rule {
  allow: boolean
  pattern: string
  regex: RegExp
}

interface Group {
  agents: string[]
  rules: Rule[]
}

function toRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith('$')
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${body}${anchored ? '$' : ''}`)
}

export class RobotsRules {
  private constructor(private readonly groups: Group[]) {}

  /** A policy that permits everything (used when a site has no robots.txt). */
  static allowAll(): RobotsRules {
    return new RobotsRules([])
  }

  /** A policy that forbids everything (used when robots.txt cannot be retrieved reliably). */
  static disallowAll(): RobotsRules {
    return RobotsRules.parse('User-agent: *\nDisallow: /')
  }

  static parse(text: string): RobotsRules {
    const groups: Group[] = []
    let current: Group | undefined
    let lastWasAgent = false

    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.replace(/#.*$/, '').trim()
      const colon = line.indexOf(':')
      if (colon === -1) continue
      const key = line.slice(0, colon).trim().toLowerCase()
      const value = line.slice(colon + 1).trim()

      if (key === 'user-agent') {
        if (!current || !lastWasAgent) {
          current = { agents: [], rules: [] }
          groups.push(current)
        }
        current.agents.push(value.toLowerCase())
        lastWasAgent = true
      } else if (key === 'allow' || key === 'disallow') {
        lastWasAgent = false
        // An empty pattern matches nothing (an empty Disallow means "allow all").
        if (!current || value === '') continue
        current.rules.push({ allow: key === 'allow', pattern: value, regex: toRegex(value) })
      } else {
        lastWasAgent = false
      }
    }
    return new RobotsRules(groups)
  }

  private rulesFor(productToken: string): Rule[] {
    const token = productToken.toLowerCase()
    const specific = this.groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)))
    const chosen = specific.length > 0 ? specific : this.groups.filter((g) => g.agents.includes('*'))
    return chosen.flatMap((g) => g.rules)
  }

  /** @param pathAndQuery e.g. `/search/projects?search=logo` */
  isAllowed(pathAndQuery: string, productToken: string): boolean {
    let best: Rule | undefined
    for (const rule of this.rulesFor(productToken)) {
      if (!rule.regex.test(pathAndQuery)) continue
      if (
        !best ||
        rule.pattern.length > best.pattern.length ||
        (rule.pattern.length === best.pattern.length && rule.allow && !best.allow)
      ) {
        best = rule
      }
    }
    return best ? best.allow : true
  }
}
