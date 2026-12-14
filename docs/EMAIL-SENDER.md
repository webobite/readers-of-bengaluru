# Sign-in emails: add a Brevo sender

Supabase's built-in email only reaches the people on your Supabase team, and only a couple of emails an hour. So anyone you invite won't get a sign-in email until the project sends through its own email sender. This page sets that up with a free Brevo account and your Gmail address as the sender, no domain needed. It takes about 15 minutes, and every step is yours: your Brevo account and your Supabase settings.

Adding a sender also unlocks Supabase's email templates. New free projects (made after 3 June 2026) can't edit them while they use the built-in sender, which is why today's email carries only a link. Once Brevo is connected, paste the two templates in `supabase/templates/` and the email shows a six-digit code as well as the link.

## What the free plan gives you, and its catches

- **300 emails a day**, with no time limit on the plan. Each sign-in is one email, so that's plenty for a group of reviewers. Past 300, Brevo holds up to 1,000 more in a retry queue for the next day and drops the rest.
- **Your Gmail address can't be authenticated.** Brevo can only prove an address is really yours (DKIM, DMARC) for a domain you own, and nobody owns gmail.com but Google. Brevo's help pages say what happens instead: for sign-in (transactional) email it **replaces your Gmail address with a Brevo one** that looks like `yourname@1234567.t-sender-sib.com`. Your sender name ("Readers of Bengaluru") still shows; only the address after it changes. Brevo calls this a stopgap, not a lasting setup.
- **Some emails may land in spam or Promotions**, more often than from an authenticated domain. Ask your first reviewers to check there and mark the email "Not spam".
- **The free plan carries a "Sent with Brevo" badge**, according to Brevo's free-plan FAQ.
- **One user** per Brevo account on the free plan.

When the project has its own domain, authenticate it in Brevo (Settings → Senders, Domains, IPs → Domains) and switch the sender to an address on it, such as `hello@yourdomain`. That clears the replacement and the spam risk. Nothing in the app needs to change.

## 1. Make a Brevo account and add your Gmail as a sender

1. Sign up at https://www.brevo.com with your Gmail address. The free plan needs no card.
2. Open **Settings → Senders, Domains, IPs → Senders** and press **Add a sender**.
3. **From name:** `Readers of Bengaluru` (or the final name once you've chosen it). **From email:** your Gmail address. Press **Save**.
4. Brevo emails a six-digit code to that Gmail address. Paste it and press **Verify sender**.

Brevo will show a warning next to DKIM and DMARC for this sender. That's expected for a Gmail address (see above) and doesn't stop it working.

## 2. Get Brevo's SMTP settings

1. Open **Settings → SMTP & API**, the **SMTP** tab (https://app.brevo.com/settings/keys/smtp).
2. Note the **SMTP server** (`smtp-relay.brevo.com`), the **port** (`587`) and your **SMTP login**. The login is either your Brevo account email or a generated address ending in `@smtp-brevo.com`; use exactly what this page shows.
3. Press **Generate SMTP key** (or copy an existing SMTP key), name it `supabase-readers-of-bengaluru`, and copy the key. It's shown once. It must be an **SMTP key**, not an API key: Brevo's relay refuses API keys.

Treat the SMTP key like a password. Paste it only into Supabase, never into a chat, a commit or the repo.

## 3. Enter them in Supabase

In the Readers of Bengaluru Supabase project (not the book library's):

1. Open **Authentication → Emails → SMTP Settings** and turn on **Enable custom SMTP**.
2. Fill in:

   | Field | Value |
   |---|---|
   | Sender email address | your Gmail address, exactly as verified in Brevo |
   | Sender name | `Readers of Bengaluru` |
   | Host | `smtp-relay.brevo.com` |
   | Port number | `587` |
   | Minimum interval per user | `60` seconds (keep the default: the game lets people ask for a new code after 60 seconds) |
   | Username | your SMTP login from step 2 |
   | Password | the SMTP key from step 2 |

3. Press **Save changes**.

Turning on custom SMTP in the dashboard raises Supabase's email limit from 2 an hour to **30 an hour** for the whole project. That's enough for a handful of reviewers. If many people will join at once, raise it under **Authentication → Rate Limits**, staying under Brevo's 300 a day.

## 4. Paste the sign-in templates

Still in Supabase, open **Authentication → Emails → Templates**. Now that a sender is connected, the templates can be edited.

1. **Magic Link** (sent to people who already have an account):
   - Subject: `Your Readers of Bengaluru sign-in code`
   - Body: the whole of `supabase/templates/magic-link.html`
2. **Confirm signup** (sent the first time a new email signs in):
   - Subject: `Your Readers of Bengaluru sign-in code`
   - Body: the whole of `supabase/templates/confirm-signup.html`
3. Save each one. The comment at the top of each file doesn't show in the email, so pasting it along is harmless.

Both show the six-digit code and a sign-in link, so people can type the code or press the link, whichever is easier. The link still works only in the browser they asked from.

Also check **Authentication → Sign In / Providers → Email → Email OTP Length** is `6`: the game's code box takes six digits.

## 5. Try it

1. Open the game in a private window and sign in with a second email address you own (not your Supabase login), so the email has to go through Brevo.
2. The email should arrive within a minute from "Readers of Bengaluru", with a `t-sender-sib.com` address after the name. Check spam if it isn't in the inbox.
3. Type the code. If nothing arrives after a few minutes, look in **Brevo → Transactional → Email logs** for the send and any error.

If Supabase says "Email address not authorized", custom SMTP isn't switched on yet, or the sender email doesn't exactly match the sender you verified in Brevo.

## Optional: the book library uses the same fix

The Personal Book Library's Supabase project has the same gap: until it has a sender, only you get its sign-in emails. The same Brevo account can serve both projects: generate a second SMTP key (for example `supabase-book-library`) and repeat steps 3 and 4 in that project with its own sender name. Both projects then share Brevo's 300 emails a day.

## Sources

Checked on 14 December 2026:

- Brevo, Connect Brevo SMTP to Supabase: https://developers.brevo.com/docs/supabase-smtp-integration
- Brevo, Send transactional emails using Brevo SMTP: https://help.brevo.com/hc/en-us/articles/7924908994450
- Brevo, Create a new sender: https://help.brevo.com/hc/en-us/articles/208836149
- Brevo, Gmail, Yahoo and Microsoft sender requirements (free addresses are replaced): https://help.brevo.com/hc/en-us/articles/14925263522578
- Brevo, Limits of the Free plan: https://help.brevo.com/hc/en-us/articles/208580669
- Supabase, Custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase, Changes to email template customisation on the free tier: https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier
- Supabase, Auth rate limits: https://supabase.com/docs/guides/auth/rate-limits
