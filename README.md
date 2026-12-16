# pup+

Our puppy app: one-tap potty logging (with bell/door signal tracking), meal schedule with reminders,
walk timer shared between phones, flea/tick, heartworm, nails, baths, brushing and groomer due dates,
weigh-ins with a growth chart, a photo feed, weekly growth photos, a firsts log, behavior notes,
and patterns (when he needs to go, signaling trend, walks, meals, who did what).

- React + Vite, added to the iPhone Home Screen (Safari → Share → Add to Home Screen)
- Data: the Lifestyle+ Supabase project (`pup_` tables, `pup-photos` bucket). See `supabase/schema.sql`.
- Hosting: Vercel (pushes to `main` deploy). `api/` sends notifications.

Two people share one pup: the first creates it, the other joins with the 6-letter code in Settings → People.
Each person picks their own look in Settings → Customize: Mist, Glow or Classic, light or dark, colors, heading font,
spacing, corners, and what's on their Today page.

Env (Vercel): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`.

## Looks

- `src/styles.css` is the whole app and is what Classic uses. `src/looks.css` sits on top for Mist and Glow and only applies
  when `<html>` has `data-skin`. Colors there are variables per look and per light/dark.
- `src/lib/looks.js` lists the choices and puts them on the page; `src/lib/theme.js` saves them (on the phone and on that person's account).
- `src/lib/homeLayout.js` lists the Today page's parts and quick buttons. In Mist and Glow the top of Today is
  `src/components/TodayHero.jsx` (last potty and its buttons) and `src/components/HomeTiles.jsx` (meals, walk, sleep and the round buttons).
