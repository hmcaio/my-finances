import { useEffect, useState, type ComponentType } from 'react'
import { loadArticle } from '../../help/articles'
import type { TopicId } from '../../help/topics'
import type { Locale } from '../../providers/locale/useLocale'
import { logger } from '../../utils/logger'
import type { HelpArticleProps } from './HelpArticle'

type Loaded =
  | { status: 'loaded'; Article: ComponentType<HelpArticleProps>; source: string }
  | { status: 'failed' }

/**
 * An article's text and the renderer, both fetched on demand. One load covers both, so one Retry
 * does too; a browser may still keep a failed `import()` until the page reloads.
 */
export function useArticle(locale: Locale, topic: TopicId) {
  const [attempt, setAttempt] = useState(0)
  const request = `${locale}/${topic}/${attempt}`
  const [result, setResult] = useState<{ request: string; loaded: Loaded } | null>(null)

  useEffect(() => {
    let current = true
    const settle = (loaded: Loaded) => current && setResult({ request, loaded })
    Promise.all([import('./HelpArticle'), loadArticle(locale, topic)]).then(
      ([{ HelpArticle }, source]) => settle({ status: 'loaded', Article: HelpArticle, source }),
      (error: unknown) => {
        logger.error('Could not load a help article', error)
        settle({ status: 'failed' })
      },
    )
    return () => {
      current = false
    }
  }, [request, locale, topic])

  return {
    ...(result?.request === request ? result.loaded : { status: 'loading' as const }),
    retry: () => setAttempt((previous) => previous + 1),
  }
}
