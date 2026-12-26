# 168. Leads: archive, merge, auto-delete

**Status:** Approved 26 Dec 2026 (Cooper). Ready to build.

**Stage:** ready to build

**The problem (Cooper, 21 Dec 2026):** "Need to be able to mark a lead as ignore or something for spam enquiries. I had a client put in two enquiries so a merge function and a delete function might be useful too."

**What exists:**
- `leads.html` lists every enquiry with a phone or email (newest 200). A lead's `status` is only `new` or `converted`; nothing hides one or removes one (no delete policy on `leads`).
- A `new` lead nags until it becomes a quote or job: the Quotes page Leads tab (`quotes.html`, status new or blank), the 7am reminder (`remind-leads.js`, the same filter) and the New enquiries count on Leads.
- Live on 21 Dec 2026: 13 enquiries (9 converted, 4 new) and one double: two website enquiries on 17 Dec with the same email, one already a quote or job, the other still new and still nagging.
- Rows that point at a lead: `projects.lead_id` (blocks a delete), `site_inspections.lead_id`, `email_threads`, `lead_rewards` and `staff_bonuses` (`lead_id` set to blank).

**Plan (one PR, feature into `staging`):**
1. **Archive** (spam, wrong number, not for us, not going ahead): an Archive button on every enquiry row not yet a quote or job, and in the open lead. One tap opens three choices: Spam, Wrong number, Not going ahead. Saves who, when and why. The row leaves the list, and the lead drops off the Quotes Leads tab, the 7am reminder and the New enquiries count. **Bulk archive:** a tick box on each enquiry row and a Select all at the top of the list; with rows ticked, one Archive bar appears above the list (the same three reasons, one tap for all). Sales, Finance and Admin only; a row that is a quote or job is never ticked.
2. **Archived (n):** a folded section under Enquiries, like Site interest. Each row says who archived it, when, why, and "Deletes in X days" as a small pill: amber while 15 days or more are left, red at 14 days or fewer (counted down from 90). Put back sends it to New.
3. **Doubles spotted by themselves:** two enquiries with the same email, or the same phone (last 8 digits), show "Same person as the 17 Dec enquiry" on the row. The open lead shows one box with one button: Merge.
4. **Merge** (`lead_merge`, one database step, all or nothing, Sales, Finance and Admin): the app keeps the one that is already a quote or job, else the first one; nobody chooses. The other's message, answers and photos show on the kept lead under "Also sent, 17 Dec"; its site inspection, email threads and reward rows move across; blank phone, email or address on the kept one are filled from the other; when the kept one is already a quote or job, the second enquiry's words are added to that quote's or job's Notes. The other row is archived as Merged, with a link to the kept lead. Nothing is removed.
   Refused, with the reason on screen: both are already quotes or jobs (merge the jobs instead), or they came through different staff or client links (a bonus could change: archive the extra one instead).
5. **Automatic delete, no button:** a lead archived for 90 days is deleted by the minute tidy that already runs in `send-notifications.js` (the same run as `tidy_notifications()`). The check is one date comparison, so it costs nothing on the other runs. A lead linked to a quote or job (`projects.lead_id`) is never deleted, whatever its age. Each deletion writes one line to `lead_purge_log` (name, archived date, deleted date), so "where did that enquiry go?" has an answer.
6. Staff link KPIs (`staff_lead_stats`, leads sent) skip archived spam and wrong numbers. A real lead that said Not going ahead still counts as sent (item 131). A merged double counts once.

