import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Paper, Stack, Typography } from '@mui/material'
import { CARD_TITLE_SX } from '../../../components/display/cardSx'
import { formatMonth } from '../../../i18n/format'
import { useLocale } from '../../../providers/locale/useLocale'

export interface MonthStripTemplate {
  id: string
  description: string
  dayOfMonth: number
  kind: 'income' | 'bill'
}

const MARKS = {
  income: { symbol: '+', color: 'primary.main' },
  bill: { symbol: '−', color: 'error.main' },
} as const

interface MonthStripProps {
  /** `YYYY-MM`. */
  month: string
  /** `YYYY-MM-DD`. */
  today: string
  /** The templates to mark; a stopped one is not passed. */
  templates: MonthStripTemplate[]
}

/**
 * The month as a calendar strip (F045): a symbol on each template's day of month (the month's last
 * day when it has no such day) and today outlined. One image to a screen reader, whose text lists
 * the same. No totals: it is a calendar, not a forecast.
 */
export function MonthStrip({ month, today, templates }: MonthStripProps) {
  const { t } = useTranslation('recurringTemplates')
  const { locale } = useLocale()
  const headingId = useId()
  const [year, number] = month.split('-').map(Number)
  const length = new Date(year, number, 0).getDate()
  const monthName = formatMonth(month, locale, { month: 'long' })
  const marked = templates
    .map((template) => ({ ...template, day: Math.min(template.dayOfMonth, length) }))
    .sort((a, b) => a.day - b.day || a.description.localeCompare(b.description, locale))
  const todayDay = today.startsWith(month) ? Number(today.slice(8)) : null

  const entries = marked
    .map((template) =>
      t('monthStrip.entry', {
        description: template.description,
        kind: t(`monthStrip.kind.${template.kind}`),
        day: template.day,
      }),
    )
    .join('; ')
  const alternative = [
    marked.length === 0
      ? t('monthStrip.empty', { month: monthName })
      : t('monthStrip.summary', { month: monthName, entries }),
    todayDay === null ? '' : t('monthStrip.todayIs', { day: todayDay }),
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Paper component="section" variant="outlined" aria-labelledby={headingId} sx={{ p: 2.5 }}>
      <Typography id={headingId} component="h2" sx={{ ...CARD_TITLE_SX, mb: 1.75 }}>
        {t('monthStrip.title', { month: monthName })}
      </Typography>
      <Box
        role="img"
        aria-label={alternative}
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'repeat(7, minmax(0, 1fr))',
            sm: 'repeat(16, minmax(0, 1fr))',
            lg: 'repeat(31, minmax(0, 1fr))',
          },
          gap: 0.5,
        }}
      >
        {Array.from({ length }, (_, index) => {
          const day = index + 1
          const isToday = day === todayDay
          const past = `${month}-${String(day).padStart(2, '0')}` < today
          return (
            <Stack
              key={day}
              data-day={day}
              data-today={isToday || undefined}
              sx={{
                aspectRatio: '1 / 1.3',
                alignItems: 'center',
                justifyContent: 'space-between',
                py: 0.5,
                borderRadius: '8px',
                bgcolor: isToday ? 'background.paper' : 'raised',
                color: isToday ? 'text.primary' : 'text.secondary',
                fontSize: 11,
                fontWeight: isToday ? 700 : 400,
                opacity: past ? 0.55 : 1,
                outline: isToday ? '2px solid' : 'none',
                outlineColor: 'text.primary',
                outlineOffset: -1,
              }}
            >
              <span>{day}</span>
              <Stack
                direction="row"
                sx={{
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  fontSize: 13,
                  fontWeight: 800,
                  lineHeight: 1,
                  minHeight: 13,
                }}
              >
                {marked
                  .filter((template) => template.day === day)
                  .map((template) => (
                    <Box
                      component="span"
                      key={template.id}
                      data-mark={template.kind}
                      sx={{ color: MARKS[template.kind].color }}
                    >
                      {MARKS[template.kind].symbol}
                    </Box>
                  ))}
              </Stack>
            </Stack>
          )
        })}
      </Box>
      <Stack
        direction="row"
        sx={{ flexWrap: 'wrap', gap: 1.75, mt: 1.75, fontSize: 12, color: 'text.secondary' }}
      >
        {(['income', 'bill'] as const).map((kind) => (
          <Stack key={kind} direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            <Box
              component="span"
              aria-hidden="true"
              sx={{ color: MARKS[kind].color, fontWeight: 800 }}
            >
              {MARKS[kind].symbol}
            </Box>
            <span>{t(`monthStrip.${kind}`)}</span>
          </Stack>
        ))}
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              width: 10,
              height: 10,
              borderRadius: '3px',
              border: '2px solid',
              borderColor: 'text.primary',
            }}
          />
          <span>{t('monthStrip.today')}</span>
        </Stack>
      </Stack>
    </Paper>
  )
}
