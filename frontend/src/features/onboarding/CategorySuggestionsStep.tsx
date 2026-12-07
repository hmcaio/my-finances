import { useId, useRef, useState } from 'react'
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
  Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import CheckIcon from '@mui/icons-material/Check'
import DeleteIcon from '@mui/icons-material/Delete'
import { CATEGORY_NAME_MAX_LENGTH, type CategoryType } from '../../api/categories/categories'
import { useCreateCategory } from '../../api/categories/categoriesQueries'
import { defaultErrorMessage } from '../../api/core/apiError'
import { translateKey } from '../../i18n/translate'
import { SUGGESTED_CATEGORIES, type SuggestedCategory } from './suggestedCategories'

interface CustomEntry {
  id: number
  name: string
  type: CategoryType
}

interface CategorySuggestionsStepProps {
  /** Called with a message on failure, and with `null` when a new attempt starts. */
  onError: (message: string | null) => void
  /** Called once every desired category has been created (including zero of them). */
  onCompleted: () => void
  /** Onboarding, where this step's title is the page's `h1`; in a dialog it is not. */
  pageHeading?: boolean
}

/** A checkbox drawn as a toggle chip: the whole pill is its label. */
const chipSx = (selected: boolean) =>
  ({
    m: 0,
    minHeight: 38,
    pl: 0.5,
    pr: 1.75,
    border: 1,
    borderRadius: '999px',
    borderColor: selected ? 'primary.main' : 'divider',
    bgcolor: selected ? 'brandSoft' : 'transparent',
    color: selected ? 'primary.main' : 'text.secondary',
    fontWeight: selected ? 600 : 500,
    '&:has(.Mui-focusVisible)': { outline: '2px solid', outlineColor: 'primary.main' },
    '@media (pointer: coarse)': { minHeight: 44 },
  }) as const

function SuggestionGroup({
  label,
  suggestions,
  checked,
  onToggle,
}: {
  label: string
  suggestions: SuggestedCategory[]
  checked: Record<string, boolean>
  onToggle: (translationKey: string) => void
}) {
  const { t } = useTranslation(['onboarding', 'categories', 'common'])
  const labelId = useId()

  return (
    <Box sx={{ mb: 2 }}>
      <Typography
        id={labelId}
        variant="overline"
        component="p"
        color="text.secondary"
        sx={{ fontWeight: 700 }}
      >
        {label}
      </Typography>
      <Stack
        direction="row"
        role="group"
        aria-labelledby={labelId}
        sx={{ flexWrap: 'wrap', gap: 1 }}
      >
        {suggestions.map((suggestion) => {
          const selected = checked[suggestion.translationKey] ?? false
          return (
            <FormControlLabel
              key={suggestion.translationKey}
              sx={chipSx(selected)}
              slotProps={{ typography: { variant: 'body2', sx: { fontWeight: 'inherit' } } }}
              control={
                <Checkbox
                  size="small"
                  color="default"
                  icon={<AddIcon fontSize="small" />}
                  checkedIcon={<CheckIcon fontSize="small" />}
                  sx={{ color: 'inherit', '&.Mui-checked': { color: 'inherit' }, p: 0.75 }}
                  checked={selected}
                  onChange={() => onToggle(suggestion.translationKey)}
                />
              }
              label={translateKey(t, suggestion.translationKey)}
            />
          )
        })}
      </Stack>
    </Box>
  )
}

/**
 * Onboarding's second step (F035/ADR 0028): a localized list of 11 suggested starter categories
 * (`suggestedCategories.ts`), pre-checked toggle chips grouped expense-then-income,
 * plus a repeatable "add your own" row. Finish is always enabled - zero selections is a valid,
 * fully-skippable outcome - and inserts every checked suggestion and every custom entry through
 * the ordinary `POST /api/categories` (F002), exactly like typing them in later would.
 *
 * Each created name is remembered locally (`createdNamesRef`) so that clicking Finish again after
 * a failure (the banner+retry pattern `AccountCreateForm` uses) only retries what didn't make it
 * in yet, rather than re-attempting an already-created name and hitting a 409 on it.
 */
