import { useQuery } from '@tanstack/react-query'
import { translateSeedName } from '../../i18n/seedNames'
import type { Translate } from '../../i18n/translate'
import { API_KEY_ROOT, STALE_TIME } from '../core/queryClient'
import { useNameOrder } from '../core/useNameOrder'
import { getPaymentMethods, type PaymentMethod } from './paymentMethods'

export const paymentMethodKeys = {
  all: [API_KEY_ROOT, 'payment-methods'] as const,
  list: () => [...paymentMethodKeys.all, 'list'] as const,
}

const paymentMethodLabel = (method: PaymentMethod, t: Translate) =>
  translateSeedName('paymentMethods', method.name, t)

/** Every payment method, by name. */
export function usePaymentMethods() {
  return useQuery({
    queryKey: paymentMethodKeys.list(),
    queryFn: getPaymentMethods,
    staleTime: STALE_TIME.reference,
    select: useNameOrder(paymentMethodLabel),
  })
}
