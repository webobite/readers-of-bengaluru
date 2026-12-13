# Going live: the steps only the owner can do

Everything in the code is done. These steps need your own accounts, so they're yours. All three services are free to start. Do them in this order; each takes about 10 to 20 minutes.

## 1. Supabase (accounts, profiles, shelves, chat)

1. Sign up at https://supabase.com and create a project. Pick the **Mumbai (ap-south-1)** region, since your readers are in Bengaluru. Save the database password somewhere safe.
2. **SQL Editor → New query:** paste the whole of `supabase/schema.sql` from this repo and press **Run**. It creates every table, rule and function, including shelves.
3. **Authentication → Emails → Magic Link template:** make the body show the code, for example `Your code is {{ .Token }}`. The game asks for a six-digit code, not a link.
4. **Make yourself the first admin.** Authentication → Users → **Add user**, with your email and *Auto Confirm User* ticked. Then in the SQL Editor run (with your email in place of the example):
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```
5. **Project Settings → API:** copy three values for step 2 below: the project URL, the publishable key and the secret key. The secret key is server-only: never paste it into a chat, a commit or the browser.

Supabase's built-in email only sends a couple of emails an hour and only to your own team. That's fine for you alone. Before inviting friends, add a custom SMTP sender under Authentication → Emails (Resend and Brevo have free plans).

## 2. Vercel (the website)

1. Sign up at https://vercel.com with your GitHub account, then **Add New → Project** and import `webobite/readers-of-bengaluru`.
2. Before deploying, add these **Environment Variables**:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | project URL from Supabase |
   | `SUPABASE_PUBLISHABLE_KEY` | publishable key from Supabase |
   | `SUPABASE_SECRET_KEY` | secret key from Supabase |
   | `CRON_SECRET` | any long random string |
   | `NEXT_PUBLIC_REALTIME_URL` | leave empty for now (step 3) |

3. Press **Deploy**. You get a preview address ending in `.vercel.app`.
4. Back in Supabase, **Authentication → URL Configuration:** set the Site URL to that address.
5. Open `/admin` on that address, sign in with your email code and make your first invite codes. Open the game with `?invite=YOUR-CODE` to become the first reader in Cubbon Park.

## 3. Cloudflare (optional: see other readers move live)

The game works without this; people just don't see each other walk in real time.

1. Sign up at https://dash.cloudflare.com (free Workers plan).
2. In `realtime/wrangler.toml`, in the production section, replace the `YOUR_…` placeholders with your Supabase URL and publishable key (not the secret key).
3. On your laptop: `npm --prefix realtime install`, then `npx --prefix realtime wrangler login`, then `npm --prefix realtime run deploy:production`.
4. Put the address it prints into Vercel as `NEXT_PUBLIC_REALTIME_URL` and redeploy.

## 4. Before you share it with anyone

- **Make the repo public.** The code is AGPL-3.0, so anyone who uses the live site must be able to get its source. The pause menu already links to it. GitHub → Settings → Danger zone → Change visibility.
- **Choose the final name.** "Readers of Bengaluru" is close to "People of Bengaluru"; their rules ask forks not to look official. Changing it later is a find-and-replace in `src/lib/site.ts`, the title screen and the README.
- **Replace the sample readers** in `src/game/people/profiles.ts` with real people who said yes, or let them retire on their own: they step aside once 8 real readers have joined.
- **Look around on your phone** with `?time=09:00` added to the address for a morning in Cubbon Park, and tell Claude anything that looks off.
