import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MonthNavigator } from '../../components/inputs/MonthNavigator'
import { PeriodControl } from '../../components/inputs/PeriodControl'
import { pickerField, pickerInput } from '../../test/utils/pickers'
import { LocaleProvider } from './LocaleProvider'
import { useLocale } from './useLocale'

function Toggle() {
  const { toggleLocale } = useLocale()
  return <button onClick={toggleLocale}>toggle</button>
}

function sectionNames(field: string) {
  return within(pickerField(field))
    .getAllByRole('spinbutton')
    .map((section) => section.getAttribute('aria-label'))
}

describe('date and month pickers follow the app language', () => {
  it('switches date order, month names and section names live', async () => {
    const user = userEvent.setup({ delay: null })
    render(
      <LocaleProvider>
        <Toggle />
        <PeriodControl
          value={{ scope: 'range', month: '2026-03', from: '2026-03-16', to: '' }}
          onChange={() => {}}
        />
        <MonthNavigator value="2026-03" onChange={() => {}} />
      </LocaleProvider>,
    )

    expect(pickerInput('From')).toHaveValue('03/16/2026')
    expect(pickerInput('Month')).toHaveValue('March 2026')
    expect(sectionNames('From')).toEqual(['Month', 'Day', 'Year'])

    await user.click(screen.getByRole('button', { name: 'toggle' }))

    expect(pickerInput('De')).toHaveValue('16/03/2026')
    expect(pickerInput('Mês')).toHaveValue('março 2026')
    expect(sectionNames('De')).toEqual(['Dia', 'Mês', 'Ano'])
    expect(pickerField('Até')).toHaveTextContent('DD/MM/AAAA')
  })
})
