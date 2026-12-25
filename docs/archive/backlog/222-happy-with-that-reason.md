# 222. Happy with that: one tick for a good reason

**Status:** Built 25 Dec 2026, on `staging`. Goes live only with item 220. Spec A57.

**By:** Cooper

**Where it came from:** Cooper, 25 Dec 2026: a good reason should not count against anyone or sit on Home to be read again and again. "Maybe have a tick there to mark happy with that reason."

**Built:** the tick on Home and in the pill's list, shown on the job's day record. Left alone, a reason leaves Home after 2 working days and stays a note on the pill. "No materials" with a reason is green at clock-out and never on Home. The pill says "notes", not "reasons". Before this the only way to clear a good reason was Ask, which item 182 would count against the person.

**For item 182's branch (PR 1389):** it also changes `site-reports-list.js` (keep both, bump `?v=`), and its migration 20270305100000 stays the higher number.

Touches: `public/js/signoff-office.js`, `public/js/job-ready-pill.js`, `public/js/job-wrapup.js`, `public/js/site-reports-list.js`, `public/js/home-attention.js`, `public/home.html`, `public/project.html`, `public/my-day.html`, `supabase/migrations/20270302100000_happy_with_reason.sql`
