import { expect, type Page } from '@playwright/test'

export type NavMode = 'sidebar' | 'rail' | 'tabbar'

/** Fails when the page scrolls sideways: the document is wider than the viewport. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: (document.scrollingElement ?? document.documentElement).scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(scrollWidth, 'document scrollWidth vs viewport width').toBeLessThanOrEqual(innerWidth)
}

/**
 * Asserts which of the shell's navigation shapes (ADR 0039) is on screen, and that it is the only
 * one: each carries `data-nav`.
 */
export async function expectNavMode(page: Page, mode: NavMode): Promise<void> {
  await expect(page.locator(`[data-nav="${mode}"]`)).toBeVisible()
  await expect(page.locator('[data-nav]')).toHaveCount(1)
}
