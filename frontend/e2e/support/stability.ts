import { expect, type Locator } from '@playwright/test'

interface Probe {
  tops: number[]
  watching: boolean
}

/**
 * Samples where `locator` sits in the document (top edge, scroll included) on every frame until
 * `stop()`, which returns the samples. Start it before the action that reloads what is above the
 * element, to see whether the element moved while that loaded. With `below` of another element it
 * samples the distance from that element's top instead, which leaves out whatever moves both.
 */
export async function watchTop(
  locator: Locator,
  relativeTo?: Locator,
): Promise<{ stop: () => Promise<number[]> }> {
  const reference = relativeTo ? await relativeTo.elementHandle() : null
  await locator.evaluate((element, origin) => {
    const probe: Probe = { tops: [], watching: true }
    ;(window as unknown as { __topProbe: Probe }).__topProbe = probe
    const sample = () => {
      const top = element.getBoundingClientRect().top
      // A reference that left the page counts as a jump.
      probe.tops.push(
        !origin
          ? top + window.scrollY
          : origin.isConnected
            ? top - origin.getBoundingClientRect().top
            : Number.NEGATIVE_INFINITY,
      )
      if (probe.watching) requestAnimationFrame(sample)
    }
    sample()
  }, reference)
  return {
    stop: () =>
      locator.evaluate(() => {
        const probe = (window as unknown as { __topProbe: Probe }).__topProbe
        probe.watching = false
        return probe.tops
      }),
  }
}

/** Fails when the element, once at its first sampled position, ever sat higher than that. */
export function expectNeverMovedUp(tops: number[], what: string): void {
  expect(tops.length, `${what}: samples taken`).toBeGreaterThan(10)
  expect(Math.min(...tops), `${what}: highest position against the first`).toBeGreaterThanOrEqual(
    tops[0] - 1,
  )
}
