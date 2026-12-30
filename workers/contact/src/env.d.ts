// Secrets are not in wrangler.jsonc, so `wrangler types` cannot see them.
interface Env {
  TURNSTILE_SECRET: string
  CONTACT_TO: string
}
