import type { ParseKeys } from 'i18next'
import type { SvgIconComponent } from '@mui/icons-material'
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined'
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import EventRepeatOutlinedIcon from '@mui/icons-material/EventRepeatOutlined'
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined'
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined'
import LocalGasStationOutlinedIcon from '@mui/icons-material/LocalGasStationOutlined'
import PieChartOutlineIcon from '@mui/icons-material/PieChartOutlineOutlined'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined'
import ShowChartOutlinedIcon from '@mui/icons-material/ShowChartOutlined'
import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined'

export type NavGroupKey = 'overview' | 'plan' | 'invest' | 'track' | 'settings'

export type NavKey =
  | 'dashboard'
  | 'ledger'
  | 'accounts'
  | 'budgets'
  | 'recurring'
  | 'goals'
  | 'investments'
  | 'fii'
  | 'fuel'
  | 'reports'
  | 'activity'
  | 'settings'

export interface NavItem {
  key: NavKey
  labelKey: ParseKeys<'common'>
  path: string
  icon: SvgIconComponent
  group: NavGroupKey
}

/** The groups in display order; Settings stands alone, without a heading. */
export const NAV_GROUPS: readonly { key: NavGroupKey; labelKey?: ParseKeys<'common'> }[] = [
  { key: 'overview', labelKey: 'nav.group.overview' },
  { key: 'plan', labelKey: 'nav.group.plan' },
  { key: 'invest', labelKey: 'nav.group.invest' },
  { key: 'track', labelKey: 'nav.group.track' },
  { key: 'settings' },
]

/** Every destination, once (ADR 0039): the sidebar, rail, tab bar and More sheet render from it. */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    key: 'dashboard',
    labelKey: 'nav.dashboard',
    path: '/',
    icon: SpaceDashboardOutlinedIcon,
    group: 'overview',
  },
  {
    key: 'ledger',
    labelKey: 'nav.ledger',
    path: '/ledger',
    icon: ReceiptLongOutlinedIcon,
    group: 'overview',
  },
  {
    key: 'accounts',
    labelKey: 'nav.accounts',
    path: '/accounts',
    icon: AccountBalanceOutlinedIcon,
    group: 'plan',
  },
  {
    key: 'budgets',
    labelKey: 'nav.budgets',
    path: '/budgets',
    icon: PieChartOutlineIcon,
    group: 'plan',
  },
  {
    key: 'recurring',
    labelKey: 'nav.recurring',
    path: '/recurring',
    icon: EventRepeatOutlinedIcon,
    group: 'plan',
  },
  { key: 'goals', labelKey: 'nav.goals', path: '/goals', icon: FlagOutlinedIcon, group: 'plan' },
  {
    key: 'investments',
    labelKey: 'nav.investments',
    path: '/investments',
    icon: ShowChartOutlinedIcon,
    group: 'invest',
  },
  {
    key: 'fii',
    labelKey: 'nav.fiiPortfolio',
    path: '/fii',
    icon: ApartmentOutlinedIcon,
    group: 'invest',
  },
  {
    key: 'fuel',
    labelKey: 'nav.fuel',
    path: '/fuel',
    icon: LocalGasStationOutlinedIcon,
    group: 'track',
  },
  {
    key: 'reports',
    labelKey: 'nav.reports',
    path: '/reports',
    icon: DescriptionOutlinedIcon,
    group: 'track',
  },
  {
    key: 'activity',
    labelKey: 'nav.activity',
    path: '/activity',
    icon: HistoryOutlinedIcon,
    group: 'track',
  },
  {
    key: 'settings',
    labelKey: 'nav.settings',
    path: '/settings',
    icon: SettingsOutlinedIcon,
    group: 'settings',
  },
]

const TAB_BAR_KEYS: ReadonlySet<NavKey> = new Set(['dashboard', 'ledger', 'investments'])

export const TAB_BAR_ITEMS = NAV_ITEMS.filter((item) => TAB_BAR_KEYS.has(item.key))

/** What the phone's More sheet holds: everything the tab bar does not. */
export const MORE_ITEMS = NAV_ITEMS.filter((item) => !TAB_BAR_KEYS.has(item.key))

/** Detail routes that live outside their parent's path. */
const PATH_ALIASES: Record<string, string> = { '/investment-products': '/investments' }

const matches = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`)

/**
 * The destination `path` belongs to: an exact match or a page below it, so a detail page keeps its
 * parent current. A query or hash is ignored.
 */
export function activeNavItem(path: string): NavItem | undefined {
  let pathname = path.split(/[?#]/)[0]
  for (const [from, to] of Object.entries(PATH_ALIASES)) {
    if (matches(pathname, from)) pathname = to
  }
  // "/" only matches itself: every path starts below it.
  return NAV_ITEMS.find((item) =>
    item.path === '/' ? pathname === '/' : matches(pathname, item.path),
  )
}
