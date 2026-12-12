import type { ReactNode } from 'react'
import { Box, Stack, Typography } from '@mui/material'

/** The fixed viewBox shared by the line charts; the svg itself scales fluidly. */
export const CHART_WIDTH = 640
export const CHART_HEIGHT = 260
/** A container-fitted chart is about this tall per unit of width, from `CHART_HEIGHT` up to the max. */
export const HEIGHT_RATIO = 0.35
export const MAX_CHART_HEIGHT = 400

/** The CSS twin of `fitChartSize`'s height: a box this size holds a fitted chart's space. */
const FIT_FRAME_SX = {
  aspectRatio: `1 / ${HEIGHT_RATIO}`,
  minHeight: CHART_HEIGHT,
  maxHeight: MAX_CHART_HEIGHT,
} as const

interface ChartSvgProps {
  /** Accessible name of the chart. */
  label: string
  children: ReactNode
  /**
   * A chart that measures its container (`useElementWidth`) passes its own viewBox size and fills
   * the width: it is drawn 1:1, so text and strokes keep their size at any width. Without these the
   * frame is the fixed `CHART_WIDTH` x `CHART_HEIGHT`, scaled down to fit and capped at that width.
   * Set `fillWidth` before the width is known too: CSS then holds the final height from the first
   * render, so nothing below moves (and a scroll position restored on Back stays put).
   */
  width?: number
  height?: number
  fillWidth?: boolean
}

/** The fluid, accessible `<svg>` frame of the hand-drawn line charts. */
export function ChartSvg({
  label,
  children,
  width = CHART_WIDTH,
  height = CHART_HEIGHT,
  fillWidth = false,
}: ChartSvgProps) {
  return (
    <Box
      component="svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      sx={{
        width: '100%',
        maxWidth: fillWidth ? 'none' : CHART_WIDTH,
        height: 'auto',
        display: 'block',
        ...(fillWidth && {
          ...FIT_FRAME_SX,
          // The drawing shifts inside that box once measured: scrolling must not follow it.
          overflowAnchor: 'none',
        }),
      }}
    >
      {children}
    </Box>
  )
}

/**
 * A message in the space a `fillWidth` chart takes, for a chart with nothing to draw: the content
 * below stays where it is when the data comes and goes.
 */
export function EmptyChartFrame({ children }: { children: ReactNode }) {
  return (
    // An explicit width: with `width: auto`, the min-height would stretch the box to 260 / 0.35 px
    // across (the ratio), past a phone's edge.
    <Stack sx={{ ...FIT_FRAME_SX, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
      <Typography sx={{ color: 'text.secondary', textAlign: 'center' }}>{children}</Typography>
    </Stack>
  )
}

interface YGridProps {
  ticks: number[]
  y: (value: number) => number
  marginLeft: number
  marginRight: number
  gridColor: string
  axisColor: string
  formatTick: (value: number) => string
  /** The frame's viewBox width; defaults to `CHART_WIDTH`. */
  width?: number
}

/** Horizontal gridlines with a right-aligned value label at the left of each. */
export function YGrid({
  ticks,
  y,
  marginLeft,
  marginRight,
  gridColor,
  axisColor,
  formatTick,
  width = CHART_WIDTH,
}: YGridProps) {
  return (
    <>
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={marginLeft}
            x2={width - marginRight}
            y1={y(tick)}
            y2={y(tick)}
            stroke={gridColor}
          />
          <text
            x={marginLeft - 8}
            y={y(tick)}
            textAnchor="end"
            dominantBaseline="middle"
            fontSize="11"
            fill={axisColor}
          >
            {formatTick(tick)}
          </text>
        </g>
      ))}
    </>
  )
}