**Database (one migration, `20270203000000_lead_ignore_merge.sql`, number re-checked at build time):**
- `leads`: add `archived_by`, `archived_at`, `archive_reason` (spam, wrong_number, not_going_ahead, merged) and `merged_into` (uuid, foreign key to `leads`, with its index). Status `archived` allowed beside `new` and `converted`.
- `lead_archive(p_lead, p_reason)` and `lead_merge(p_keep, p_other)`: security definer, `is_pricing_role()`, search_path public, revoke from public and anon, grant to authenticated.
- `lead_purge_log`: id, lead_id, name, archived_at, deleted_at. RLS on: pricing roles read, `to authenticated`, plus the "Active staff only" rule.
- `purge_archived_leads()`: security definer, search_path public. Deletes archived leads older than 90 days that have no `projects.lead_id`, and writes each to `lead_purge_log` in the same step. Revoke execute from public, anon and authenticated; granted to nobody, since only the server's tidy run calls it.
- No delete policy on `leads`. Nobody can delete one by hand.
- `staff_lead_stats` re-made to skip spam and wrong numbers.
- No data changes. Safe to run twice.

**Code:** new `public/js/leads-tidy.js` (Archive with its three choices, bulk archive with ticks, Put back, the Archived list with "Deletes on", Merge with button to progress, old-link follow). `leads.html` loads it and gets three small hooks (row button, detail box, the folded section); no new inline code beyond the hooks. `send-notifications.js` gets one call to `purge_archived_leads()`. There is no Delete button anywhere.

**Why archive is still by hand (owner's rule, 9 Nov 2026):** spam, because a computer cannot be sure and a real customer hidden by mistake is a lost job; at about 3 enquiries a week one tap costs less than that risk. A double, because the same person can send two different jobs (solar now, a fault next month): the app spots it and picks the keeper, the person only taps Merge.
**Why delete is not by hand:** nobody should have to remember to clear the archive. The 90 days give time to change a mind, and the log keeps a record.

**Done means:**
1. Sales login, Leads: press Archive on an enquiry, pick Spam. It leaves the list, Archived (1) appears folded underneath, New enquiries drops by one, and the Quotes page Leads tab no longer shows it.
2. Open Archived, Put back: it is back in Enquiries as New.
3. Two enquiries with the same email both say "Same person as ..."; open one, Merge: one row left, the other's message under Also sent, and the other shows in Archived as Merged with a link to the kept one.
4. Any login, anywhere: no Delete button. An archived lead shows the "Deletes in X days" pill: amber, then red at 14 days or fewer.
5. `leads.html?id=<the merged one>` opens the kept lead.
6. On staging, a test lead archived 91 days ago is removed by the next tidy run and appears in `lead_purge_log`; a test lead linked to a job is still there.

Touches: `leads.html`, new `public/js/leads-tidy.js`, `send-notifications.js` (one call), migration `20270203000000_lead_ignore_merge.sql` (`leads`, `lead_archive`, `lead_merge`, `lead_purge_log`, `purge_archived_leads`, `staff_lead_stats`).

Overlaps: none. Checked 26 Dec 2026. Item 170 (live 22 Dec) is done and no longer shares `js/hold-confirm.js`, which this item no longer uses. PR 877 and older branches only bump a `?v=` number in `leads.html`. Items 166 and 167 do not touch these files; items 74, 103 and 112 that name `leads.html` are built.

Kind: feature into `staging`; migration yes; RLS yes (no delete policy on `leads`, a new log table, a purge function that deletes rows); money, stock and payroll no (the staff link count only, no bonus amounts). A copy of `leads` in `backups` before the production migration.

Size: medium, about 2 hours of chat build time, 1 PR. Owner time: the staging test, about 10 minutes.

Test on staging: the build chat adds one fake enquiry archived 91 days back (it must be removed) and one linked to a job (it must stay). Log in as sales@staging.test, then admin@staging.test, and do the Done means clicks.

Simpler: nobody decides when to clear the archive or deletes anything by hand; a double is merged in one tap; spam is out of the way in one tap, or a whole spam wave in one go (bulk archive). The one step still by hand is the archive tap, for the reason above.

Best model: Opus 5.5, effort high, because the migration and RLS change are small and fully specified; the automatic delete is checked on staging before release. Cooper can build it in his own chat.
