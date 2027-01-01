import { test, expect, type Page } from '@playwright/test'
import sharp from 'sharp'
import { BASE } from '../site.config.mjs'

// A headless browser draws with a software renderer, which the gate refuses.
// `bonsai=on` in localStorage skips the device checks and nothing else: the
// width and the reduced-motion rules still apply.
const HOME = `${BASE}/fr/`
const is3d = (url: string) => /bonsai-scene|garden\/bonsai\//.test(url)

async function open(page: Page, override: 'on' | 'off' | null) {
  const loaded: string[] = []
  page.on('request', (r) => is3d(r.url()) && loaded.push(r.url()))
  if (override) await page.addInitScript((v) => localStorage.setItem('bonsai', v), override)
  await page.goto(HOME, { waitUntil: 'load' })
  return loaded
}

/** The gate waits for a gesture of the visitor before it loads anything. */
const gesture = (page: Page) => page.mouse.move(40, 40)

test('the static HTML of the home page names no 3D file', async ({ request }) => {
  const html = await (await request.get(HOME)).text()
  expect(html).not.toMatch(/bonsai-scene|three|\.glb/)
  expect(html).toContain('data-bonsai')
})

test('a desktop gets the model on top of the picture', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const loaded = await open(page, 'on')
  // No gesture yet: nothing has been asked for.
  await page.waitForTimeout(3500)
  expect(loaded).toEqual([])
  await gesture(page)
  const canvas = page.locator('canvas.bonsai-live')
  await expect(page.locator('.hero-art.is-live')).toBeVisible({ timeout: 20_000 })
  await expect(canvas).toBeVisible()
  await expect(canvas).toHaveAttribute('aria-hidden', 'true')
  expect(loaded.some((u) => u.endsWith('bonsai.glb.gz'))).toBe(true)

  // The canvas covers the square of the picture.
  const [img, box] = await Promise.all([page.locator('.hero-art img').boundingBox(), canvas.boundingBox()])
  const side = Math.min(img!.width, img!.height)
  expect(Math.abs(box!.width - side)).toBeLessThan(1.5)
  expect(Math.abs(box!.x + box!.width / 2 - (img!.x + img!.width / 2))).toBeLessThan(1.5)
  expect(Math.abs(box!.y + box!.height / 2 - (img!.y + img!.height / 2))).toBeLessThan(1.5)

  // It draws something. The picture under the canvas is transparent now, so
  // every painted pixel of the capture comes from the model.
  await expect(page.locator('.hero-art img')).toHaveCSS('opacity', '0', { timeout: 3000 })
  const { data, info } = await sharp(await canvas.screenshot()).raw().toBuffer({ resolveWithObject: true })
  const paper = [data[0], data[1], data[2]]
  let painted = 0
  for (let i = 0; i < data.length; i += info.channels)
    if (Math.abs(data[i] - paper[0]) + Math.abs(data[i + 1] - paper[1]) + Math.abs(data[i + 2] - paper[2]) > 60)
      painted++
  expect(painted / (info.width * info.height)).toBeGreaterThan(0.1)

  // The text of the hero stays above the canvas.
  const cta = page.locator('.home-hero .button-primary')
  await cta.click()
  await expect(page).toHaveURL(/#prestations$/)

  // The night maps come only with the dark theme.
  expect(loaded.some((u) => u.includes('-nuit.webp'))).toBe(false)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.locator('#theme-toggle').click()
  await expect.poll(() => loaded.filter((u) => u.includes('-nuit.webp')).length).toBe(2)
})

test('the pointer moves the tree without an error', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await open(page, 'on')
  await gesture(page)
  await expect(page.locator('.hero-art.is-live')).toBeVisible({ timeout: 20_000 })
  const box = (await page.locator('canvas.bonsai-live').boundingBox())!
  const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const
  await page.mouse.move(...at(0.3, 0.3))
  await page.mouse.move(...at(0.7, 0.35), { steps: 12 })
  await page.mouse.down()
  await page.mouse.move(...at(0.9, 0.35), { steps: 8 })
  await page.mouse.up()
  await page.mouse.click(...at(0.5, 0.7))
  await page.waitForTimeout(600)
  expect(errors).toEqual([])
})

for (const [name, setup] of [
  ['a phone', { width: 390, reducedMotion: 'no-preference', override: 'on' }],
  ['reduced motion', { width: 1280, reducedMotion: 'reduce', override: 'on' }],
  ['the `off` switch', { width: 1280, reducedMotion: 'no-preference', override: 'off' }],
  // The headless browser itself: it draws with SwiftShader.
  ['a software renderer', { width: 1280, reducedMotion: 'no-preference', override: null }],
] as const) {
  test(`${name} keeps the picture and loads no 3D file`, async ({ page }) => {
    await page.setViewportSize({ width: setup.width, height: 800 })
    await page.emulateMedia({ reducedMotion: setup.reducedMotion })
    const loaded = await open(page, setup.override)
    await gesture(page)
    // Longer than the idle delay of the gate.
    await page.waitForTimeout(3500)
    expect(loaded).toEqual([])
    await expect(page.locator('canvas.bonsai-live')).toHaveCount(0)
    await expect(page.locator('.hero-art.is-live')).toHaveCount(0)
  })
}
