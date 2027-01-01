import { expect, test, type Page, type Route } from '@playwright/test'
import { BASE } from '../site.config.mjs'

const ENDPOINT = 'https://contact.test/submit'
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'

// Stands in for Turnstile's api.js: no network, a known token, and a counter
// that proves the page asks for a new token after a refused message.
const TURNSTILE_STUB = `
  window.__turnstileResets = 0
  window.turnstile = { reset() { window.__turnstileResets++ } }
  const start = () => {
    const slot = document.querySelector('.cf-turnstile')
    if (!slot) return
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = 'cf-turnstile-response'
    input.value = '${TOKEN}'
    slot.append(input)
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start()
`

type Answer = { status: number; body: Record<string, unknown> }

async function open(page: Page, path: string, answer?: Answer | ((route: Route) => Promise<void>)) {
  const posted: Record<string, unknown>[] = []
  await page.route('https://challenges.cloudflare.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: TURNSTILE_STUB }),
  )
  await page.route(ENDPOINT, async (route) => {
    posted.push(route.request().postDataJSON())
    if (typeof answer === 'function') return answer(route)
    const { status, body } = answer ?? { status: 200, body: { ok: true } }
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
  })
  await page.goto(`${BASE}${path}`)
  await expect(page.locator('[data-contact-form]')).toBeVisible()
  return posted
}

async function fill(page: Page) {
  await page.getByLabel('Name').fill('Camille Martin')
  await page.getByLabel('Email address').fill('camille@example.com')
  await page.getByLabel('Your need').selectOption('training')
  await page.locator('#cf-message').fill('A workshop for six people?')
}

test.describe('contact form', () => {
  test('shows the five fields and the six services', async ({ page }) => {
    await open(page, '/contact')
    for (const label of ['Name', 'Email address', 'Company (optional)', 'Your need', 'Message']) {
      await expect(page.getByLabel(label, { exact: true })).toBeVisible()
    }
    await expect(page.locator('#cf-need option')).toHaveText([
      'Choose a service',
      'Agentic engineering',
      'Fullstack development',
      'Technical audit',
      'Architecture advice',
      'Training and workshops',
      'Other request',
    ])
    await expect(page.locator('.cf-turnstile')).toHaveAttribute('data-sitekey', '1x00000000000000000000AA')
  })

  test('the French page writes the form in French', async ({ page }) => {
    await open(page, '/fr/contact')
    await expect(page.getByLabel('Adresse e-mail')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Envoyer mon message' })).toBeVisible()
    await expect(page.locator('#cf-need option').nth(5)).toHaveText('Formation et ateliers')
  })

  test('an empty form names each missing field and sends nothing', async ({ page }) => {
    const posted = await open(page, '/contact')
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-error-for="name"]')).toHaveText('Add your name.')
    await expect(page.locator('[data-error-for="email"]')).toHaveText('Add your email address.')
    await expect(page.locator('[data-error-for="need"]')).toHaveText('Choose a service.')
    await expect(page.locator('[data-error-for="message"]')).toHaveText('Write a few lines.')
    await expect(page.locator('[data-error-for="company"]')).toBeHidden()
    await expect(page.getByLabel('Name')).toBeFocused()
    expect(posted).toHaveLength(0)
  })

  test('an address without @ gets the fix, and the fix clears the error', async ({ page }) => {
    const posted = await open(page, '/contact')
    await fill(page)
    await page.getByLabel('Email address').fill('camilleexample.com')
    await page.getByRole('button', { name: 'Send my message' }).click()
    const email = page.getByLabel('Email address')
    await expect(page.locator('[data-error-for="email"]')).toHaveText('Add the @ sign, as in name@site.com.')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await expect(email).toBeFocused()
    expect(posted).toHaveLength(0)

    await email.fill('camille@example.com')
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-contact-sent]')).toBeVisible()
    expect(posted).toHaveLength(1)
  })

  test('a valid message is posted once, then replaced by the thanks', async ({ page }) => {
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    const posted = await open(page, '/contact', async (route) => {
      await held
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
    })
    await fill(page)
    await page.getByLabel('Company (optional)').fill('Example SAS')
    await page.locator('[data-contact-form] button[type="submit"]').click()

    // While the Worker has not answered: the button says so and cannot be
    // pressed a second time.
    const button = page.locator('[data-contact-form] button[type="submit"]')
    await expect(button).toHaveText('Sending…')
    await expect(button).toBeDisabled()
    release()

    await expect(page.locator('[data-contact-sent]')).toBeVisible()
    await expect(page.locator('[data-contact-sent]')).toContainText('Thank you for your message.')
    await expect(page.locator('[data-contact-sent]')).toBeFocused()
    await expect(page.locator('[data-contact-form]')).toBeHidden()
    expect(posted).toEqual([
      {
        name: 'Camille Martin',
        email: 'camille@example.com',
        company: 'Example SAS',
        need: 'training',
        message: 'A workshop for six people?',
        token: TOKEN,
        lang: 'en',
      },
    ])
  })

  test('a refused anti-spam check says so and lets the visitor try again', async ({ page }) => {
    await open(page, '/contact', { status: 403, body: { ok: false, error: 'challenge' } })
    await fill(page)
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-form-error]')).toContainText('anti-spam check did not pass')
    await expect(page.locator('[data-contact-form]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send my message' })).toBeEnabled()
    expect(await page.evaluate(() => (window as unknown as { __turnstileResets: number }).__turnstileResets)).toBe(1)
  })

  test('a submit before the anti-spam token exists posts nothing and keeps the text', async ({ page }) => {
    const posted = await open(page, '/contact')
    await page.locator('input[name="cf-turnstile-response"]').evaluate((el) => el.remove())
    await fill(page)
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-form-error]')).toContainText('anti-spam check is not finished')
    await expect(page.locator('#cf-message')).toHaveValue('A workshop for six people?')
    await expect(page.getByRole('button', { name: 'Send my message' })).toBeEnabled()
    expect(posted).toHaveLength(0)
  })

  test('a Worker that fails keeps the text the visitor wrote', async ({ page }) => {
    await open(page, '/contact', { status: 502, body: { ok: false, error: 'send_failed' } })
    await fill(page)
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-form-error]')).toContainText('The message was not sent')
    await expect(page.locator('#cf-message')).toHaveValue('A workshop for six people?')
  })

  test('an unreachable Worker shows the same failure, not a frozen button', async ({ page }) => {
    await open(page, '/contact', (route) => route.abort())
    await fill(page)
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-form-error]')).toContainText('The message was not sent')
    await expect(page.getByRole('button', { name: 'Send my message' })).toBeEnabled()
  })

  test('a field the Worker refuses is marked on the page', async ({ page }) => {
    await open(page, '/contact', { status: 400, body: { ok: false, error: 'invalid', fields: { message: 'too_long' } } })
    await fill(page)
    await page.getByRole('button', { name: 'Send my message' }).click()
    await expect(page.locator('[data-error-for="message"]')).toHaveText('This text is too long.')
    await expect(page.locator('#cf-message')).toHaveAttribute('aria-invalid', 'true')
  })

  test('without JavaScript the form stays hidden and the mail link remains', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto(`${BASE}/contact`)
    await expect(page.locator('[data-contact-form-section]')).toBeHidden()
    await expect(page.locator('[data-routes] a[href^="mailto:"]')).toBeVisible()
    await context.close()
  })

  test('the form fits a 320px screen', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    await open(page, '/contact')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
