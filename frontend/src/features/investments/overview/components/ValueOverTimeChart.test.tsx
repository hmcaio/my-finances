import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { ValueOverTimeChart } from './ValueOverTimeChart'
import { LocaleProvider } from '../../../../providers/locale/LocaleProvider'

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []

  private readonly callback: (entries: { contentRect: { width: number } }[]) => void

  constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
    this.callback = callback
    FakeResizeObserver.instances.push(this)
  }

  observe() {}
  disconnect() {}

  resize(width: number) {
    this.callback([{ contentRect: { width } }])
  }
}

const points = Array.from({ length: 12 }, (_, i) => ({
  month: `2026-${String(i + 1).padStart(2, '0')}`,
  value: 100 + i,
  contributedToDate: 100,
}))

function monthLabels() {
  const chart = screen.getByRole('img', { name: 'Value by month' })
  return [...chart.querySelectorAll('text')]
    .map((node) => node.textContent)
    .filter((text) => /^[A-Z][a-z]{2}$/.test(text ?? ''))
}

describe('ValueOverTimeChart', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    FakeResizeObserver.instances = []
  })

  function renderAt(width: number) {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    render(
      <LocaleProvider>
        <ValueOverTimeChart points={points} label="Value by month" />
      </LocaleProvider>,
    )
    act(() => FakeResizeObserver.instances.forEach((observer) => observer.resize(width)))
  }

  it('labels every month where there is room', () => {
    renderAt(720)

    expect(monthLabels()).toHaveLength(12)
  })

  it('labels every other month, ending on the latest, on a phone-wide chart', () => {
    renderAt(310)

    expect(monthLabels()).toEqual(['Feb', 'Apr', 'Jun', 'Aug', 'Oct', 'Dec'])
  })
})
