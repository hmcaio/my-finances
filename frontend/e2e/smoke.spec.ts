import { expect, test } from './support'

// Runs once per viewport project (mobile / tablet / desktop). Unmocked `/api` calls fail the test
// through the shared `test` fixture.
test.describe('smoke', () => {
  test('landing route renders the layout without console errors', async ({ page }, testInfo) => {
    const problems: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`console.error: ${message.text()}`)
    })
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))

    await page.goto('/')

    await expect(page.getByRole('link', { name: 'My Finances' })).toBeVisible()
    if (testInfo.project.name === 'desktop') {
      await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible()
    }
    // On a phone the toggle is inside the More sheet.
    if (testInfo.project.name !== 'mobile') {
      await expect(page.getByRole('button', { name: 'Toggle dark mode' })).toBeVisible()
    }
    // The dashboard fires its widget requests; wait for them to settle before judging the page.
    await page.waitForLoadState('networkidle')

    expect(problems).toEqual([])
  })
})
