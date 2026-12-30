// The form contract. The page and the Worker must agree on these keys:
// `src/lib/contact-form.ts` in the site repeats the `NEEDS` list.
export const NEEDS = ['agentic', 'fullstack', 'audit', 'architecture', 'training', 'other'] as const
export type Need = (typeof NEEDS)[number]

export const LIMITS = { name: 100, email: 254, company: 100, message: 5000 } as const

export interface Submission {
  name: string
  email: string
  company: string
  need: Need
  message: string
  lang: 'en' | 'fr'
  token: string
  /** Honeypot. A person never sees this field, so a value means a bot. */
  website: string
}

export type FieldError = 'required' | 'invalid' | 'too_long'
export type FieldErrors = Partial<Record<'name' | 'email' | 'company' | 'need' | 'message', FieldError>>

// One line, no control character. A name or a company goes into mail headers
// (`Reply-To`, `Subject`): a line break there would let a visitor add headers.
const oneLine = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : ''

const text = (value: unknown): string =>
  typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim() : ''

// Deliberately loose: one `@`, no space, a dot in the domain. The real proof
// of an address is a reply that arrives, not a regular expression.
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/

export function parse(input: unknown): { ok: true; value: Submission } | { ok: false; errors: FieldErrors } {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>
  const value: Submission = {
    name: oneLine(raw.name),
    email: oneLine(raw.email),
    company: oneLine(raw.company),
    need: NEEDS.includes(raw.need as Need) ? (raw.need as Need) : 'other',
    message: text(raw.message),
    lang: raw.lang === 'fr' ? 'fr' : 'en',
    token: typeof raw.token === 'string' ? raw.token : '',
    website: typeof raw.website === 'string' ? raw.website : '',
  }

  const errors: FieldErrors = {}
  if (!value.name) errors.name = 'required'
  else if (value.name.length > LIMITS.name) errors.name = 'too_long'

  if (!value.email) errors.email = 'required'
  else if (value.email.length > LIMITS.email) errors.email = 'too_long'
  else if (!EMAIL.test(value.email)) errors.email = 'invalid'

  if (value.company.length > LIMITS.company) errors.company = 'too_long'

  if (typeof raw.need !== 'string' || !raw.need) errors.need = 'required'
  else if (!NEEDS.includes(raw.need as Need)) errors.need = 'invalid'

  if (!value.message) errors.message = 'required'
  else if (value.message.length > LIMITS.message) errors.message = 'too_long'

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value }
}
