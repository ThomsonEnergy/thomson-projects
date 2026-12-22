# 161. My emails: my client conversations, who is waiting on who

**Status:** Built 22 Dec 2026, PR 1042 (batch 161), live 22 Dec 2026 (release PR 1053, migration 20270206000000). Spec A18. Approved 22 Dec 2026 (Cooper), record 19a9970c.

**Stage:** live

**By:** Cooper

**The problem (Cooper, 20 Dec 2026):** after replying from the Priority inbox there is no easy way to see when a client answers, or which clients have gone quiet.

**What exists (most of it):** `email_threads.assigned_to` (sending a reply claims an unclaimed thread), "I've got this / Take over / Not mine any more" and the assign picker, `last_direction`, `answered_at`, `is_done` (Done), the status line "X replied 2h ago, waiting on them", and threads linked to jobs (`inbox.html`, spec A18). "My inbox" on the Inbox is the person's own Gmail, so the new view needs another name.

**Plan:**
1. **"Mine" view on the Inbox** (`inbox.html`, the code in a new `js/inbox-mine.js`): every open thread assigned to me, in two groups. **Client replied** (they sent last) at the top, oldest first; **Waiting on client** (I sent last) under it, with how long ago. Each row shows the J or Q number; tap opens the thread with the reply box, as today. Reassign stays the existing picker.
2. **Follow up:** a thread waiting on a client for 3 working days turns orange with "Follow up". The 3 is a setting (Settings, Inbox), not a constant.
3. **Archiving by itself:** when a job is completed and archived, or its quote declined, its linked threads are marked Done; they stay on the job's Emails tab. The existing Done button is the manual archive.
4. **Home:** item 123 B4's "Waiting on us" card (live, `js/waiting-on-us.js`) shows "3 clients replied" for me and links to Mine, so it is one place, not two.

**Done means:**
- As Cooper, reply to a staging client email: it appears under Waiting on client in Mine.
- The client answers: it moves to Client replied, at the top.
- A thread left 3 working days shows Follow up.
- Archiving the job takes its threads out of Mine; they are still on the job's Emails tab.

Touches: `inbox.html`, `home.html` (strip count, with item 123 B4), `js/waiting-on-us.js`, new `js/inbox-mine.js`, `netlify/functions/archive-completed-jobs.js`, `email-actions` (decline path only if needed), one small migration (the follow-up days setting).

Overlaps (checked 22 Dec 2026): item 123 PR 2 is live (the card is `js/waiting-on-us.js`). Item 162 also adds to the top of `home.html`: same batch, build 161 first. Jasper's PR 935 (item 157) bumps one `?v=` on `inbox.html`: a one-line clash at most. Item 7 (SMS, waiting on yes) touches `inbox.html`.

Kind: feature into `staging`; small migration (a setting column), no RLS change; no money, stock or payroll.

Size: medium, about 2 hours, one PR.

Test on staging: sales@staging.test. Inbox > Mine: see the two groups; Settings > Inbox: change the follow-up days; archive a job and see its threads leave Mine. Real client emails need the Gmail key entered in Settings on the staging site; without it the build chat seeds a few `email_threads` rows on staging to test with.

Simpler: nobody has to remember which clients they are waiting on or keep their own list; threads leave Mine by themselves when the job is archived. Adds one setting (follow-up days), kept as data so it can change without a build.

Best model: Opus 5.5, effort high, because it is mostly page code with one setting column, no money, stock or RLS.

**Changed while building:** a client email nobody has answered stays open when its job closes, so a question is never filed away; emails tagged to a quote close with the job made from it; Extend on a quote brings its emails back.
