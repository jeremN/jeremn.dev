import { test, expect } from '@playwright/test'
import { BASE } from '../site.config.mjs'

test('French entry point, mobile keyboard, language and theme', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
  await page.goto(`${BASE}/`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.locator('.home-hero img')).toBeHidden()
  const menu = page.locator('#menu-open')
  const top = () => page.locator('#main').evaluate((el) => el.getBoundingClientRect().top)
  const closed = await top()
  await menu.press('Enter')
  await expect(page.locator('#navigation')).toBeVisible()
  expect(await top()).toBe(closed)
  await page.locator('#theme-toggle').click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await expect(page.locator('#navigation')).toBeHidden()
  await menu.click()
  await page.locator('.lang').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('mobile menu fills the screen, holds focus and needs the script', async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto(`${BASE}/fr/`)
  await page.evaluate(() => scrollTo(0, 30))
  await page.locator('#menu-open').click()
  const panel = await page.locator('#navigation').boundingBox()
  expect(Math.round(panel!.y + panel!.height)).toBe(700)
  expect([panel!.x, panel!.width]).toEqual([0, await page.evaluate(() => document.body.getBoundingClientRect().width)])
  for (const selector of ['.skip', '#main', 'body > footer'])
    expect(await page.locator(selector).evaluate((el: HTMLElement) => el.inert)).toBe(true)
  await page.keyboard.press('Escape')
  expect(await page.locator('#main').evaluate((el: HTMLElement) => el.inert)).toBe(false)

  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 700 } })
  const plain = await context.newPage()
  await plain.goto(`${BASE}/fr/`)
  await expect(plain.locator('#menu-open')).toBeHidden()
  await expect(plain.locator('#navigation a').first()).toBeVisible()
  expect(await plain.locator('#navigation').evaluate((el) => getComputedStyle(el).position)).toBe('static')
  await context.close()
})

test('a two-line name keeps clear of the role in the mobile career list', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${BASE}/fr/a-propos/`)
  for (const entry of await page.locator('details.career-mobile').all()) {
    await entry.locator('summary').click()
    const name = await entry.locator('strong').boundingBox()
    const role = await entry.locator('.role').boundingBox()
    expect(role!.y).toBeGreaterThanOrEqual(name!.y + name!.height)
  }
})

for (const width of [390, 834, 1280]) {
  test(`blog progressively reveals unique posts and preserves history at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(`${BASE}/fr/blog/`)
    const cards = page.locator('#posts > a:visible')
    if (width === 390) {
      await expect(cards).toHaveCount(4)
      await page.locator('.load').scrollIntoViewIfNeeded()
    }
    await expect(cards).toHaveCount(8)
    await page.locator('.load button').click()
    await expect(cards).toHaveCount(12)
    expect(
      await page.locator('a.post').evaluateAll((els) => new Set(els.map((e) => e.getAttribute('href'))).size),
    ).toBe(13)
    await cards.last().click()
    await expect(page.locator('article.prose')).toBeVisible()
    await page.goBack()
    await expect(cards).toHaveCount(12)
    await expect(cards.last()).toBeInViewport()
  })
}

test('article diagram, anchors and sticky section marker', async ({ page }) => {
  await page.goto(`${BASE}/fr/blog/des-logs-aux-evals/`)
  await expect(page.locator('.workflow li')).toHaveCount(3)
  const target = page.locator('.toc a').nth(2)
  await target.click()
  await expect(target).toHaveAttribute('aria-current', 'location')
  await expect(page.locator('article h2').nth(2)).toBeInViewport()
})
