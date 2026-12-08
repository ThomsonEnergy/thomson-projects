# 134. $5 Google review bonus in the policy, first login tour, notifications pop up

**Status:** Live 8 Dec 2026 (release PR 764, migration 20270102000000 on production after a backup in the `backups` schema). Spec A21, A38.

Owner, 8 Dec 2026: "The policy needs to have the $5 for google reviews added and also should be a simple little how to use the app tour when they log in for the first time", "any review from their link", "show them how to turn notifications on", "if someone hasn't turned their notifications on before then show it as a pop up".

Touches: `home.html`, `reviews.html`, `leads.html`, `settings.html` (a `?v=` only), `supabase-client.js` (a `?v=` only, so every page's script tag), `js/app-tour.js` (new), `js/notifications.js`, `js/my-link.js`, `js/leads-staff.js`, `js/settings-rewards.js`, migration 20270102000000.

Kind: feature (into `staging`), migration yes, payroll yes (the $5 is pay): backup before the production migration.

## What was built

- **Policy:** the Lead Bonus Scheme gets a "3. Google reviews" section ($5 per customer who posts a Google review from the staff member's review link, any rating, one per customer, never ask for a rating or offer anything) and goes up a version, so everyone signs it at their next login. Done by the migration, on staging and production alike.
- **Review bonus:** `staff_bonuses.kind` 'review', amount from `company_settings.staff_review_amount` ($5, Settings > Lead rewards). TEops cannot read Google yet (item 74b Part B), so an admin who has seen the review presses **Posted on Google, pay bonus** on the Reviews page: `staff_review_bonus_pay(tap)`, owed at once, on the person's Home > My link balance. One per link open and one per job. Cancel on Leads > Link and review bonuses.
- **Tour:** `js/app-tour.js`, seven cards (Home, clock in, schedule, on the job, timesheets and leave, chat and My link, notifications), opens once on the first Home after onboarding (`profiles.tour_seen_at`, `tour_done()`). Existing staff are marked as seen. "Show me around TEops" at the foot of Home replays it.
- **Notifications pop up:** anyone with no phone notifications on any device gets one pop up with a Turn on button, on a device where one tap can do it. "Not now" waits a week.

## Not built

- Reading reviews from Google so the $5 pays by itself (item 74b Part B).
- Pictures of the real screens on the tour cards (icons for now; cloud sessions cannot open the site to take them).
- Paying a bonus through a pay run (still by hand in Xero, as for the link bonus).
