import { useId } from 'react'
import { Box, Link, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { TOPICS, type Topic, type TopicId } from '../../help/topics'
import { OVERLINE_SX } from '../display/figureSx'
import { NAV_GROUPS } from '../layout/navItems'

const LINK_SX = {
  display: 'flex',
  alignItems: 'center',
  // 36px rows on touch too, as the F047 mock: twenty topics, under the usual 44px target.
  py: 1,
} as const

/** Every topic: the basics, then the pages grouped and ordered like the navigation. */
export function HelpTopicList({ onSelect }: { onSelect: (topic: TopicId) => void }) {
  const { t } = useTranslation()
  const sections = [
    { key: 'basics', heading: null, topics: TOPICS.filter(({ group }) => group === null) },
    ...NAV_GROUPS.map(({ key, labelKey }) => ({
      key,
      // Settings stands alone in the navigation, so its group has no label there.
      heading: t(labelKey ?? 'nav.settings'),
      topics: TOPICS.filter(({ group }) => group === key),
    })),
  ]

  return (
    <Box sx={{ typography: 'body2' }}>
      {sections.map(({ key, heading, topics }) => (
        <Section key={key} heading={heading} topics={topics} onSelect={onSelect} />
      ))}
    </Box>
  )
}

function Section({
  heading,
  topics,
  onSelect,
}: {
  heading: string | null
  topics: Topic[]
  onSelect: (topic: TopicId) => void
}) {
  const { t } = useTranslation('help')
  const headingId = useId()

  return (
    <>
      {heading && (
        <Typography
          id={headingId}
          component="h3"
          sx={{ ...OVERLINE_SX, pt: 1.75, pb: 0.5, lineHeight: '16px' }}
        >
          {heading}
        </Typography>
      )}
      <Box
        component="ul"
        aria-labelledby={heading ? headingId : undefined}
        sx={{ listStyle: 'none', m: 0, p: 0 }}
      >
        {topics.map(({ id, titleKey }) => (
          <li key={id}>
            <Link
              href={`#${id}`}
              color="inherit"
              underline="hover"
              sx={LINK_SX}
              onClick={(event) => {
                event.preventDefault()
                onSelect(id)
              }}
            >
              {t(titleKey)}
            </Link>
          </li>
        ))}
      </Box>
    </>
  )
}
