import type { ReactNode } from 'react'
import { Box } from '@mui/material'

/**
 * The root of every routed page: the vertical page padding (16px on a phone, 32px from `sm` up).
 * `Layout` supplies the horizontal padding and the max width, so a page only adds this. `embedded`
 * (a list rendered inside another page, F044) adds none.
 */
export function PageContainer({
  children,
  embedded = false,
}: {
  children: ReactNode
  embedded?: boolean
}) {
  return <Box sx={embedded ? undefined : { py: { xs: 2, sm: 4 } }}>{children}</Box>
}
