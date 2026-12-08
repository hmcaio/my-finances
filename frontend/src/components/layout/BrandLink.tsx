import { Link } from 'react-router-dom'
import { Stack, Typography } from '@mui/material'
import { APP_NAME, Logo } from '../brand/Logo'
import { HEADING_FONT } from '../../theme'

/** The logo as the way home (issue #324): only the mark and its name are the link. */
export function BrandLink({ size, wordmark = false }: { size: number; wordmark?: boolean }) {
  return (
    <Stack
      component={Link}
      to="/"
      direction="row"
      sx={{
        alignItems: 'center',
        // In the sidebar's column the link would stretch over the empty width beside the name.
        alignSelf: wordmark ? 'flex-start' : undefined,
        flexShrink: 0,
        gap: 1.25,
        color: 'text.primary',
        textDecoration: 'none',
      }}
    >
      {/* The wordmark is the name; without it the mark carries it. */}
      <Logo size={size} decorative={wordmark} />
      {wordmark && (
        <Typography
          component="span"
          // 28px: the inherited 27px would centre on a half pixel beside the 32px mark.
          sx={{
            fontFamily: HEADING_FONT,
            fontWeight: 800,
            fontSize: '1.125rem',
            lineHeight: '28px',
          }}
        >
          {APP_NAME}
        </Typography>
      )}
    </Stack>
  )
}
