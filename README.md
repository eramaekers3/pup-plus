# pup+

Our puppy app: one-tap potty logging (with bell/door signal tracking), meal schedule with reminders,
walk timer shared between phones, flea/tick, heartworm, nails, baths, brushing and groomer due dates,
weigh-ins with a growth chart, a photo feed, weekly growth photos, a firsts log, behavior notes,
and patterns (when he needs to go, signaling trend, walks, meals, who did what).

- React + Vite, added to the iPhone Home Screen (Safari → Share → Add to Home Screen)
- Data: the Lifestyle+ Supabase project (`pup_` tables, `pup-photos` bucket). See `supabase/schema.sql`.
- Hosting: Vercel (pushes to `main` deploy). `api/` sends notifications.

Two people share one pup: the first creates it, the other joins with the 6-letter code in Settings → People.
Each person picks their own light/dark look and accent color.

Env (Vercel): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`.
