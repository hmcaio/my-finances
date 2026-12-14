import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import { describe, expect, it } from 'vitest'
import { loadArticle } from './articles'
import { TOPICS, topicForPath } from './topics'

const LOCALES = ['en', 'pt-BR'] as const

/** Every article as written, keyed `locale/topic`. */
const ARTICLES = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>('./content/*/*.md', {
      query: '?raw',
      import: 'default',
      eager: true,
    }),
  ).map(([path, source]) => [path.slice('./content/'.length, -'.md'.length), source]),
)

const written = Object.entries(ARTICLES)

const sectionsOf = (source: string) =>
  [...source.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading)

/** The article as react-markdown reads it, so every way of writing a link or image counts. */
const rendered = (source: string) =>
  new DOMParser().parseFromString(
    renderToStaticMarkup(createElement(Markdown, null, source)),
    'text/html',
  )

const linksOf = (source: string) =>
  Array.from(rendered(source).querySelectorAll('a'), (a) => a.getAttribute('href') ?? '')

describe('loadArticle', () => {
  it.each(LOCALES)('gives the Markdown source of an article in %s', async (locale) => {
    await expect(loadArticle(locale, 'ledger')).resolves.toBe(ARTICLES[`${locale}/ledger`])
  })

  it('rejects for an article that does not exist', async () => {
    await expect(loadArticle('en', 'no-such-topic' as 'ledger')).rejects.toThrow('no-such-topic')
  })
})

describe('the articles', () => {
  it('are one per topic and language, and no other file', () => {
    const expected = LOCALES.flatMap((locale) => TOPICS.map(({ id }) => `${locale}/${id}`))

    expect(Object.keys(ARTICLES).sort()).toEqual(expected.sort())
  })

  it('have the same number of sections in both languages', () => {
    const uneven = TOPICS.map(({ id }) => id).filter(
      (id) =>
        sectionsOf(ARTICLES[`en/${id}`] ?? '').length !==
        sectionsOf(ARTICLES[`pt-BR/${id}`] ?? '').length,
    )

    expect(uneven).toEqual([])
  })

  it.each(written)('%s opens with what it is about, under no title of its own', (_key, source) => {
    expect(source).not.toMatch(/^# /m)
    expect(rendered(source).body.firstElementChild?.tagName).toBe('P')
  })

  it.each(written.filter(([key]) => !key.endsWith('/basics')))(
    '%s has the two sections of a page article',
    (key, source) => {
      expect(sectionsOf(source)).toEqual(
        key.startsWith('en/') ? ['How to', 'Good to know'] : ['Como fazer', 'Bom saber'],
      )
    },
  )

  it.each(written)('%s is text, lists, headings and links only', (_key, source) => {
    expect(rendered(source).querySelector('img')).toBeNull()
    // Raw HTML, comments and `<https://…>` autolinks.
    expect(source).not.toMatch(/<[a-z!/?]/i)
  })

  it.each(written)('%s links only to topics and pages that exist', (_key, source) => {
    const broken = linksOf(source).filter((href) => {
      if (href.startsWith('#')) return !TOPICS.some(({ id }) => href === `#${id}`)
      if (!href.startsWith('/') || href.startsWith('//')) return true
      const [pathname] = href.split(/[?#]/)
      return topicForPath(pathname) === null && pathname !== '/settings/preferences'
    })

    expect(broken).toEqual([])
  })
})
