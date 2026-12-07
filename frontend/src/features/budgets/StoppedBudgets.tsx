import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, Paper, Stack, Typography } from '@mui/material'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { Budget } from '../../api/budgets/budgets'
import { WRAP_ANYWHERE } from '../../components/layout/layoutSx'
import { HEADING_FONT } from '../../theme'

interface StoppedBudgetsProps {
  budgets: Budget[]
  categoryName: (id: string) => string
  onResume: (budget: Budget) => void
}

/** The stopped budgets, folded away until asked for (F045); resuming is a cap edit. */
export function StoppedBudgets({ budgets, categoryName, onResume }: StoppedBudgetsProps) {
  const { t } = useTranslation('budgets')
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (budgets.length === 0) return null

  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1 }}>
      <Typography component="h2">
        <Button
          fullWidth
          color="inherit"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((was) => !was)}
          endIcon={open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          sx={{
            justifyContent: 'space-between',
            fontFamily: HEADING_FONT,
            fontSize: 16,
            color: 'text.secondary',
          }}
        >
          {t('stoppedGroup', { count: budgets.length })}
        </Button>
      </Typography>
      {open && (
        <Box
          component="ul"
          id={listId}
          aria-label={t('stoppedListAria')}
          sx={{ listStyle: 'none', m: 0, px: 1, py: 0 }}
        >
          {budgets.map((budget) => (
            <Stack
              component="li"
              direction="row"
              key={budget.id}
              sx={{
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1,
                py: 1,
                borderTop: 1,
                borderColor: 'divider',
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 600, ...WRAP_ANYWHERE }}>
                {categoryName(budget.categoryId)}
              </Typography>
              <Button size="small" onClick={() => onResume(budget)}>
                {t('resumeBudgetAction')}
              </Button>
            </Stack>
          ))}
        </Box>
      )}
    </Paper>
  )
}
