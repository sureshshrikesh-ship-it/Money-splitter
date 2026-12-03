# Splitter

A Splitwise-style expense splitter for groups of friends (trips, flats, nights out), built for logging an expense in a few seconds on a phone.

- **Groups:** sign in, create as many groups as you like (each with its own currency), and share an invite link. Friends open the link, sign in or create an account, and they're in. Each group has its own members, expenses and balances.

- **Fast logging:** the amount field opens with the number keypad, one-tap description chips (Tapas, Taxi, Metro…), category guessed from what you type, and sensible defaults (EUR, paid by you, split equally between everyone, today's date). "Save + new" lets you log several in a row.
- **Split options:** paid by anyone; split equally (untick people who weren't there), by percentage, or by exact amounts. Cents always add up exactly.
- **Balances like Splitwise:** "you are owed / you owe" summary, per-person balances, a simplified "who owes whom" list, and a Settle up screen to record payments (with undo).
- **Login:** email + password via Supabase Auth. Only a group's members can see or change its data (enforced in the database with row-level security).
- Works as a home-screen app on iOS/Android (web app manifest).

Stack: Next.js 15 (App Router) + Tailwind CSS 4 + Supabase (Postgres + Auth). Hosted on Vercel.

## How groups work

1. Sign in and tap **New group**. You're its first member.
2. Open **Members & invite** and copy or share the invite link (`/join/<code>`).
3. Friends open the link, sign in or create an account, and tap **Join group**.
4. You can also add someone by name (and optional email) before they join, to log expenses for them. When they open the invite link with that email (or the same name, if no email was given), they take over that spot.
5. **Make a new link** stops the old one working. **Leave group** unlinks your account but keeps your expenses in the group.

## Environment variables

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase dashboard → Project Settings → API Keys → publishable key (`sb_publishable_…`) |

Both are safe to expose to the browser; the database's row-level security does the protecting. Copy `.env.example` to `.env.local` for local development.

## Database setup

For a fresh Supabase project, run these in the SQL editor, in order:

1. [`supabase/schema.sql`](supabase/schema.sql): the original tables and functions.
2. [`supabase/migrations/20261203_groups.sql`](supabase/migrations/20261203_groups.sql): groups, invite links and per-group row-level security.

## Deploy to Vercel

1. Go to https://vercel.com/new and import this GitHub repository.
2. Framework preset: **Next.js** (auto-detected). No build settings to change.
3. Under **Environment Variables**, add the two variables above.
4. Click **Deploy**.
5. In Supabase → **Authentication → URL Configuration**, set **Site URL** to your Vercel URL (e.g. `https://money-splitter.vercel.app`) and add `https://<your-vercel-url>/auth/callback` to **Redirect URLs**, so the confirmation email links back to the live app.

Optional: in Supabase → Authentication → Sign In / Providers → Email, turn off **Confirm email** if you'd rather skip the confirmation email step.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in the two values
npm run dev                  # http://localhost:3000
npm test                     # split / balance maths tests
```
