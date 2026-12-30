// Single source of truth for the deploy target, shared by astro.config.mjs,
// playwright.config.ts, and the e2e specs. Links, canonicals, the noindex guard,
// and the tests all derive from these two values.

export const SITE = 'https://jeremn.dev'

/** URL path prefix. '' when served from the domain root (the apex domain). */
export const BASE = ''

/**
 * The contact form. Both values are public: the browser needs them.
 * While one is empty, the Contact page renders no form and keeps the mail
 * link as its primary action. The e2e build fills them through the
 * `PUBLIC_CONTACT_ENDPOINT` and `PUBLIC_TURNSTILE_SITE_KEY` variables.
 */
export const CONTACT_FORM = {
  /** URL of the Worker in `workers/contact`. */
  endpoint: '',
  /** Site key of the Turnstile widget. */
  turnstileSiteKey: '',
}
