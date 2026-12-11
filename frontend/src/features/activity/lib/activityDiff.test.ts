import { describe, expect, it } from 'vitest'
import type { AuditEntityType } from '../../../api/auditLog/auditLog'
import i18n from '../../../i18n/i18n'
import { formatDiffValue, listedFields } from './activityDiff'

const en = i18n.getFixedT('en', 'activity')
const ptBr = i18n.getFixedT('pt-BR', 'activity')

describe('formatDiffValue', () => {
  it('renders null and undefined as a dash', () => {
    expect(formatDiffValue(null, 'en', en)).toBe('—')
    expect(formatDiffValue(undefined, 'en', en)).toBe('—')
  })

  it('renders booleans as translated Yes/No', () => {
    expect(formatDiffValue(true, 'en', en)).toBe('Yes')
    expect(formatDiffValue(false, 'en', en)).toBe('No')
    expect(formatDiffValue(true, 'pt-BR', ptBr)).toBe('Sim')
    expect(formatDiffValue(false, 'pt-BR', ptBr)).toBe('Não')
  })

  it('renders integers bare and other numbers with two decimals in the locale', () => {
    expect(formatDiffValue(1234, 'en', en)).toBe('1234')
    expect(formatDiffValue(1234.5, 'en', en)).toBe('1,234.50')
    expect(formatDiffValue(1234.5, 'pt-BR', ptBr)).toBe('1.234,50')
  })

  it('renders a resolved reference as its label and falls back to the id without one', () => {
    expect(formatDiffValue({ id: 'abc', label: 'Nubank' }, 'en', en)).toBe('Nubank')
    expect(formatDiffValue({ id: 'abc', label: null }, 'en', en)).toBe('abc')
    expect(formatDiffValue({ id: 'abc', label: '' }, 'en', en)).toBe('abc')
  })

  it('renders any other object as JSON, including one whose id is not a string', () => {
    expect(formatDiffValue({ a: 1 }, 'en', en)).toBe('{"a":1}')
    expect(formatDiffValue({ id: 5, label: 'x' }, 'en', en)).toBe('{"id":5,"label":"x"}')
    expect(formatDiffValue([1, 2], 'en', en)).toBe('[1,2]')
  })

  it('renders strings as-is', () => {
    expect(formatDiffValue('2026-03-01', 'en', en)).toBe('2026-03-01')
  })
})

