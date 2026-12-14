import type { Locale } from '../providers/locale/useLocale'
import type { TopicId } from './topics'

// One chunk per article: opening the help fetches only what is read.
const ARTICLES = import.meta.glob<string>('./content/*/*.md', { query: '?raw', import: 'default' })

/** The Markdown source of a topic's article. */
export function loadArticle(locale: Locale, topic: TopicId): Promise<string> {
  const load = ARTICLES[`./content/${locale}/${topic}.md`]
  return load ? load() : Promise.reject(new Error(`No help article: ${locale}/${topic}`))
}
