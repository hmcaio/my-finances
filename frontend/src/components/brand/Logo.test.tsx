import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Logo } from './Logo'

const TILE = 'rect[fill="#0F766E"]'

/** The three arcs of the ring: the only stroked circles. */
function ringColours(container: HTMLElement) {
  return Array.from(container.querySelectorAll('circle')).map((c) => c.getAttribute('stroke'))
}

describe('Logo', () => {
  it('is an image named "My Finances" by default', () => {
    render(<Logo />)

    expect(screen.getByRole('img', { name: 'My Finances' })).toBeInTheDocument()
  })

  it('is hidden from assistive technology when decorative', () => {
    const { container } = render(<Logo decorative />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).not.toHaveAttribute('aria-label')
  })

  it('draws the ring white, soft white and gold on the teal tile', () => {
    const { container } = render(<Logo />)

    expect(container.querySelector(TILE)).toBeInTheDocument()
    expect(ringColours(container)).toEqual(['#FFFFFF', '#FFFFFF', '#FBBF24'])
  })

  it('draws no tile in the mono variant, and the ring in the current colour', () => {
    const { container } = render(<Logo variant="mono" />)

    expect(container.querySelector(TILE)).not.toBeInTheDocument()
    expect(ringColours(container)).toEqual(['currentColor', 'currentColor', 'currentColor'])
  })

  it('is 32px unless sized', () => {
    const { container, rerender } = render(<Logo />)
    expect(container.querySelector('svg')).toHaveAttribute('width', '32')

    rerender(<Logo size={44} />)

    expect(container.querySelector('svg')).toHaveAttribute('width', '44')
    expect(container.querySelector('svg')).toHaveAttribute('height', '44')
  })

  it('gives each instance its own mask, so two on a page do not share one', () => {
    const { container } = render(
      <>
        <Logo />
        <Logo />
      </>,
    )

    const masks = Array.from(container.querySelectorAll('mask')).map((mask) => mask.id)
    expect(new Set(masks).size).toBe(2)
    const references = Array.from(container.querySelectorAll('g')).map((g) =>
      g.getAttribute('mask'),
    )
    expect(references).toEqual(masks.map((id) => `url(#${id})`))
  })
})
