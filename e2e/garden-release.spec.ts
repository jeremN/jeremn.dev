import { test, expect } from '@playwright/test'
import { BASE } from '../site.config.mjs'

const routes = [
  ['/fr/', '/en/', 'Accueil', 'Home'],
  ['/fr/a-propos/', '/about/', 'À propos', 'About'],
  ['/fr/blog/', '/blog/', 'Blog', 'Blog'],
  ['/fr/contact/', '/contact/', 'Contact', 'Contact'],
  ['/fr/mentions-legales/', '/privacy/', '', ''],
  ['/fr/blog/des-logs-aux-evals/', '/blog/from-logs-to-evals/', 'Blog', 'Blog'],
]

for (const pair of routes) {
  test(`navigation and SEO: ${pair[0]}`, async ({ page }) => {
    for (const i of [0, 1]) {
      const response = await page.goto(BASE + pair[i])
      expect(response?.status()).toBe(200)
      await expect(page.locator('main h1')).toHaveCount(1)
      await expect(page.locator('html')).toHaveAttribute('lang', i ? 'en' : 'fr')
      const active = page.locator('#site-header nav [aria-current="page"]')
      if (pair[i + 2]) await expect(active).toHaveText([pair[i + 2]])
      else await expect(active).toHaveCount(0)
      await expect(page.locator('a[href*="/projets"], a[href*="/projects"]')).toHaveCount(0)
      const twin = await page.locator('.lang').getAttribute('href')
      expect(twin?.replace(/\/?$/, '/')).toBe(BASE + pair[1 - i])
      if (!BASE) {
        expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(
          'https://jeremn.dev' + pair[i],
        )
        await expect(page.locator('link[hreflang]')).toHaveCount(3)
      }
    }
  })
}

for (const width of [320, 390, 720, 834, 1024, 1280]) {
  test(`stable headline, buttons and article previews at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(BASE + '/fr/')
    await page.evaluate(() => document.fonts.ready)
    const result = await page.evaluate(() => {
      const h = document.querySelector('h1')!
      return [
        document.body.scrollWidth <= innerWidth,
        Math.round(h.offsetHeight / parseFloat(getComputedStyle(h).lineHeight)),
        ...Array.from(document.querySelectorAll<HTMLElement>('.button-primary')).map(
          (b) => b.scrollWidth <= b.clientWidth && b.offsetHeight < 54,
        ),
      ]
    })
    expect(result).toEqual([true, 3, true, true])
    if (width >= 720) {
      const img = page.locator('.post.home img').first()
      await img.scrollIntoViewIfNeeded()
      const before = await img.boundingBox()
      await img.hover()
      expect(await img.boundingBox()).toEqual(before)
    }
  })
}

test('mobile TOC focuses the chosen heading, with no keyboard animation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 })
  await page.goto(BASE + '/fr/blog/des-logs-aux-evals/')
  await page.locator('.toc-small summary').press('Enter')
  expect(await page.locator('.toc-small').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(
    0,
  )
  await page.locator('.toc-small a').nth(2).press('Enter')
  await expect(page.locator('article h2').nth(2)).toBeFocused()
  await expect(page.locator('article h2').nth(2)).toBeInViewport()
})

test('reduced motion is respected by the menu and FAQ', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 820 })
  await page.goto(BASE + '/fr/a-propos/')
  for (const selector of ['#menu-open', '#menu-open', '.faq summary']) {
    await page.locator(selector).first().click()
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  }
})
