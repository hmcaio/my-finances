import { useTranslation } from 'react-i18next'
import { Chip } from '@mui/material'
import { formatDate } from '../../i18n/format'
import { useLocale } from '../../providers/locale/useLocale'
import { toneSx } from './toneSx'

/** A plain `YYYY-MM-DD` date: formatted in UTC so no local time zone shifts it a day. */
const DATE_OPTIONS: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeZone: 'UTC' }

interface SnapshotChipProps {
  /** The latest snapshot's date, `null` while there is none. */
  date: string | null
  /** The backend's flag; said in words, not by colour alone. */
  needsSnapshot: boolean
}

/** How fresh a value is: the latest snapshot's date, and whether a new one is needed (F046). */
export function SnapshotChip({ date, needsSnapshot }: SnapshotChipProps) {
  const { t } = useTranslation()
  const { locale } = useLocale()
  const shown = date && formatDate(date, locale, DATE_OPTIONS)
  const label = needsSnapshot
    ? shown
      ? t('snapshot.neededSince', { date: shown })
      : t('snapshot.needed')
    : (shown ?? t('snapshot.none'))
  return (
    <Chip
      label={label}
      size="small"
      sx={[
        toneSx(needsSnapshot ? 'gold' : date ? 'teal' : 'grey'),
        { alignSelf: 'flex-start', maxWidth: '100%' },
      ]}
    />
  )
}
