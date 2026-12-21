# 161. My emails: my client conversations, who is waiting on who

**Status:** Planned 21 Dec 2026 from Cooper's Bugs & Updates idea "My client emails section" (record 19a9970c). Waiting on the yes.

**Stage:** ready to build

**By:** Cooper

**The problem (Cooper, 20 Dec 2026):** after replying from the Priority inbox there is no easy way to see when a client answers, or which clients have gone quiet.

**What exists (most of it):** `email_threads.assigned_to` (sending a reply claims an unclaimed thread), "I've got this / Take over / Not mine any more" and the assign picker, `last_direction`, `answered_at`, `is_done` (Done), the status line "X replied 2h ago, waiting on them", and threads linked to jobs (`inbox.html`, spec A18). "My inbox" on the Inbox is the person's own Gmail, so the new view needs another name.

**Plan:**
1. **"Mine" view on the Inbox** (`inbox.html`, the code in a new `js/inbox-mine.js`): every open thread assigned to me, in two groups. **Client replied** (they sent last) at the top, oldest first; **Waiting on client** (I sent last) under it, with how long ago. Each row shows the J or Q number; tap opens the thread with the reply box, as today. Reassign stays the existing picker.
2. **Follow up:** a thread waiting on a client for 3 working days turns orange with "Follow up". The 3 is a setting (Settings, Inbox), not a constant.
3. **Archiving by itself:** when a job is completed and archived, or its quote declined, its linked threads are marked Done; they stay on the job's Emails tab. The existing Done button is the manual archive.
4. **Home:** item 123 B4's "Waiting on us" strip shows "3 clients replied" for me and links to Mine, so it is one place, not two.

**Done means:**
- As Cooper, reply to a staging client email: it appears under Waiting on client in Mine.
- The client answers: it moves to Client replied, at the top.
- A thread left 3 working days shows Follow up.
- Archiving the job takes its threads out of Mine; they are still on the job's Emails tab.

Touches: `inbox.html`, `home.html` (strip count, with item 123 B4), new `js/inbox-mine.js`, `netlify/functions/archive-completed-jobs.js`, `email-actions` (decline path only if needed), one small migration (the follow-up days setting).

Overlaps: item 123 PR 2 (Cooper's, waiting on yes) builds the "Waiting on us" strip on `home.html` for unanswered Priority emails (B4): build this in that chat, straight after 123 PR 2. Item 162 also adds to the top of `home.html`. Item 7 (SMS, waiting on yes) touches `inbox.html`.

Kind: feature into `staging`; small migration (a setting column), no RLS change; no money, stock or payroll.

Size: medium, about 2 hours, one PR.

Best model: Opus 5.5, effort high, because it is a page build with a known shape.
