import { buildMessage } from './message.ts'
import { parse } from './validate.ts'

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
// A full form is under 6 KB. Anything much larger is not a contact message.
const MAX_BODY_BYTES = 16 * 1024

type Failure = 'method' | 'origin' | 'too_large' | 'bad_json' | 'invalid' | 'challenge' | 'send_failed'

function allowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin')
  if (!origin) return null
  return env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).includes(origin) ? origin : null
}

function cors(origin: string | null): HeadersInit {
  // `Vary` is set even on a refusal: a cache must not serve one origin's
  // answer to another origin.
  const headers: Record<string, string> = { Vary: 'Origin' }
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Content-Type'
    headers['Access-Control-Max-Age'] = '86400'
  }
  return headers
}

function json(status: number, body: Record<string, unknown>, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

const fail = (status: number, error: Failure, origin: string | null, extra: Record<string, unknown> = {}) =>
  json(status, { ok: false, error, ...extra }, origin)

async function passesTurnstile(token: string, request: Request, env: Env): Promise<boolean> {
  if (!token) return false
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token })
  const ip = request.headers.get('CF-Connecting-IP')
  if (ip) body.set('remoteip', ip)
  try {
    const response = await fetch(SITEVERIFY, { method: 'POST', body })
    const result = (await response.json()) as { success?: boolean }
    return result.success === true
  } catch {
    // Turnstile unreachable: refuse. An open form with no check is worse than
    // a form that asks the visitor to use the mail link.
    return false
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = allowedOrigin(request, env)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: origin ? 204 : 403, headers: cors(origin) })
    }
    if (request.method !== 'POST') return fail(405, 'method', origin)
    // A browser always sends `Origin` on a cross-origin POST. This is not a
    // defence against a script outside a browser: Turnstile is.
    if (!origin) return fail(403, 'origin', null)

    const raw = await request.text()
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return fail(413, 'too_large', origin)

    let input: unknown
    try {
      input = JSON.parse(raw)
    } catch {
      return fail(400, 'bad_json', origin)
    }

    const parsed = parse(input)
    if (!parsed.ok) return fail(400, 'invalid', origin, { fields: parsed.errors })
    const submission = parsed.value

    // A filled honeypot gets the same answer as a real message, so the bot
    // learns nothing. Nothing is sent.
    if (submission.website) return json(200, { ok: true }, origin)

    if (!(await passesTurnstile(submission.token, request, env))) return fail(403, 'challenge', origin)

    try {
      await env.EMAIL.send(buildMessage(submission, env))
    } catch (error) {
      // Log the code only. The message holds personal data and stays out of
      // the logs.
      const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown'
      console.error(`contact: send failed (${code})`)
      return fail(502, 'send_failed', origin)
    }
    return json(200, { ok: true }, origin)
  },
} satisfies ExportedHandler<Env>
