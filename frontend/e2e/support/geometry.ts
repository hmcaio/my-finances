import { expect, type Locator, type Page } from '@playwright/test'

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
 * Fails unless the dialog's error alert is visible, wholly inside both the dialog and the viewport,
 * and is the page's only alert (the page banner behind a dialog is hidden, not duplicated).
 */
export async function expectErrorInsideDialog(page: Page, dialog: Locator): Promise<void> {
  const alert = dialog.getByRole('alert')
  await expect(alert).toBeVisible()
  await expect(page.locator('[role="alert"]')).toHaveCount(1)
  const box = (await alert.boundingBox())!
  const dialogBox = (await dialog.boundingBox())!
  const viewport = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(dialogBox.x)
  expect(box.x + box.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width)
  expect(box.y).toBeGreaterThanOrEqual(dialogBox.y)
  expect(box.y + box.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
  await expectNoHorizontalOverflow(page)
}

/**
 * Asserts which of the shell's navigation shapes (ADR 0039) is on screen, and that it is the only
 * one: each carries `data-nav`.
 */
export async function expectNavMode(page: Page, mode: NavMode): Promise<void> {
  await expect(page.locator(`[data-nav="${mode}"]`)).toBeVisible()
  await expect(page.locator('[data-nav]')).toHaveCount(1)
}
