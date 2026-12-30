import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import worker from '../src/index.ts'

const ORIGIN = 'https://jeremn.dev'
const realFetch = globalThis.fetch

let sent: any[]
let verified: URLSearchParams[]
let turnstileSuccess: boolean
let sendError: Error | null

const env = () =>
  ({
    ALLOWED_ORIGINS: ORIGIN,
    FROM_ADDRESS: 'site@jeremn.dev',
    TURNSTILE_SECRET: 'test-secret',
    CONTACT_TO: 'inbox@example.com',
    EMAIL: {
      send: async (message: any) => {
        if (sendError) throw sendError
        sent.push(message)
        return { messageId: 'id-1' }
      },
    },
  }) as any

const valid = {
  name: 'Camille Martin',
  email: 'camille@example.com',
  company: '',
  need: 'training',
  message: 'Bonjour, un atelier pour six personnes ?',
  lang: 'fr',
  token: 'XXXX.DUMMY.TOKEN.XXXX',
  website: '',
}

const post = (body: unknown, headers: Record<string, string> = { Origin: ORIGIN }) =>
  worker.fetch(
    new Request('https://contact.example/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as any,
    env(),
  )

beforeEach(() => {
  sent = []
  verified = []
  turnstileSuccess = true
  sendError = null
  globalThis.fetch = (async (url: any, init: any) => {
    assert.equal(String(url), 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
    verified.push(init.body as URLSearchParams)
    return new Response(JSON.stringify({ success: turnstileSuccess }))
  }) as any
})
afterEach(() => {
  globalThis.fetch = realFetch
})

test('a valid message is checked by Turnstile, then sent once', async () => {
  const response = await post(valid)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), ORIGIN)
  assert.equal(verified.length, 1)
  assert.equal(verified[0].get('secret'), 'test-secret')
  assert.equal(verified[0].get('response'), valid.token)
  assert.equal(sent.length, 1)
  const mail = sent[0]
  assert.equal(mail.to, 'inbox@example.com')
  assert.equal(mail.from.email, 'site@jeremn.dev')
  assert.deepEqual(mail.replyTo, { email: 'camille@example.com', name: 'Camille Martin' })
  assert.match(mail.subject, /Training and workshops · Camille Martin/)
  assert.match(mail.text, /un atelier pour six personnes/)
  assert.ok(mail.html.length > 0)
})

test('a failed Turnstile check sends nothing', async () => {
  turnstileSuccess = false
  const response = await post(valid)
  assert.equal(response.status, 403)
  assert.equal((await response.json() as any).error, 'challenge')
  assert.equal(sent.length, 0)
})

test('a missing token never reaches Turnstile and sends nothing', async () => {
  const response = await post({ ...valid, token: '' })
  assert.equal(response.status, 403)
  assert.equal(verified.length, 0)
  assert.equal(sent.length, 0)
})

test('an unreachable Turnstile refuses the message', async () => {
  globalThis.fetch = (async () => {
    throw new Error('network')
  }) as any
  const response = await post(valid)
  assert.equal(response.status, 403)
  assert.equal(sent.length, 0)
})

test('another origin is refused before any check', async () => {
  const response = await post(valid, { Origin: 'https://evil.example' })
  assert.equal(response.status, 403)
  assert.equal((await response.json() as any).error, 'origin')
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null)
  assert.equal(verified.length, 0)
  assert.equal(sent.length, 0)
})

test('a request with no Origin header is refused', async () => {
  const response = await post(valid, {})
  assert.equal(response.status, 403)
  assert.equal(sent.length, 0)
})

test('the preflight answers the allowed origin only', async () => {
  const preflight = (origin: string) =>
    worker.fetch(new Request('https://contact.example/', { method: 'OPTIONS', headers: { Origin: origin } }) as any, env())
  const ok = await preflight(ORIGIN)
  assert.equal(ok.status, 204)
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), ORIGIN)
  const refused = await preflight('https://evil.example')
  assert.equal(refused.status, 403)
  assert.equal(refused.headers.get('Access-Control-Allow-Origin'), null)
})

test('GET is not allowed', async () => {
  const response = await worker.fetch(new Request('https://contact.example/', { headers: { Origin: ORIGIN } }) as any, env())
  assert.equal(response.status, 405)
})

test('each bad field is named, and nothing is sent', async () => {
  const response = await post({ ...valid, name: ' ', email: 'camilleexample.com', need: 'nope', message: '' })
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), {
    ok: false,
    error: 'invalid',
    fields: { name: 'required', email: 'invalid', need: 'invalid', message: 'required' },
  })
  assert.equal(verified.length, 0)
  assert.equal(sent.length, 0)
})

test('a too long message is refused', async () => {
  const response = await post({ ...valid, message: 'a'.repeat(5001) })
  assert.equal(response.status, 400)
  assert.equal((await response.json() as any).fields.message, 'too_long')
})

test('a body over the size limit is refused', async () => {
  const response = await post({ ...valid, message: 'a'.repeat(20_000) })
  assert.equal(response.status, 413)
  assert.equal(sent.length, 0)
})

test('a body that is not JSON is refused', async () => {
  const response = await post('name=x')
  assert.equal(response.status, 400)
  assert.equal((await response.json() as any).error, 'bad_json')
})

test('a line break in the name cannot add a mail header', async () => {
  await post({ ...valid, name: 'Camille\r\nBcc: victim@example.com' })
  assert.equal(sent.length, 1)
  assert.doesNotMatch(sent[0].subject, /[\r\n]/)
  assert.doesNotMatch(sent[0].replyTo.name, /[\r\n]/)
})

test('markup in the message is escaped in the HTML part', async () => {
  await post({ ...valid, message: '<script>alert(1)</script>' })
  assert.doesNotMatch(sent[0].html, /<script>/)
  assert.match(sent[0].html, /&lt;script&gt;/)
})

test('a filled honeypot gets a success answer but sends nothing', async () => {
  const response = await post({ ...valid, website: 'https://spam.example' })
  assert.equal(response.status, 200)
  assert.equal(verified.length, 0)
  assert.equal(sent.length, 0)
})

test('a send failure is reported, and the message is not logged', async () => {
  sendError = Object.assign(new Error('boom'), { code: 'E_RECIPIENT_PLAN_RESTRICTED' })
  const logged: string[] = []
  const realError = console.error
  console.error = (...args: unknown[]) => void logged.push(args.join(' '))
  try {
    const response = await post(valid)
    assert.equal(response.status, 502)
    assert.equal((await response.json() as any).error, 'send_failed')
  } finally {
    console.error = realError
  }
  assert.equal(logged.length, 1)
  assert.match(logged[0], /E_RECIPIENT_PLAN_RESTRICTED/)
  assert.doesNotMatch(logged[0], /camille|atelier/)
})
