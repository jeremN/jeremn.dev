// The deployed resources of the contact form, as code. Run with:
//   npm run deploy            (alchemy deploy --stage prod)
//
// This stack owns two things: the Turnstile widget and the Worker. It does
// not own Email Routing or Email Sending on the zone. They carry the mail of
// the whole domain, so they stay managed in the Cloudflare dashboard.
//
// `wrangler.jsonc` stays for `wrangler dev` and `wrangler types` only. The two
// plain variables below exist in the two files: change them together.
import * as Cloudflare from '@alchemy.run/cloudflare'
import * as Alchemy from 'alchemy'
import * as Config from 'effect/Config'
import * as Effect from 'effect/Effect'

const SITE = 'jeremn.dev'
const FROM_ADDRESS = `site@${SITE}`

export default Alchemy.Stack(
  'jeremn-contact',
  { providers: Cloudflare.providers(), state: Cloudflare.state() },
  Effect.gen(function* () {
    // The widget the Contact page renders. Its secret never leaves Cloudflare:
    // it goes from this resource to the Worker as a secret binding.
    const widget = yield* Cloudflare.Turnstile.Widget('ContactForm', {
      name: 'jeremn.dev contact form',
      domains: [SITE],
      mode: 'managed',
    })

    const worker = yield* Cloudflare.Worker('Worker', {
      // The name `wrangler.jsonc` uses, so the two tools name the same Worker.
      name: 'jeremn-contact',
      main: './src/index.ts',
      compatibility: { date: '2026-12-01' },
      env: {
        EMAIL: Cloudflare.Email.SendEmail('EMAIL', { allowedSenderAddresses: [FROM_ADDRESS] }),
        // The only pages allowed to post the form.
        ALLOWED_ORIGINS: `https://${SITE}`,
        // The sender must belong to a domain enabled for Email Sending.
        FROM_ADDRESS,
        TURNSTILE_SECRET: widget.secret,
        // The verified destination address. Read from the environment or from
        // `.env`, which git ignores. It is bound as a secret.
        CONTACT_TO: Config.Redacted('CONTACT_TO'),
      },
    })

    // The two public values the site build needs:
    //   url     → PUBLIC_CONTACT_ENDPOINT
    //   sitekey → PUBLIC_TURNSTILE_SITE_KEY
    return { url: worker.url, sitekey: widget.sitekey }
  }),
)
