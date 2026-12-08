import { useId, type ReactNode } from 'react'
import { Box, Paper, Typography } from '@mui/material'
import { OVERLINE_SX } from '../../../components/display/figureSx'

/** One day of the timeline (F046): its header over a card holding that day's entries. */
export function ActivityDayCard({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId()
  return (
    <Box component="section" aria-labelledby={headingId} sx={{ mb: 2.5 }}>
      <Typography id={headingId} component="h2" sx={{ ...OVERLINE_SX, mb: 1 }}>
        {title}
      </Typography>
      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {children}
        </Box>
      </Paper>
    </Box>
  )
}
