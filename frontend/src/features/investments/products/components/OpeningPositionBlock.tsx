import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Button, ButtonBase, Collapse, Skeleton, Stack, Typography } from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ArrowRightIcon from '@mui/icons-material/ArrowRight'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import type { OpeningPositionRequest } from '../../../../api/investments/products/investmentOpeningPositions'
import {
  useDeleteOpeningPosition,
  useOpeningPosition,
  useSaveOpeningPosition,
} from '../../../../api/investments/products/investmentOpeningPositionsQueries'
import { ConfirmDialog } from '../../../../components/feedback/ConfirmDialog'
import { ErrorAlert } from '../../../../components/feedback/ErrorAlert'
import { fadeInSx } from '../../../../components/feedback/fadeIn'
import { LoadFailedNotice } from '../../../../components/feedback/LoadFailedNotice'
import { useQueryState } from '../../../../hooks/queryState'
import { useLocale } from '../../../../providers/locale/useLocale'
import { useAction } from '../../../../hooks/useAction'
import { useDelayedFlag } from '../../../../hooks/useDelayedFlag'
import { formatDate, formatMoney, formatQuantity, formatUnitPrice } from '../../../../i18n/format'
import { OpeningPositionDialog } from './OpeningPositionDialog'
import { NEUTRAL_BUTTON } from '../../../../components/display/cardSx'
import { OVERLINE_SX } from '../../../../components/display/figureSx'
import { WRAP_ANYWHERE } from '../../../../components/layout/layoutSx'

interface OpeningPositionBlockProps {
  holding: InvestmentHolding
}

/**
 * A holding's opening position (F038, ADR 0033) inside its card (F049): open, with the as-of date,
 * cotas, average price and the amount contributed, Edit and Delete (confirmation), or an "Add
 * opening position" action when it has none. The actions are hidden for a closed holding (the
 * backend answers `409` to a change there). The empty state is data, not an error: the query maps
 * the backend's not-found problem type to `null`. Mutations refetch everything (ADR 0016), so the
 * holding's flag, snapshots, series and FII totals follow without any coordination here.
 */
export function OpeningPositionBlock({ holding }: OpeningPositionBlockProps) {
  const { t } = useTranslation(['investmentProducts', 'common'])
  const { locale } = useLocale()
  const query = useOpeningPosition(holding.id)
  const position = query.data
  const state = useQueryState(query)
  const showSkeleton = useDelayedFlag(state.loading)
  const save = useSaveOpeningPosition()
  const remove = useDeleteOpeningPosition()
  const [dialogOpen, setDialogOpen] = useState(false)
  // Fixed when the dialog opens: the refetch after a save must not flip an add dialog into an edit
  // one while it is still animating closed.
  const [editingExisting, setEditingExisting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const detailsId = useId()
  const [error, setError] = useState<string | null>(null)
  const saveAction = useAction(setError)
  const deleteAction = useAction(setError)

  function openDialog() {
    setError(null)
    setEditingExisting(position != null)
    setDialogOpen(true)
  }

  async function handleSave(request: OpeningPositionRequest) {
    if (await saveAction.run(() => save.mutateAsync({ holdingId: holding.id, ...request }))) {
      setDialogOpen(false)
    }
  }

  async function handleDelete() {
    if (await deleteAction.run(() => remove.mutateAsync(holding.id))) setConfirmDelete(false)
  }

  function cancelDelete() {
    setConfirmDelete(false)
    setError(null)
  }

  const editable = !holding.closed

  return (
    <Box>
      <ErrorAlert
        message={dialogOpen || confirmDelete ? null : error}
        onDismiss={() => setError(null)}
      />

      {state.loadError ? (
        <LoadFailedNotice message={state.loadError} onRetry={state.reload} />
      ) : state.loading ? (
        showSkeleton && (
          <Skeleton
            variant="rounded"
            height={48}
            role="status"
            aria-label={t('investmentProducts:openingPosition.loading')}
          />
        )
      ) : position ? (
        <Box
          sx={{
            ...fadeInSx,
            px: 1.75,
            py: 1.25,
            bgcolor: 'background.default',
            border: 1,
            borderColor: 'divider',
            borderRadius: '10px',
          }}
        >
          <ButtonBase
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded((value) => !value)}
            sx={{ width: '100%', justifyContent: 'flex-start', flexWrap: 'wrap', columnGap: 0.75 }}
          >
            {expanded ? (
              <ArrowDropDownIcon fontSize="small" />
            ) : (
              <ArrowRightIcon fontSize="small" />
            )}
            <Typography component="span" sx={{ fontSize: 14, fontWeight: 600 }}>
              {t('investmentProducts:openingPosition.title')}
            </Typography>
            <Typography
              component="span"
              variant="caption"
              sx={{ color: 'text.secondary', '&::before': { content: '"· "' } }}
            >
              {formatDate(position.asOfDate, locale)}
            </Typography>
          </ButtonBase>
          <Collapse id={detailsId} in={expanded} unmountOnExit>
            <Box
              component="dl"
              sx={{ m: 0, mt: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}
            >
              <Figure
                label={t('investmentProducts:openingPosition.quantity')}
                value={formatQuantity(position.quantity, locale)}
              />
              <Figure
                label={t('investmentProducts:openingPosition.unitPrice')}
                value={formatUnitPrice(position.unitPrice, locale)}
              />
              <Figure
                label={t('investmentProducts:openingPosition.amountContributed')}
                value={formatMoney(position.amountContributed, locale)}
              />
            </Box>
            {editable && (
              <Stack direction="row" sx={{ gap: 1, mt: 1 }}>
                <Button
                  {...NEUTRAL_BUTTON}
                  size="small"
                  aria-label={t('investmentProducts:openingPosition.editAria')}
                  onClick={openDialog}
                >
                  {t('common:actions.edit')}
                </Button>
                <Button
                  size="small"
                  color="error"
                  aria-label={t('investmentProducts:openingPosition.deleteAria')}
                  onClick={() => {
                    setError(null)
                    setConfirmDelete(true)
                  }}
                >
                  {t('common:actions.delete')}
                </Button>
              </Stack>
            )}
          </Collapse>
        </Box>
      ) : (
        <Box sx={fadeInSx}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('investmentProducts:openingPosition.empty')}
          </Typography>
          {editable && (
            <Button size="small" startIcon={<AddIcon />} onClick={openDialog}>
              {t('investmentProducts:openingPosition.addButton')}
            </Button>
          )}
        </Box>
      )}

      <OpeningPositionDialog
        open={dialogOpen}
        position={editingExisting ? (position ?? null) : null}
        saving={saveAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onSave={(request) => void handleSave(request)}
        onClose={() => {
          setDialogOpen(false)
          setError(null)
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={t('investmentProducts:openingPosition.deleteTitle')}
        body={t('investmentProducts:openingPosition.deleteBody', {
          date: position ? formatDate(position.asOfDate, locale) : '',
        })}
        confirmLabel={t('investmentProducts:openingPosition.deleteConfirm')}
        danger
        loading={deleteAction.pending}
        error={error}
        onDismissError={() => setError(null)}
        onConfirm={() => void handleDelete()}
        onCancel={cancelDelete}
      />
    </Box>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography component="dt" sx={OVERLINE_SX}>
        {label}
      </Typography>
      <Typography component="dd" sx={{ m: 0, fontSize: 14, fontWeight: 600, ...WRAP_ANYWHERE }}>
        {value}
      </Typography>
    </Box>
  )
}
