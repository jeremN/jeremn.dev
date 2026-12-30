import { CONTACT_FORM } from '../../site.config.mjs'

// Kept in step with `NEEDS` in workers/contact/src/validate.ts. The Worker
// refuses a key it does not know, so a key added here must be added there.
export const NEEDS = ['agentic', 'fullstack', 'audit', 'architecture', 'training', 'other'] as const
export type Need = (typeof NEEDS)[number]

// Same ceilings as the Worker. The browser stops the typing, the Worker
// refuses what a script sends past the browser.
export const LIMITS = { name: 100, email: 254, company: 100, message: 5000 } as const

const endpoint: string = import.meta.env.PUBLIC_CONTACT_ENDPOINT || CONTACT_FORM.endpoint
const turnstileSiteKey: string = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY || CONTACT_FORM.turnstileSiteKey

/** `null` until both values exist: the page then renders no form at all. */
export const contactForm = endpoint && turnstileSiteKey ? { endpoint, turnstileSiteKey } : null
