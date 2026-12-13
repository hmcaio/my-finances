import { useState } from 'react'
import type { InvestmentHolding } from '../../../../api/investments/products/investmentHoldings'
import type { InvestmentProduct } from '../../../../api/investments/products/investmentProducts'
import type { TransferFormPreset } from '../../../transfers/components/TransferForm'

/**
 * State of the Buy/Sell dialog of a holding: `preset` is the transfer form's preset
 * (`null` while closed) and `formKey` changes per `open`, so the form remounts fresh for each
 * Buy/Sell click. `open` does nothing until the product is loaded.
 */
export function useTradeDialog({
  product,
  setError,
}: {
  product: InvestmentProduct | undefined
  setError: (message: string | null) => void
}) {
  const [preset, setPreset] = useState<TransferFormPreset | null>(null)
  const [formKey, setFormKey] = useState(0)

  function open(holding: InvestmentHolding, direction: 'buy' | 'sell') {
    if (!product) return
    setError(null)
    setFormKey((n) => n + 1)
    setPreset({
      direction,
      investmentAccountId: holding.accountId,
      productId: product.id,
      productName: product.name,
    })
  }

  return { preset, formKey, open, close: () => setPreset(null) }
}

export type TradeDialogState = ReturnType<typeof useTradeDialog>
