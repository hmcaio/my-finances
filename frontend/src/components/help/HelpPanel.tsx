import { useEffect, useRef, type KeyboardEvent } from 'react'
import { Box, Button, Drawer, IconButton, Skeleton, Stack, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { topicForPath, type TopicId } from '../../help/topics'
import { useBreakpointBand, useIsWide } from '../../hooks/useBreakpointBand'
import { useDelayedFlag } from '../../hooks/useDelayedFlag'
import { useHelp, type HelpContextValue, type HelpView } from '../../providers/help/useHelp'
import { useLocale } from '../../providers/locale/useLocale'
import { HEADING_FONT } from '../../theme'
import { fadeInSx } from '../feedback/fadeIn'
import { LoadFailedNotice } from '../feedback/LoadFailedNotice'
import { HELP_PANEL_WIDTH } from '../layout/layoutSx'
import { HelpTopicList } from './HelpTopicList'
import { useArticle } from './useArticle'

/**
 * The header keeps the mock's size on touch: the 44px target is an invisible overlay around the
 * button instead of the theme's minimum size (F021).
 */
const touchTarget = (inset: string) => ({
  '@media (pointer: coarse)': {
    minWidth: 0,
    minHeight: 0,
    position: 'relative',
    '&::after': { content: '""', position: 'absolute', inset },
  },
})

/**
 * The help panel (F047, ADR 0040), on the right: beside the page from `lg`, where it is docked
 * from `xl` (`Layout` makes room) and floats below that; an overlay with a backdrop from `sm`, and
 * full screen below.
 */
export function HelpPanel() {
  const help = useHelp()
  const { t } = useTranslation('help')
  const beside = useBreakpointBand() === 'desktop'
  const docked = useIsWide()
  if (!help) return null

  // The overlay's modal handles Escape itself.
  function closeOnEscape(event: KeyboardEvent) {
    if (event.key === 'Escape') help?.close()
  }

  return (
    <Drawer
      anchor="right"
      variant={beside ? 'persistent' : 'temporary'}
      open={help.open}
      onClose={help.close}
      slotProps={{
        // Nothing of the help exists, or is fetched, while the panel is closed.
        transition: { unmountOnExit: true },
        paper: {
          component: beside ? 'aside' : 'div',
          'aria-label': t('panel'),
          onKeyDown: beside ? closeOnEscape : undefined,
          sx: {
            width: { xs: '100%', sm: HELP_PANEL_WIDTH },
            borderLeft: { xs: 0, sm: 1 },
            borderColor: { sm: 'divider' },
            // Plain paper in dark mode too, not MUI's lightened raised surface.
            backgroundImage: 'none',
            boxShadow: docked ? 'none' : '-12px 0 32px rgb(0 0 0 / 0.35)',
          },
        },
      }}
    >
      <PanelContent help={help} beside={beside} />
    </Drawer>
  )
}

function PanelContent({ help, beside }: { help: HelpContextValue; beside: boolean }) {
  const { t } = useTranslation('help')
  const { pathname } = useLocation()
  const view: HelpView = help.selected ?? topicForPath(pathname) ?? 'index'
  const root = useRef<HTMLDivElement>(null)
  const takeFocus = () => root.current?.focus({ preventScroll: true })
  useEffect(takeFocus, [])

  // What was pressed goes away with the old view: the focus stays on the panel, for Escape.
  function show(next: HelpView) {
    takeFocus()
    help.select(next)
  }

  function follow() {
    takeFocus()
    // Following a link to the page already open is no change of page, yet the user wants the page.
    if (!beside) help.close()
  }

  return (
    <Stack ref={root} tabIndex={-1} sx={{ height: '100%', outline: 'none' }}>
      <Box
        component="header"
        sx={{ pl: 2.5, pr: 1.5, py: 1.5, borderBottom: 1, borderColor: 'divider' }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Typography
            component="h2"
            sx={{ flex: 1, minWidth: 0, fontFamily: HEADING_FONT, fontWeight: 700, fontSize: 17 }}
          >
            {view === 'index' ? t('allTopics') : t(`topics.${view}`)}
          </Typography>
          <IconButton
            aria-label={t('close')}
            onClick={help.close}
            sx={{ p: 1.25, color: 'text.secondary', ...touchTarget('-2px') }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Stack>
        {view !== 'index' && (
          <Button
            onClick={() => show('index')}
            sx={{
              mt: 1,
              minWidth: 0,
              p: 0,
              lineHeight: '20px',
              color: 'text.secondary',
              justifyContent: 'flex-start',
              ...touchTarget('-12px -8px'),
            }}
          >
            {t('allTopics')}
          </Button>
        )}
      </Box>
      {/* Keyed, so a new view starts at its top. */}
      <Box
        key={view}
        sx={{ flex: 1, overflow: 'auto', overscrollBehavior: 'contain', px: 2.5, py: 2 }}
      >
        {view === 'index' ? (
          <HelpTopicList onSelect={show} />
        ) : (
          <ArticleView topic={view} onSelect={show} onFollow={follow} />
        )}
      </Box>
    </Stack>
  )
}

function ArticleView({
  topic,
  onSelect,
  onFollow,
}: {
  topic: TopicId
  onSelect: (topic: TopicId) => void
  onFollow: () => void
}) {
  const { t } = useTranslation('help')
  const { locale } = useLocale()
  const article = useArticle(locale, topic)
  const showSkeleton = useDelayedFlag(article.status === 'loading')

  if (article.status === 'failed') {
    return <LoadFailedNotice message={t('loadError')} onRetry={article.retry} />
  }
  if (article.status === 'loading') {
    return showSkeleton ? (
      <Box role="status" aria-label={t('loading')} sx={fadeInSx}>
        <Skeleton variant="text" />
        <Skeleton variant="text" />
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="rounded" height={160} sx={{ mt: 2 }} />
      </Box>
    ) : null
  }
  return (
    <Box sx={fadeInSx}>
      <article.Article source={article.source} onSelect={onSelect} onFollow={onFollow} />
    </Box>
  )
}
