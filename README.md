# Barcelona Splitter

A Splitwise-style expense splitter for a small group trip, built for logging an expense in a few seconds on a phone.

- **Fast logging:** the amount field opens with the number keypad, one-tap description chips (Tapas, Taxi, Metro…), category guessed from what you type, and sensible defaults (EUR, paid by you, split equally between everyone, today's date). "Save + new" lets you log several in a row.
- **Split options:** paid by anyone; split equally (untick people who weren't there), by percentage, or by exact amounts. Cents always add up exactly.
- **Balances like Splitwise:** "you are owed / you owe" summary, per-person balances, a simplified "who owes whom" list, and a Settle up screen to record payments (with undo).
- **Login:** email + password via Supabase Auth. Only people on the trip's member list can see or change anything (enforced in the database with row-level security).
- Works as a home-screen app on iOS/Android (web app manifest).

Stack: Next.js 15 (App Router) + Tailwind CSS 4 + Supabase (Postgres + Auth). Hosted on Vercel.

## How membership works

1. The **first person** to sign in becomes the trip's first member automatically.
2. They open the avatar menu → **Trip members** and add the other two travellers by name and email.
3. The others tap **Create account** on the login screen using that same email. They're in.

Anyone who signs up with an email that isn't on the list sees "You're not on this trip yet" and can't read any data.

## Environment variables

| Name | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase dashboard → Project Settings → API Keys → publishable key (`sb_publishable_…`) |

Both are safe to expose to the browser; the database's row-level security does the protecting. Copy `.env.example` to `.env.local` for local development.

## Database setup

The schema lives in [`supabase/schema.sql`](supabase/schema.sql) (tables, row-level security policies and the `save_expense` / `join_if_first` functions). Run it once in the Supabase SQL editor for a fresh project.

## Deploy to Vercel

1. Go to https://vercel.com/new and import this GitHub repository.
2. Framework preset: **Next.js** (auto-detected). No build settings to change.
3. Under **Environment Variables**, add the two variables above.
4. Click **Deploy**.
5. In Supabase → **Authentication → URL Configuration**, set **Site URL** to your Vercel URL (e.g. `https://barcelona-splitter.vercel.app`) and add `https://<your-vercel-url>/auth/callback` to **Redirect URLs**, so the confirmation email links back to the live app.

Optional: in Supabase → Authentication → Sign In / Providers → Email, turn off **Confirm email** if you'd rather skip the confirmation email step for your three friends.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in the two values
npm run dev                  # http://localhost:3000
npm test                     # split / balance maths tests
```