export function CategorySuggestionsStep({
  onError,
  onCompleted,
  pageHeading = false,
}: CategorySuggestionsStepProps) {
  const { t } = useTranslation(['onboarding', 'categories', 'common'])
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(SUGGESTED_CATEGORIES.map((s) => [s.translationKey, true])),
  )
  const [customEntries, setCustomEntries] = useState<CustomEntry[]>([])
  const [customName, setCustomName] = useState('')
  const [customType, setCustomType] = useState<CategoryType>('EXPENSE')
  const [finishing, setFinishing] = useState(false)
  const nextCustomId = useRef(0)
  const createdNamesRef = useRef<Set<string>>(new Set())
  const createMutation = useCreateCategory()

  function toggle(translationKey: string) {
    setChecked((prev) => ({ ...prev, [translationKey]: !prev[translationKey] }))
  }

  function addCustomEntry() {
    const name = customName.trim()
    if (!name) return
    setCustomEntries((prev) => [...prev, { id: nextCustomId.current++, name, type: customType }])
    setCustomName('')
  }

  function removeCustomEntry(id: number) {
    setCustomEntries((prev) => prev.filter((entry) => entry.id !== id))
  }

  async function handleFinish() {
    onError(null)
    setFinishing(true)
    const desired = [
      ...SUGGESTED_CATEGORIES.filter((s) => checked[s.translationKey]).map((s) => ({
        name: translateKey(t, s.translationKey),
        type: s.type,
      })),
      ...customEntries.map((entry) => ({ name: entry.name, type: entry.type })),
    ]
    try {
      for (const entry of desired) {
        if (createdNamesRef.current.has(entry.name)) continue
        await createMutation.mutateAsync({ name: entry.name, type: entry.type })
        createdNamesRef.current.add(entry.name)
      }
      onCompleted()
    } catch (err) {
      onError(defaultErrorMessage(err))
    } finally {
      setFinishing(false)
    }
  }

  const expenseSuggestions = SUGGESTED_CATEGORIES.filter((s) => s.type === 'EXPENSE')
  const incomeSuggestions = SUGGESTED_CATEGORIES.filter((s) => s.type === 'INCOME')
  const count = Object.values(checked).filter(Boolean).length + customEntries.length

  return (
    <Box>
      <Typography
        variant={pageHeading ? 'h4' : 'subtitle1'}
        component={pageHeading ? 'h1' : 'h6'}
        gutterBottom
      >
        {t('onboarding:categoriesHeading')}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        {t('onboarding:categoriesIntro')}
      </Typography>

      <SuggestionGroup
        label={t('categories:typeExpense')}
        suggestions={expenseSuggestions}
        checked={checked}
        onToggle={toggle}
      />
      <SuggestionGroup
        label={t('categories:typeIncome')}
        suggestions={incomeSuggestions}
        checked={checked}
        onToggle={toggle}
      />

      <Typography variant="subtitle2" gutterBottom>
        {t('onboarding:addCustomHeading')}
      </Typography>
      <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'flex-start', mb: 1 }}>
        <TextField
          label={t('common:actions.name')}
          size="small"
          sx={{ flex: '1 1 200px' }}
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          slotProps={{ htmlInput: { maxLength: CATEGORY_NAME_MAX_LENGTH } }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addCustomEntry()
          }}
        />
        <Select
          size="small"
          value={customType}
          onChange={(e) => setCustomType(e.target.value as CategoryType)}
          aria-label={t('onboarding:customCategoryTypeLabel')}
        >
          <MenuItem value="EXPENSE">{t('categories:typeExpense')}</MenuItem>
          <MenuItem value="INCOME">{t('categories:typeIncome')}</MenuItem>
        </Select>
        <Button onClick={addCustomEntry} disabled={!customName.trim()}>
          {t('onboarding:addCustomButton')}
        </Button>
      </Stack>

      {customEntries.length > 0 && (
        <Stack sx={{ mb: 2 }}>
          {customEntries.map((entry) => (
            <Stack
              key={entry.id}
              direction="row"
              sx={{ alignItems: 'center', gap: 1, justifyContent: 'space-between' }}
            >
              <Typography>
                {entry.name} (
                {entry.type === 'EXPENSE'
                  ? t('categories:typeExpense')
                  : t('categories:typeIncome')}
                )
              </Typography>
              <IconButton
                size="small"
                aria-label={t('onboarding:removeCustomCategory', { name: entry.name })}
                onClick={() => removeCustomEntry(entry.id)}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}
        </Stack>
      )}

      <Typography color="text.secondary" sx={{ mb: 2 }}>
        {t('onboarding:editLaterNote')}
      </Typography>

      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <Button variant="contained" disabled={finishing} onClick={() => void handleFinish()}>
          {t('onboarding:finishButton', { count })}
        </Button>
      </Stack>
    </Box>
  )
}
