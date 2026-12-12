import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FuelTimeSeriesChart, type FuelSeries } from './FuelTimeSeriesChart'

const axisColor = '#666'
const gridColor = '#ccc'

describe('FuelTimeSeriesChart', () => {
  it('gives two same-date points in one series distinct keys instead of colliding', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const series: FuelSeries[] = [
      {
        label: 'Gasoline',
        color: '#f00',
        points: [
          { date: '2026-01-10', value: 12 },
          { date: '2026-01-10', value: 13 },
        ],
      },
    ]

    const { container } = render(
      <FuelTimeSeriesChart
        series={series}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        formatValue={(v) => v.toFixed(2)}
      />,
    )

    expect(container.querySelectorAll('circle')).toHaveLength(2)
    // The old key (`${s.label}-${p.date}`, no index) collides on two same-date points in one
    // series - React warns "Encountered two children with the same key" at render time.
    expect(consoleError.mock.calls.some((args) => String(args[0]).includes('same key'))).toBe(false)
    consoleError.mockRestore()
  })

  it('tracks the data range instead of forcing a zero baseline when zeroBaseline is false', () => {
    const series: FuelSeries[] = [
      {
        label: 'Km/L',
        color: '#f00',
        points: [
          { date: '2026-01-01', value: 14.8 },
          { date: '2026-01-02', value: 15.2 },
        ],
      },
    ]

    const { container: withZero } = render(
      <FuelTimeSeriesChart
        series={series}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        formatValue={(v) => v.toFixed(2)}
      />,
    )
    const { container: withoutZero } = render(
      <FuelTimeSeriesChart
        series={series}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        zeroBaseline={false}
        formatValue={(v) => v.toFixed(2)}
      />,
    )

    const axisLabels = (c: HTMLElement) =>
      Array.from(c.querySelectorAll('text')).map((t) => t.textContent)
    // Forcing 0 into a 14.8-15.2 range pulls in a 0.00 tick that wouldn't otherwise appear.
    expect(axisLabels(withZero)).toContain('0.00')
    expect(axisLabels(withoutZero)).not.toContain('0.00')
  })

  it('shows the empty message when every series has no points', () => {
    render(
      <FuelTimeSeriesChart
        series={[{ label: 'Gasoline', color: '#f00', points: [] }]}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        emptyMessage="No fills yet."
        formatValue={(v) => v.toFixed(2)}
      />,
    )

    expect(screen.getByText('No fills yet.')).toBeInTheDocument()
  })

  it('holds the space of a chart when empty, so the content below stays put (issue #394)', () => {
    render(
      <FuelTimeSeriesChart
        series={[{ label: 'Gasoline', color: '#f00', points: [] }]}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        emptyMessage="No fills yet."
        formatValue={(v) => v.toFixed(2)}
      />,
    )

    // The frame the drawn chart takes (ChartSvg's fillWidth): between 260 and 400 tall (jsdom does not read its aspect ratio: e2e does).
    expect(screen.getByText('No fills yet.').parentElement).toHaveStyle({
      minHeight: '260px',
      maxHeight: '400px',
    })
  })

  it('formats the date labels and drops those that would overlap in a narrow chart', () => {
    // Two fills a day apart in the middle of the range, in a phone-width chart.
    const series: FuelSeries[] = [
      {
        label: 'Km/L',
        color: '#f00',
        points: ['2026-09-06', '2026-10-04', '2026-10-05', '2026-12-03'].map((date) => ({
          date,
          value: 10,
        })),
      },
    ]

    const { container } = render(
      <FuelTimeSeriesChart
        series={series}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        formatValue={(v) => v.toFixed(2)}
        formatAxisDate={(date) => `day ${date.slice(5)}`}
        availableWidth={316}
      />,
    )

    const labels = Array.from(container.querySelectorAll('text')).filter((t) =>
      t.textContent?.startsWith('day '),
    )
    expect(labels.map((t) => t.textContent)).toEqual(['day 09-06', 'day 10-04', 'day 12-03'])
  })

  it('labels a date with room even where an even spread over the fills would skip it', () => {
    const series: FuelSeries[] = [
      {
        label: 'Km/L',
        color: '#f00',
        points: ['2026-09-06', '2026-10-04', '2026-11-04', '2026-12-03', '2026-12-08'].map(
          (date) => ({ date, value: 10 }),
        ),
      },
    ]

    const { container } = render(
      <FuelTimeSeriesChart
        series={series}
        label="Km per liter"
        axisColor={axisColor}
        gridColor={gridColor}
        formatValue={(v) => v.toFixed(2)}
        formatAxisDate={(date) => `day ${date.slice(5)}`}
        availableWidth={600}
      />,
    )

    const labels = Array.from(container.querySelectorAll('text')).filter((t) =>
      t.textContent?.startsWith('day '),
    )
    expect(labels.map((t) => t.textContent)).toEqual([
      'day 09-06',
      'day 10-04',
      'day 11-04',
      'day 12-08',
    ])
  })
})
