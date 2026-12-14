import { Box, Link } from '@mui/material'
import ShortcutIcon from '@mui/icons-material/Shortcut'
import Markdown, { type Components } from 'react-markdown'
import { Link as RouterLink } from 'react-router-dom'
import { TOPICS, type TopicId } from '../../help/topics'
import { HEADING_FONT } from '../../theme'

export interface HelpArticleProps {
  source: string
  /** A `#topic` link was pressed. */
  onSelect: (topic: TopicId) => void
  /** A `/path` link was pressed; the router does the navigation. */
  onFollow: () => void
}

const ARTICLE_SX = {
  typography: 'body2',
  display: 'flex',
  flexDirection: 'column',
  gap: 1.5,
  '& p, & ul, & ol, & h3, & h4': { m: 0 },
  '& ul, & ol': { pl: 2.25, display: 'flex', flexDirection: 'column', gap: 1 },
  '& h3, & h4': { mt: 1, fontFamily: HEADING_FONT, fontSize: '0.875rem', fontWeight: 700 },
} as const

const LINK_PROPS = { color: 'inherit', underline: 'always' } as const

/**
 * An article's Markdown as React elements (ADR 0040). Raw HTML is dropped, and only two kinds of
 * link are links: `#topic-id` opens that topic in the panel and `/path` navigates in the app,
 * marked with an arrow because it leaves the page.
 */
export function HelpArticle({ source, onSelect, onFollow }: HelpArticleProps) {
  const components: Components = {
    // The panel's topic title is its `h2`.
    h2: ({ children }) => <h3>{children}</h3>,
    h3: ({ children }) => <h4>{children}</h4>,
    a: ({ href = '', children }) => {
      const topic = TOPICS.find(({ id }) => href === `#${id}`)
      if (topic) {
        return (
          <Link
            {...LINK_PROPS}
            href={href}
            onClick={(event) => {
              event.preventDefault()
              onSelect(topic.id)
            }}
          >
            {children}
          </Link>
        )
      }
      // `//host` is another site.
      if (href.startsWith('/') && !href.startsWith('//')) {
        return (
          <Link
            {...LINK_PROPS}
            component={RouterLink}
            to={href}
            onClick={onFollow}
            // The arrow never wraps to a line of its own.
            sx={{ whiteSpace: 'nowrap' }}
          >
            {children}
            <ShortcutIcon sx={{ fontSize: '1em', ml: 0.25, verticalAlign: '-0.125em' }} />
          </Link>
        )
      }
      return <>{children}</>
    },
  }

  return (
    <Box sx={ARTICLE_SX}>
      <Markdown skipHtml components={components}>
        {source}
      </Markdown>
    </Box>
  )
}
