# Contact Worker

This Worker receives the contact form of jeremn.dev. It checks the Turnstile
token, then sends the message to one mailbox with Cloudflare Email Sending. It
stores nothing and it does not log the message.

## Commands

```bash
npm install
npm run types   # write worker-configuration.d.ts from wrangler.jsonc
npm run check   # type check
npm test        # 16 tests, no network
npm run dev     # local server; the mail binding logs the message and sends nothing
```

## First deployment

Do these steps one time.

1. In the Cloudflare dashboard, add `jeremn.dev` as an Email Sending domain.
2. In Email Routing, make sure that the destination mailbox has the status
   "Verified". On the Workers Free plan, the Worker can send to a verified
   destination address only.
3. Create a Turnstile widget for the hostname `jeremn.dev`. Keep the site key
   and the secret key.
4. Set the two secrets:

   ```bash
   npx wrangler secret put TURNSTILE_SECRET
   npx wrangler secret put CONTACT_TO
   ```

5. Deploy the Worker:

   ```bash
   npm run deploy
   ```

6. In `site.config.mjs` at the root of the repository, set
   `CONTACT_FORM.endpoint` to the URL of the Worker and
   `CONTACT_FORM.turnstileSiteKey` to the site key. The Contact page renders
   the form only when the two values are set.

## After the first deployment

The DMARC record of `jeremn.dev` is strict (`adkim=s; aspf=s`). Send one
message through the form, then read the `Authentication-Results` header of the
mail. If `dmarc=fail`, change the record to `adkim=r; aspf=r`.

## Contract with the page

- The list `NEEDS` in `src/validate.ts` and the list in `src/lib/contact-form.ts`
  of the site must hold the same keys.
- Answers: `200 {ok: true}`, `400 invalid` with a `fields` map, `403 origin`,
  `403 challenge`, `413 too_large`, `502 send_failed`.
