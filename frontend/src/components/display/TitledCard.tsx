import { useId, type ReactNode } from 'react'
import { Paper, Stack, Typography, type SxProps, type Theme } from '@mui/material'
import { CARD_TITLE_SX } from './cardSx'

interface TitledCardProps {
  title: string
  /** At the end of the title row: a total, a link or a control. */
  action?: ReactNode
  children: ReactNode
  sx?: SxProps<Theme>
}

/** An outlined card named by its `h2`, with room for one thing beside the title (F045). */
export function TitledCard({ title, action, children, sx }: TitledCardProps) {
  const headingId = useId()
  return (
    <Paper
      component="section"
      variant="outlined"
      aria-labelledby={headingId}
      sx={[{ p: 2.5, minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          mb: 1.75,
        }}
      >
        <Typography id={headingId} component="h2" sx={CARD_TITLE_SX}>
          {title}
        </Typography>
        {action}
      </Stack>
      {children}
    </Paper>
  )
}
