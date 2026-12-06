import { fireEvent, screen, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'

// Queries and edits for the date and month pickers (`components/inputs/DateField`, `MonthPicker`).
// A picker field is a labelled `group` of one spinbutton per date part, plus a hidden input holding
// the text as shown (in the locale's order). `getByLabelText` matches both, so use these instead.

type Scope = Pick<typeof screen, 'getByRole'>

export function pickerField(name: string | RegExp, scope: Scope = screen): HTMLElement {
  return scope.getByRole('group', { name })
}

export function pickerInput(name: string | RegExp, scope: Scope = screen): HTMLInputElement {
  return pickerField(name, scope).querySelector('input')!
}

/** What the field shows in English: `YYYY-MM-DD` as `03/16/2026`, `YYYY-MM` as `March 2026`. */
export function shownAs(iso: string): string {
  const [year, month, day] = iso.split('-')
  if (day !== undefined) return `${month}/${day}/${year}`
  const name = new Intl.DateTimeFormat('en', { month: 'long' }).format(
    new Date(2000, Number(month) - 1, 1),
  )
  return `${name} ${year}`
}

/** Sets the whole field at once, as autofill does; `''` clears it. English locale only. */
export function setPicker(name: string | RegExp, iso: string, scope: Scope = screen): void {
  fireEvent.change(pickerInput(name, scope), { target: { value: iso ? shownAs(iso) : '' } })
}

/** Types the date digit by digit, as a keyboard user does. English locale only. */
export async function typePicker(
  user: ReturnType<typeof userEvent.setup>,
  name: string | RegExp,
  iso: string,
  scope: Scope = screen,
): Promise<void> {
  const [year, month, day = ''] = iso.split('-')
  await user.click(within(pickerField(name, scope)).getAllByRole('spinbutton')[0])
  await user.keyboard(`${month}${day}${year}`)
}
