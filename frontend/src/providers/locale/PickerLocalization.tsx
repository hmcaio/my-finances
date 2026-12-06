import type { PropsWithChildren } from 'react'
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns'
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider'
import { enUS as enPickers, ptBR as ptPickers } from '@mui/x-date-pickers/locales'
import { enUS } from 'date-fns/locale/en-US'
import { ptBR } from 'date-fns/locale/pt-BR'
import type { Locale } from './useLocale'

// `adapterLocale` drives date order and month names, `localeText` the pickers' own labels.
const PICKER_LOCALES = {
  en: { dates: enUS, texts: enPickers },
  'pt-BR': { dates: ptBR, texts: ptPickers },
} satisfies Record<Locale, unknown>

/** Gives every MUI X date picker below it the app's language (ADR 0037). */
export function PickerLocalization({ locale, children }: PropsWithChildren<{ locale: Locale }>) {
  const { dates, texts } = PICKER_LOCALES[locale]
  return (
    <LocalizationProvider
      dateAdapter={AdapterDateFns}
      adapterLocale={dates}
      localeText={texts.components.MuiLocalizationProvider.defaultProps.localeText}
    >
      {children}
    </LocalizationProvider>
  )
}
