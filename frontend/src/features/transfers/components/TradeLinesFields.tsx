import { useTranslation } from 'react-i18next'
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CloseIcon from '@mui/icons-material/Close'
import type { InvestmentHolding } from '../../../api/investments/products/investmentHoldings'
import type { InvestmentProduct } from '../../../api/investments/products/investmentProducts'
import { SEGMENTED_SX } from '../../../components/display/cardSx'
import { OVERLINE_SX } from '../../../components/display/figureSx'
import { useLocale } from '../../../providers/locale/useLocale'
import type { TradeSide } from '../lib/tradeMath'
import type { FormState, LineState } from '../lib/transferFormState'
import { duplicateResultingBalanceProductIds } from '../lib/transferValidation'
import type { LineActions } from '../hooks/useTransferForm'
import { sortByName } from '../../../utils/sortByName'

interface TradeLinesFieldsProps {
  form: FormState
  /** The holdings of the picked investment account (`undefined` until loaded). */
  holdings: InvestmentHolding[] | undefined
  products: InvestmentProduct[] | undefined
  lineActions: LineActions
}

/**
 * A trade confirmation's product lines, one card each (product, Buy / Sell, quantity, unit price,
 * optional resulting balance, "close this holding" on SELL), and the add-line button.
 */
export function TradeLinesFields({ form, holdings, products, lineActions }: TradeLinesFieldsProps) {
  const { t } = useTranslation(['transfers'])
  const { locale } = useLocale()

  const productName = (id: string) => products?.find((p) => p.id === id)?.name ?? ''
  const sortedHoldings = sortByName(holdings ?? [], (h) => productName(h.productId), locale)
  // A closed holding takes no new line, but stays selectable on the line that already holds it.
  const holdingOptionsFor = (line: LineState) =>
    sortedHoldings.filter((h) => !h.closed || h.productId === line.productId)
  const duplicateResultingBalanceIds = duplicateResultingBalanceProductIds(form.lines)

  const lineCards = form.lines.map((line, index) => {
    const holdingOptions = holdingOptionsFor(line)
    const hasDuplicateResultingBalance =
      line.resultingBalance.trim() !== '' && duplicateResultingBalanceIds.has(line.productId)
    return (
      <Box
        key={line.key}
        role="group"
        aria-label={t('transfers:form.lineAria', { number: index + 1 })}
        sx={{
          p: 1.5,
          mb: 1.25,
          bgcolor: 'background.default',
          border: 1,
          borderColor: 'divider',
          borderRadius: '12px',
        }}
      >
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center', mb: 1.5 }}>
          <Select
            size="small"
            displayEmpty
            required
            value={holdingOptions.some((h) => h.productId === line.productId) ? line.productId : ''}
            onChange={(e) => lineActions.update(line.key, { productId: e.target.value })}
            aria-label={t('transfers:form.productLabel')}
            sx={{ flex: 1, minWidth: 0, bgcolor: 'background.paper' }}
          >
            <MenuItem value="" disabled>
              {`${t('transfers:form.productLabel')} *`}
            </MenuItem>
            {holdingOptions.map((h) => (
              <MenuItem key={h.id} value={h.productId}>
                {productName(h.productId)}
              </MenuItem>
            ))}
          </Select>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={line.side}
            // `null` is the pressed side pressed again: a line always has a side.
            onChange={(_, side: TradeSide | null) => side && lineActions.changeSide(line, side)}
            aria-label={t('transfers:form.sideAria')}
            sx={SEGMENTED_SX}
          >
            <ToggleButton value="BUY">{t('transfers:form.buyOption')}</ToggleButton>
            <ToggleButton value="SELL">{t('transfers:form.sellOption')}</ToggleButton>
          </ToggleButtonGroup>
          {form.lines.length > 1 && (
            <IconButton
              size="small"
              aria-label={t('transfers:form.removeLineAria')}
              onClick={() => lineActions.remove(line.key)}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
        <Box
          sx={{
            display: 'grid',
            gap: 1.5,
            alignItems: 'start',
            gridTemplateColumns: { xs: '1fr 1fr', sm: '1fr 1fr 1fr' },
          }}
        >
          <TextField
            label={t('transfers:form.quantityLabel')}
            type="number"
            size="small"
            required
            value={line.quantity}
            onChange={(e) => lineActions.update(line.key, { quantity: e.target.value })}
            slotProps={{ htmlInput: { step: 'any', min: '0' } }}
          />
          <TextField
            label={t('transfers:form.unitPriceLabel')}
            type="number"
            size="small"
            required
            value={line.unitPrice}
            onChange={(e) => lineActions.update(line.key, { unitPrice: e.target.value })}
            slotProps={{ htmlInput: { step: 'any', min: '0' } }}
          />
          <TextField
            label={t('transfers:form.resultingBalanceLabel')}
            type="number"
            size="small"
            value={line.resultingBalance}
            onChange={(e) => lineActions.update(line.key, { resultingBalance: e.target.value })}
            error={hasDuplicateResultingBalance}
            helperText={
              hasDuplicateResultingBalance
                ? t('transfers:form.resultingBalanceDuplicateHelper')
                : t('transfers:form.resultingBalanceHelper')
            }
            slotProps={{ htmlInput: { step: '0.01', min: '0' } }}
            sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
          />
        </Box>
        {line.side === 'SELL' && (
          <FormControlLabel
            control={
              <Checkbox
                checked={line.closeHolding}
                onChange={(e) => lineActions.update(line.key, { closeHolding: e.target.checked })}
              />
            }
            label={t('transfers:form.closeHoldingLabel')}
          />
        )}
      </Box>
    )
  })

  return (
    <Box sx={{ mt: 2 }} role="group" aria-label={t('transfers:form.tradeLinesGroupAria')}>
      <Typography sx={{ ...OVERLINE_SX, mb: 1 }}>
        {t('transfers:form.productLinesTitle')}
      </Typography>
      {lineCards}
      <Button size="small" startIcon={<AddIcon />} onClick={lineActions.add}>
        {t('transfers:form.addLineButton')}
      </Button>
    </Box>
  )
}