describe('formatDiffValue with a known field', () => {
  const show = (entityType: AuditEntityType, field: string, value: unknown) => [
    formatDiffValue(value, 'en', en, { entityType, field }),
    formatDiffValue(value, 'pt-BR', ptBr, { entityType, field }),
  ]

  it.each([
    ['GOAL', 'targetAmount', 90000000, '90,000,000.00', '90.000.000,00'],
    ['GOAL', 'plannedMonthlyContribution', 0, '0.00', '0,00'],
    ['BUDGET', 'monthlyCap', 750, '750.00', '750,00'],
    ['TRANSACTION', 'amount', 1234, '1,234.00', '1.234,00'],
    ['TRANSFER', 'amount', 1234, '1,234.00', '1.234,00'],
    ['TRANSFER', 'taxes', 5, '5.00', '5,00'],
    ['ACCOUNT', 'openingBalance', -1500, '-1,500.00', '-1.500,00'],
    ['RECURRING_TEMPLATE', 'amount', 2000, '2,000.00', '2.000,00'],
    ['INVESTMENT_SNAPSHOT', 'balance', 10000, '10,000.00', '10.000,00'],
  ] as const)('shows %s %s as money', (entityType, field, value, inEn, inPtBr) => {
    expect(show(entityType, field, value)).toEqual([inEn, inPtBr])
  })

  it.each([
    ['TRANSACTION', 'pricePerLiter', 5.799, '5.799', '5,799'],
    ['TRANSACTION', 'liters', 40.125, '40.125', '40,125'],
    ['TRANSACTION', 'kmSinceLastFill', 412, '412.0', '412,0'],
    ['TRANSACTION', 'odometer', 45210.5, '45,210.5', '45.210,5'],
    ['INVESTMENT_OPENING_POSITION', 'quantity', 0.12345678, '0.12345678', '0,12345678'],
    ['INVESTMENT_OPENING_POSITION', 'unitPrice', 1234.00012345, '1,234.00012345', '1.234,00012345'],
    ['RECURRING_TEMPLATE', 'dayOfMonth', 5, '5', '5'],
    ['RECURRING_TEMPLATE', 'count', 1200, '1,200', '1.200'],
    ['GOAL', 'returnPessimistic', -2.5, '-2.50', '-2,50'],
    ['GOAL', 'returnBase', 6, '6', '6'],
    ['GOAL', 'returnOptimistic', 10.25, '10.25', '10,25'],
  ] as const)('keeps the precision of %s %s', (entityType, field, value, inEn, inPtBr) => {
    expect(show(entityType, field, value)).toEqual([inEn, inPtBr])
  })

  it.each([
    ['TRANSACTION', 'date'],
    ['TRANSFER', 'date'],
    ['INVESTMENT_SNAPSHOT', 'date'],
    ['ACCOUNT', 'closedDate'],
    ['ACCOUNT', 'openingBalanceDate'],
    ['INVESTMENT_HOLDING', 'closedDate'],
    ['INVESTMENT_OPENING_POSITION', 'asOfDate'],
    ['GOAL', 'targetDate'],
    ['RECURRING_TEMPLATE', 'firstDate'],
    ['RECURRING_TEMPLATE', 'lastDate'],
  ] as const)('shows %s %s as a date, on its own day', (entityType, field) => {
    // The suite's zone is west of UTC, where a date read as UTC midnight shows the day before.
    expect(show(entityType, field, '2026-03-01')).toEqual(['March 1, 2026', '1 de março de 2026'])
  })

  it.each([
    ['BUDGET', 'effectiveFrom'],
    ['RECURRING_TEMPLATE', 'effectiveFrom'],
    ['RECURRING_TEMPLATE', 'lastGeneratedFor'],
    ['ALLOCATION_PLAN', 'effectiveFrom'],
  ] as const)('shows %s %s as a month', (entityType, field) => {
    expect(show(entityType, field, '2026-03')).toEqual(['March 2026', 'março de 2026'])
  })

  it.each([
    ['TRANSACTION', 'type', 'EXPENSE', 'Expense', 'Despesa'],
    ['CATEGORY', 'type', 'INCOME', 'Income', 'Receita'],
    ['ACCOUNT', 'type', 'CASH_WALLET', 'Cash Wallet', 'Carteira'],
    ['GOAL', 'status', 'ACTIVE', 'Active', 'Ativa'],
    ['TRANSACTION', 'fuelType', 'ETANOL_ADITIVADO', 'Additized ethanol', 'Etanol aditivado'],
  ] as const)('translates %s %s', (entityType, field, value, inEn, inPtBr) => {
    expect(show(entityType, field, value)).toEqual([inEn, inPtBr])
  })

  it.each([
    ['TRANSACTION', 'categoryId', 'Groceries', 'Groceries', 'Mercado'],
    ['TRANSACTION', 'paymentMethodId', 'Cash', 'Cash', 'Dinheiro'],
    ['ACCOUNT', 'institutionId', 'No institution', 'No institution', 'Nenhuma instituição'],
    ['INVESTMENT_PRODUCT', 'investmentCategoryId', 'Fixed Income', 'Fixed Income', 'Renda Fixa'],
    [
      'INVESTMENT_PRODUCT',
      'investmentSubcategoryId',
      'Fixed Income Funds',
      'Fixed Income Funds',
      'Fundos de Renda Fixa',
    ],
    ['INVESTMENT_PRODUCT', 'segmentId', 'Residencial', 'Residential', 'Residencial'],
    // Accounts have no seeded names, so a user's "Cash" account stays "Cash".
    ['TRANSACTION', 'accountId', 'Cash', 'Cash', 'Cash'],
  ] as const)('translates a seeded name behind %s %s', (entityType, field, label, inEn, inPtBr) => {
    expect(show(entityType, field, { id: 'abc', label })).toEqual([inEn, inPtBr])
  })

  it('shows the references inside a list by their label alone', () => {
    const product = { id: 'p-1', label: 'KNRI11' }

    expect(show('GOAL', 'allocations', [{ percentage: 50, productId: product }])).toEqual([
      'Product: KNRI11 · Percentage: 50%',
      'Produto: KNRI11 · Percentual: 50%',
    ])
    expect(
      show('ALLOCATION_PLAN', 'entries', [{ targetPercentage: 40, investmentProductId: product }]),
    ).toEqual([
      'Product: KNRI11 · Target percentage: 40%',
      'Produto: KNRI11 · Percentual-alvo: 40%',
    ])
    expect(show('TRANSFER', 'tradeConfirmationLines', [{ productId: product }])).toEqual([
      'Product: KNRI11',
      'Produto: KNRI11',
    ])
  })

  it.each([
    ['TRANSACTION', 'description', 'EXPENSE'],
    ['TRANSACTION', 'additionalNotes', '2026-03-01'],
    ['GOAL', 'notes', 'ACTIVE'],
    ['GOAL', 'name', '2026-03'],
    ['CATEGORY', 'name', 'Groceries'],
    ['INVESTMENT_PRODUCT', 'ticker', 'BUY'],
  ] as const)('leaves the typed text of %s %s alone', (entityType, field, value) => {
    expect(show(entityType, field, value)).toEqual([value, value])
  })

  it('shows trade confirmation lines one per line, each value in its own format', () => {
    const line = {
      closeHolding: false,
      quantity: 0.125,
      unitPrice: 1000.5,
      side: 'BUY',
      productId: 'p-1',
      resultingBalance: null,
    }
    const sold = { ...line, side: 'SELL', closeHolding: true, resultingBalance: 0 }

    expect(show('TRANSFER', 'tradeConfirmationLines', [line, sold])).toEqual([
      'Product: p-1 · Side: Buy · Quantity: 0.125 · Unit price: 1,000.50 · Close holding: No\n' +
        'Product: p-1 · Side: Sell · Quantity: 0.125 · Unit price: 1,000.50 · Resulting balance: 0.00 · Close holding: Yes',
      'Produto: p-1 · Lado: Compra · Quantidade: 0,125 · Preço unitário: 1.000,50 · Encerrar posição: Não\n' +
        'Produto: p-1 · Lado: Venda · Quantidade: 0,125 · Preço unitário: 1.000,50 · Saldo resultante: 0,00 · Encerrar posição: Sim',
    ])
  })

  it('shows goal allocations and plan entries as percentages', () => {
    expect(show('GOAL', 'allocations', [{ percentage: 50, productId: 'p-1' }])).toEqual([
      'Product: p-1 · Percentage: 50%',
      'Produto: p-1 · Percentual: 50%',
    ])
    expect(
      show('ALLOCATION_PLAN', 'entries', [{ targetPercentage: 33.5, investmentProductId: 'p-1' }]),
    ).toEqual([
      'Product: p-1 · Target percentage: 33.50%',
      'Produto: p-1 · Percentual-alvo: 33,50%',
    ])
    expect(show('GOAL', 'allocations', [])).toEqual(['—', '—'])
  })

  it('falls back for an unknown field or a value of another shape', () => {
    expect(show('GOAL', 'somethingNew', 1234)).toEqual(['1234', '1234'])
    expect(show('GOAL', 'status', 'PAUSED')).toEqual(['PAUSED', 'PAUSED'])
    expect(show('GOAL', 'targetDate', 'someday')).toEqual(['someday', 'someday'])
    expect(show('GOAL', 'targetAmount', null)).toEqual(['—', '—'])
  })
})

describe('listedFields', () => {
  it("leaves out the id of the entry's own budget or allocation plan", () => {
    expect(listedFields({ budgetId: {}, monthlyCap: {} })).toEqual(['monthlyCap'])
    expect(listedFields({ planId: {}, entries: {} })).toEqual(['entries'])
  })
})
