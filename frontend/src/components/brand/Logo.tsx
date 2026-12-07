import { useId } from 'react'

export const APP_NAME = 'My Finances'

interface LogoProps {
  /** Width and height in px. */
  size?: number
  /** `mono`: no tile, the ring in `currentColor`. */
  variant?: 'tile' | 'mono'
  /** Set where the name is already written beside it. */
  decorative?: boolean
}

/** The three arcs, as `stroke-dasharray` shares of the ring (50 / 30 / 20). */
const SLICES = [
  { dash: '50 50', colour: '#FFFFFF', opacity: undefined },
  { dash: '0 50 30 20', colour: '#FFFFFF', opacity: 0.55 },
  { dash: '0 80 20 0', colour: '#FBBF24', opacity: undefined },
]

/**
 * The allocation ring (F044). The geometry is fixed by
 * docs/features/F044-brand-and-app-shell/logo/logo.svg; `public/favicon.svg` is a copy of that file.
 */
export function Logo({ size = 32, variant = 'tile', decorative = false }: LogoProps) {
  const maskId = `logo-cuts-${useId()}`
  const mono = variant === 'mono'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      focusable="false"
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': APP_NAME })}
    >
      {!mono && <rect width="48" height="48" rx="12" fill="#0F766E" />}
      {/* The straight cuts at 12, 6 and about 2 o'clock. */}
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
        <rect width="48" height="48" fill="#fff" />
        <rect x="22.9" y="0" width="2.2" height="48" fill="#000" />
        <rect x="22.9" y="0" width="2.2" height="24" fill="#000" transform="rotate(288 24 24)" />
      </mask>
      <g mask={`url(#${maskId})`}>
        {SLICES.map(({ dash, colour, opacity }) => (
          <circle
            key={dash}
            cx="24"
            cy="24"
            r="12.5"
            fill="none"
            stroke={mono ? 'currentColor' : colour}
            strokeOpacity={opacity}
            strokeWidth="6"
            pathLength="100"
            strokeDasharray={dash}
            transform="rotate(-90 24 24)"
          />
        ))}
      </g>
    </svg>
  )
}
