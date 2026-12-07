import { useMemo, type Ref } from 'react'
import { Autocomplete, Box, TextField, Typography, type SxProps, type Theme } from '@mui/material'
import {
  suggestDescriptions,
  type DescriptionSuggestion,
  type SuggestOptions,
} from '../../utils/descriptionSuggestions'

interface DescriptionAutocompleteProps<
  R extends { description: string },
> extends SuggestOptions<R> {
  label: string
  /** The form's description: the field's text. */
  value: string
  /** Typing (and a pick) changes the text. */
  onChange: (description: string) => void
  /** The endpoint's rows, newest first; `undefined` while loading or after a failure. */
  rows: readonly R[] | undefined
  /** The second line of a row: what a pick will do. Empty shows no second line. */
  secondaryText: (row: R) => string
  /** An explicit pick of a row, the only thing that fills other fields. */
  onPick: (suggestion: DescriptionSuggestion<R>) => void
  required?: boolean
  autoFocus?: boolean
  inputRef?: Ref<HTMLInputElement>
  sx?: SxProps<Theme>
}

/**
 * The description field of the transaction, plain transfer and recurring template forms (F042):
 * a free text field whose list suggests descriptions already used, from the first character typed
 * (never on focus alone). Typed text is kept as is; only picking a row calls `onPick`. Without
 * rows (loading, failed) it behaves as a plain text field, with no banner.
 */
export function DescriptionAutocomplete<R extends { description: string }>({
  label,
  value,
  onChange,
  rows,
  isValid,
  isPreferred,
  secondaryText,
  onPick,
  required,
  autoFocus,
  inputRef,
  sx,
}: DescriptionAutocompleteProps<R>) {
  const suggestions = useMemo(
    () => suggestDescriptions(rows ?? [], value, { isValid, isPreferred }),
    [rows, value, isValid, isPreferred],
  )

  return (
    <Autocomplete<DescriptionSuggestion<R>, false, true, true>
      freeSolo
      disableClearable
      // Always null, so picking the same row again is a change and fills again.
      value={null as unknown as DescriptionSuggestion<R>}
      inputValue={value}
      onInputChange={(_, text) => onChange(text)}
      onChange={(_, option, reason) => {
        if (reason === 'selectOption' && typeof option !== 'string') onPick(option)
      }}
      options={suggestions}
      filterOptions={(options, state) => (state.inputValue.trim() === '' ? [] : options)}
      getOptionLabel={(option) => (typeof option === 'string' ? option : option.description)}
      renderOption={({ key, ...props }, option) => {
        const secondary = secondaryText(option.row)
        return (
          <Box component="li" key={key} {...props}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {option.description}
              </Typography>
              {secondary && (
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {secondary}
                </Typography>
              )}
            </Box>
          </Box>
        )
      }}
      sx={sx}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          size="small"
          required={required}
          autoFocus={autoFocus}
          inputRef={inputRef}
          slotProps={{
            ...params.slotProps,
            htmlInput: { ...params.slotProps.htmlInput, maxLength: 150 },
          }}
        />
      )}
    />
  )
}
