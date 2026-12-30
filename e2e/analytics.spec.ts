import { expect, test } from '@playwright/test'
import { BASE } from '../site.config.mjs'

const TRACKER = 'script[src="https://cloud.umami.is/script.js"]'

test.describe('analytics', () => {
  for (const path of ['/', '/fr/', '/blog/', '/contact']) {
    test(`${path} loads the tracker once, limited to the production domain`, async ({ page }) => {
      await page.goto(`${BASE}${path}`)
      const tracker = page.locator(TRACKER)
      await expect(tracker).toHaveCount(1)
      // Without this attribute the preview build and the dev server would
      // both count as visits.
      await expect(tracker).toHaveAttribute('data-domains', 'jeremn.dev')
      await expect(tracker).toHaveAttribute('data-website-id', /^[0-9a-f-]{36}$/)
    })
  }

  test('a page kept out of the index is kept out of the count', async ({ page }) => {
    await page.goto(`${BASE}/cv-print`)
    await expect(page.locator(TRACKER)).toHaveCount(0)
  })

  test('the tracked actions carry an event name', async ({ page }) => {
    await page.goto(`${BASE}/about`)
    await expect(page.locator('a[href$="/cv.pdf"]')).toHaveAttribute('data-umami-event', 'cv-download-en')
    // Not the language switch. The tracker holds a same-tab link until its
    // own request ends, and the page view of the other language already
    // records the switch.
    await expect(page.locator('[data-lang-switch]').first()).not.toHaveAttribute('data-umami-event')
    await page.goto(`${BASE}/contact`)
    await expect(page.locator('[data-routes] a[data-cta]')).toHaveAttribute('data-umami-event', 'contact-email')
  })
})
