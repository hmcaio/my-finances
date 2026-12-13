import { useRef, useState, type MouseEvent, type PropsWithChildren } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Box, GlobalStyles, Stack, type Theme } from '@mui/material'
import { HelpProvider } from '../../providers/help/HelpProvider'
import { useHelp } from '../../providers/help/useHelp'
import { NotificationHost } from '../../providers/notifications/NotificationHost'
import { useBreakpointBand, useIsWide } from '../../hooks/useBreakpointBand'
import { HelpPanel } from '../help/HelpPanel'
import { BackupStatusBanner } from './BackupStatusBanner'
import { MoreSheet } from './MoreSheet'
import { NavRail } from './NavRail'
import { PhoneTopBar } from './PhoneTopBar'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'
import { activeNavItem } from './navItems'
import { TopBarSlotContext } from './topBarSlot'
import { HELP_PANEL_WIDTH, TAB_BAR_OFFSET, TOP_BAR_HEIGHT, VISUALLY_HIDDEN_SX } from './layoutSx'

const MAIN_CONTENT_ID = 'main-content'

/** Keeps a scrolled-to or focused element out from under the phone's two bars. */
const PHONE_GLOBAL_STYLES = {
  html: { scrollPaddingTop: TOP_BAR_HEIGHT, scrollPaddingBottom: TAB_BAR_OFFSET },
  // Dev builds only: the Query devtools toggle would cover the tab bar, the More sheet or, at the
  // top bar's end, the page's help button.
  '.tsqd-open-btn-container': { top: 8, bottom: 'auto !important', right: '64px !important' },
}

/** Hidden until it takes keyboard focus, then drawn above the shell (F040). */
const SKIP_LINK_SX = (theme: Theme) => ({
  '&:not(:focus)': VISUALLY_HIDDEN_SX,
  '&:focus': {
    position: 'fixed',
    top: theme.spacing(1),
    left: theme.spacing(1),
    zIndex: theme.zIndex.drawer + 2,
    px: 2,
    py: 1,
    borderRadius: 1,
    boxShadow: theme.shadows[4],
    bgcolor: 'background.paper',
    color: 'text.primary',
    fontWeight: 500,
    textDecoration: 'none',
  },
})

/**
 * The shell around every route except sign-in and onboarding (F044, ADR 0039): a sidebar from `lg`,
 * an icon rail from `sm`, and below that a top bar with a tab bar. There is no add action here:
 * adding stays on the Ledger.
 */
export function Layout({ children }: PropsWithChildren) {
  return (
    <HelpProvider>
      <Shell>{children}</Shell>
    </HelpProvider>
  )
}

function Shell({ children }: PropsWithChildren) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const band = useBreakpointBand()
  const isMobile = band === 'mobile'
  // Docked, the help panel takes its width from the page instead of covering it.
  const wide = useIsWide()
  const helpDocked = useHelp()?.open === true && wide
  const activeItem = activeNavItem(pathname)
  // The top bar already names a destination's own page (Settings: any tab). A page below one keeps
  // its h1 in view, since the bar shows only the parent.
  const titledByTopBar =
    isMobile && (activeItem?.path === pathname || activeItem?.key === 'settings')
  const [topBarSlot, setTopBarSlot] = useState<HTMLElement | null>(null)
  // The sheet closes as soon as the pathname changes from whatever it was open on, without an
  // effect: comparing against the *current* pathname (not a remembered one) means a later
  // navigation back to that same pathname can't make it reopen by itself.
  const [more, setMore] = useState({ pathname, open: false })
  if (more.pathname !== pathname || (more.open && !isMobile)) {
    setMore({ pathname, open: false })
  }
  const closeMore = () => setMore({ pathname, open: false })
  const mainRef = useRef<HTMLElement>(null)

  // The anchor's own jump would add a hash to the URL and, on a `tabIndex={-1}` target, is not
  // reliable about moving focus: focus the region directly.
  function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    mainRef.current?.focus()
  }

  // The `false` of a hidden shape keeps the content column at the same child index, so a resize
  // across a band does not remount the page.
  return (
    <Stack direction="row" sx={{ minHeight: '100%' }}>
      <Box component="a" href={`#${MAIN_CONTENT_ID}`} onClick={skipToContent} sx={SKIP_LINK_SX}>
        {t('nav.skipToContent')}
      </Box>
      {band === 'desktop' && <Sidebar activeKey={activeItem?.key} />}
      {band === 'tablet' && <NavRail activeKey={activeItem?.key} />}
      <Stack sx={{ flexGrow: 1, minWidth: 0, pr: helpDocked ? `${HELP_PANEL_WIDTH}px` : 0 }}>
        {isMobile && <PhoneTopBar activeItem={activeItem} slotRef={setTopBarSlot} />}
        <BackupStatusBanner />
        <Box
          component="main"
          id={MAIN_CONTENT_ID}
          tabIndex={-1}
          ref={mainRef}
          sx={{
            maxWidth: 1600,
            p: isMobile ? 2 : 3,
            pb: isMobile ? `calc(16px + ${TAB_BAR_OFFSET})` : 3,
            // Focused by the skip link only: a ring around the whole page would be noise.
            '&:focus': { outline: 'none' },
            // Still read by screen readers.
            '& h1': titledByTopBar ? VISUALLY_HIDDEN_SX : undefined,
          }}
        >
          <TopBarSlotContext value={titledByTopBar ? topBarSlot : null}>
            {children}
          </TopBarSlotContext>
        </Box>
      </Stack>
      {isMobile && (
        <>
          <GlobalStyles styles={PHONE_GLOBAL_STYLES} />
          <TabBar
            activeKey={activeItem?.key}
            moreOpen={more.open}
            onMore={() => setMore({ pathname, open: !more.open })}
            onNavigate={closeMore}
          />
          <MoreSheet open={more.open} activeKey={activeItem?.key} onClose={closeMore} />
        </>
      )}
      <HelpPanel />
      <NotificationHost />
    </Stack>
  )
}
