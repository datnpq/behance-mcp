import { describe, expect, it } from 'vitest'
import { assertBehanceUrl, classifyUrl, resolveProfile, resolveProject } from '../src/behance/urls.js'

describe('assertBehanceUrl', () => {
  it.each([
    'http://www.behance.net/gallery/1/x',
    'https://evil.example/gallery/1/x',
    'https://www.behance.net.evil.example/gallery/1/x',
    'https://www.behance.net@evil.example/gallery/1/x',
    'https://user:pw@www.behance.net/gallery/1/x',
    'https://www.behance.net:8443/gallery/1/x',
    'https://mir-s3-cdn-cf.behance.net/x.png',
    'file:///etc/passwd',
    'https://127.0.0.1/',
    'not a url',
  ])('rejects %s', (url) => {
    expect(() => assertBehanceUrl(url)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }))
  })

  it('normalises the host and drops the fragment', () => {
    expect(assertBehanceUrl('https://behance.net/gallery/1/x#top').toString()).toBe('https://www.behance.net/gallery/1/x')
  })
})

describe('classifyUrl', () => {
  it('recognises the page kinds', () => {
    expect(classifyUrl('https://www.behance.net/gallery/123/My-Project?tracking=1')).toEqual({
      kind: 'project', id: '123', slug: 'My-Project', url: 'https://www.behance.net/gallery/123/My-Project',
    })
    expect(classifyUrl('https://www.behance.net/some_user')).toMatchObject({ kind: 'profile', username: 'some_user' })
    expect(classifyUrl('https://www.behance.net/collection/77/Board')).toMatchObject({ kind: 'moodboard', id: '77' })
    expect(classifyUrl('https://www.behance.net/search/projects?search=logo')).toMatchObject({ kind: 'search', section: 'projects', query: 'logo' })
    expect(classifyUrl('https://www.behance.net/joblist/5/Designer')).toMatchObject({ kind: 'job', id: '5' })
    expect(classifyUrl('https://www.behance.net/galleries')).toMatchObject({ kind: 'other' })
    expect(classifyUrl('https://www.behance.net/')).toMatchObject({ kind: 'other' })
  })
})

describe('resolveProject / resolveProfile', () => {
  it('accepts ids, usernames and URLs', () => {
    expect(resolveProject(' 123 ')).toEqual({ id: '123', url: 'https://www.behance.net/gallery/123/project' })
    expect(resolveProject('https://www.behance.net/gallery/123')).toEqual({ id: '123', url: 'https://www.behance.net/gallery/123/project' })
    expect(resolveProfile('@some-user')).toEqual({ username: 'some-user', url: 'https://www.behance.net/some-user' })
    expect(resolveProfile('https://behance.net/some-user/')).toMatchObject({ username: 'some-user' })
  })

  it('rejects the wrong kind and unsafe names', () => {
    expect(() => resolveProject('https://www.behance.net/some_user')).toThrow(/Not a Behance project/)
    expect(() => resolveProfile('https://www.behance.net/gallery/1/x')).toThrow(/Not a Behance profile/)
    expect(() => resolveProfile('search')).toThrow(/Not a valid Behance username/)
    expect(() => resolveProfile('a b')).toThrow(/Not a valid Behance username/)
    expect(() => resolveProfile('..')).toThrow()
  })
})
