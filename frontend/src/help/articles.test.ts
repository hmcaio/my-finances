import { describe, expect, it } from 'vitest'
import { loadArticle } from './articles'

describe('loadArticle', () => {
  it.each(['en', 'pt-BR'] as const)(
    'gives the Markdown source of an article in %s',
    async (locale) => {
      const article = await loadArticle(locale, 'ledger')

      expect(article).toMatch(locale === 'en' ? /^## How to$/m : /^## Como fazer$/m)
    },
  )

  it('rejects for an article that does not exist', async () => {
    await expect(loadArticle('en', 'no-such-topic' as 'ledger')).rejects.toThrow('no-such-topic')
  })
})
