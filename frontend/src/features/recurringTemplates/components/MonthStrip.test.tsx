import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithQueryClient } from '../../../test/utils/renderWithQueryClient'
import { MonthStrip, type MonthStripTemplate } from './MonthStrip'

const salary: MonthStripTemplate = {
  id: 'rt-salary',
  description: 'Salary',
  dayOfMonth: 1,
  kind: 'income',
}
const rent: MonthStripTemplate = { id: 'rt-rent', description: 'Rent', dayOfMonth: 5, kind: 'bill' }

function renderStrip(templates = [salary, rent], month = '2026-12', today = '2026-12-06') {
  renderWithQueryClient(<MonthStrip month={month} today={today} templates={templates} />)
  const strip = screen.getByRole('img')
  const day = (number: number) => strip.querySelector(`[data-day="${number}"]`) as HTMLElement
  return { strip, day, days: strip.querySelectorAll('[data-day]') }
}

describe('MonthStrip', () => {
  it.each([
    ['2026-12', 31],
    ['2027-02', 28],
    ['2028-02', 29],
    ['2026-11', 30],
  ])('draws one cell per day of %s', (month, length) => {
    expect(renderStrip([], month).days).toHaveLength(length)
  })

  it('marks each template on its day: + for income, a minus for a bill', () => {
    const { day } = renderStrip()

    expect(day(1).querySelector('[data-mark="income"]')).toHaveTextContent('+')
    expect(day(5).querySelector('[data-mark="bill"]')).toHaveTextContent('−')
    expect(day(2).querySelector('[data-mark]')).toBeNull()
  })

  it('gives two templates on one day a mark each', () => {
    const { day } = renderStrip([rent, { ...salary, dayOfMonth: 5 }])

    expect(day(5).querySelectorAll('[data-mark]')).toHaveLength(2)
  })

  it('outlines today only, and nothing when today is outside the month', () => {
    const { strip, day } = renderStrip()

    expect(strip.querySelectorAll('[data-today]')).toHaveLength(1)
    expect(day(6)).toHaveAttribute('data-today')
  })

  it('outlines no day when today is in another month', () => {
    const { strip } = renderStrip([], '2026-11')

    expect(strip.querySelector('[data-today]')).toBeNull()
  })

  it('puts a day the month does not have on its last day', () => {
    const { strip, day } = renderStrip([{ ...rent, dayOfMonth: 31 }], '2027-02', '2027-02-03')

    expect(day(28).querySelector('[data-mark="bill"]')).not.toBeNull()
    expect(strip).toHaveAccessibleName('February: Rent (bill) on day 28. Today is day 3.')
  })

  it('has a text alternative listing the templates in day order and today', () => {
    const { strip } = renderStrip([rent, salary])

    expect(strip).toHaveAccessibleName(
      'December: Salary (income) on day 1; Rent (bill) on day 5. Today is day 6.',
    )
  })

  it('says so when nothing is marked', () => {
    expect(renderStrip([]).strip).toHaveAccessibleName(
      'December: no recurring templates. Today is day 6.',
    )
  })

  it('explains its symbols and has no totals', () => {
    renderStrip()

    for (const label of ['Income', 'Bill', 'Today']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.queryByText(/\bIn\b|\bOut\b|total/i)).not.toBeInTheDocument()
  })
})
