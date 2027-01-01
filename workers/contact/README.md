# Contact Worker

This Worker receives the contact form of jeremn.dev. It checks the Turnstile
token, then sends the message to one mailbox with Cloudflare Email Sending. It
stores nothing and it does not log the message.

## Commands

```bash
npm install
npm run types   # write worker-configuration.d.ts from wrangler.jsonc
npm run check   # type check, Worker and alchemy.run.ts
npm run plan    # show what a deployment changes
npm test        # 15 tests, no network
npm run dev     # local server; the mail binding logs the message and sends nothing
```

## First deployment

`alchemy.run.ts` declares the Turnstile widget and the Worker. Alchemy creates
the two resources and gives the secret of the widget to the Worker. Email
Routing and Email Sending stay outside this file: they carry the mail of the
whole domain.

Do these steps one time.

1. Make sure that Email Sending is enabled for `jeremn.dev` and that the
   destination mailbox has the status "Verified" in Email Routing. On the
   Workers Free plan, the Worker can send to a verified destination address
   only.
2. Connect Alchemy to the Cloudflare account:

   ```bash
   npx alchemy profile edit --add Cloudflare
   ```

   The credentials must allow Workers Scripts, Turnstile and Secrets Store
   (Alchemy keeps its state in the account).
3. Create the file `.env` in this directory. Git ignores it. It holds one line:

   ```bash
   CONTACT_TO=<the verified destination address>
   ```

   `CONTACT_TO` must be a verified destination address of Email Routing. To
   list the verified addresses, run `npx wrangler email routing addresses list`.
   If the address is not verified, the Worker answers 502 and logs
   `contact: send failed (E_RECIPIENT_PLAN_RESTRICTED)`.

   Alchemy reads this file only. It does not read the `.env` file at the root
   of the repository.

4. Read the plan, then deploy:

   ```bash
   npm run plan
   npm run deploy
   ```

   The deployment prints `url` and `sitekey`.
5. In the GitHub repository, create the two variables that the site build
   reads: `PUBLIC_CONTACT_ENDPOINT` with `url` and `PUBLIC_TURNSTILE_SITE_KEY`
   with `sitekey`. The Contact page renders the form only when the two values
   are set.

`wrangler.jsonc` stays for `npm run dev` and `npm run types`. `alchemy.run.ts`
and `wrangler.jsonc` hold the same two plain variables: change them together.

## After the first deployment

The DMARC record of `jeremn.dev` is strict (`adkim=s; aspf=s`). Send one
message through the form, then read the `Authentication-Results` header of the
mail. If `dmarc=fail`, change the record to `adkim=r; aspf=r`.

## Contract with the page

- The list `NEEDS` in `src/validate.ts` and the list in `src/lib/contact-form.ts`
  of the site must hold the same keys.
- Answers: `200 {ok: true}`, `400 invalid` with a `fields` map, `403 origin`,
  `403 challenge`, `413 too_large`, `502 send_failed`.
