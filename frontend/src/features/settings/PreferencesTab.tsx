import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Typography,
} from '@mui/material'
import { version } from '../../../package.json'
import { PageSection } from '../../components/layout/PageSection'
import { useColorMode } from '../../providers/colorMode/useColorMode'
import { useLocale } from '../../providers/locale/useLocale'

/**
 * The footer's two settings, where a new user looks for them, plus the version a bug report needs
 * (the one every release shares, ADR 0007). Nothing else is stored.
 */
export function PreferencesTab() {
  const { t } = useTranslation()
  const { locale, toggleLocale } = useLocale()
  const { mode, toggleMode } = useColorMode()
  const languageId = useId()
  const modeId = useId()

  return (
    <PageSection sx={{ maxWidth: 480 }}>
      {/* Each has two values, so a change is the toggle. */}
      <FormControl sx={{ display: 'block', mb: 3 }}>
        <FormLabel id={languageId}>{t('settings.preferences.language')}</FormLabel>
        <RadioGroup aria-labelledby={languageId} value={locale} onChange={toggleLocale}>
          {/* Each language is named in itself, whatever the UI language is. */}
          <FormControlLabel
            value="en"
            control={<Radio />}
            label={<span lang="en">{t('language.english')}</span>}
          />
          <FormControlLabel
            value="pt-BR"
            control={<Radio />}
            label={<span lang="pt-BR">{t('language.portuguese')}</span>}
          />
        </RadioGroup>
      </FormControl>
      <FormControl sx={{ display: 'block' }}>
        <FormLabel id={modeId}>{t('settings.preferences.colorMode')}</FormLabel>
        <RadioGroup aria-labelledby={modeId} value={mode} onChange={toggleMode}>
          <FormControlLabel
            value="light"
            control={<Radio />}
            label={t('settings.preferences.light')}
          />
          <FormControlLabel
            value="dark"
            control={<Radio />}
            label={t('settings.preferences.dark')}
          />
        </RadioGroup>
      </FormControl>
      <Typography variant="body2" sx={{ mt: 3, color: 'text.secondary' }}>
        {t('settings.preferences.version', { version })}
      </Typography>
    </PageSection>
  )
}
