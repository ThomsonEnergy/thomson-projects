# 168. Leads: ignore spam, merge a double enquiry, delete

**Status:** Planned 21 Dec 2026 (Cooper asked). Waiting on the yes; Jasper builds it on Fable (Cooper, 22 Dec 2026).

**Stage:** waiting on you

**The problem (Cooper, 21 Dec 2026):** "Need to be able to mark a lead as ignore or something for spam enquiries. I had a client put in two enquiries so a merge function and a delete function might be useful too."

**What exists:**
- `leads.html` lists every enquiry with a phone or email (newest 200). A lead's `status` is only `new` or `converted`; nothing hides one or removes one (no delete policy on `leads`).
- A `new` lead nags until it becomes a quote or job: the Quotes page Leads tab (`quotes.html`, status new or blank), the 7am reminder (`remind-leads.js`, the same filter) and the New enquiries count on Leads.
- Live on 21 Dec 2026: 13 enquiries (9 converted, 4 new) and one double: two website enquiries on 17 Dec with the same email, one already a quote or job, the other still new and still nagging.
- Rows that point at a lead: `projects.lead_id` (blocks a delete), `site_inspections.lead_id` (deleted with the lead), `email_threads`, `lead_rewards` and `staff_bonuses` (`lead_id` set to blank).

**Plan (one PR, feature into `staging`):**
1. **Ignore** (spam, wrong number, not for us): a small Ignore button on every enquiry row not yet a quote or job, and in the open lead. One tap, no popup; the toast says Ignored and the row leaves the list. It drops off the Quotes Leads tab, the 7am reminder and the New enquiries count by itself (they only look at new leads). Saves who and when.
2. **Ignored (n):** a folded section under Enquiries, like Site interest: each row says who ignored it and when, with Put back (back to new).
3. **Doubles spotted by themselves:** two enquiries with the same email, or the same phone (last 8 digits), show "Same person as the 17 Dec enquiry" on the row. The open lead shows one box with one button: Merge.
4. **Merge** (`lead_merge`, one database step, all or nothing, Sales, Finance and Admin): the app picks the one that stays (the one already a quote or job, else the first one); nobody chooses. The other's message, answers and photos show on the kept lead under "Also sent, 17 Dec"; its site inspection, email threads and reward rows move across; blank phone, email or address on the kept one are filled from the other; when the kept one is already a quote or job, the second enquiry's words are added to that quote's or job's Notes. The extra row is removed; an old link to it (bell, search) opens the kept one.
   Refused, with the reason on screen: both are already quotes or jobs (merge the jobs instead), or they came through different staff or client links (a bonus could change: ignore the extra one).
5. **Delete:** Admin only, only from the Ignored list, hold to confirm (`js/hold-confirm.js`, MOTION move 2). For a test entry or a person who asks to be removed. The database itself lets only Admin delete, and only an ignored lead.
6. Staff link KPIs (`staff_lead_stats`, leads sent) skip ignored leads; a merged double already counts once.

**Database (one migration, `20270203000000_lead_ignore_merge.sql`, number re-checked at build time):** `leads.ignored_by` (with its index), `leads.ignored_at`, `leads.also_sent` (jsonb list of the merged rows, whole); `lead_merge(p_keep, p_other)` (security definer, `is_pricing_role()`, search_path public, revoke from public and anon, grant to authenticated); policy "Admin deletes ignored leads" (`to authenticated`, `(select is_admin()) and status = 'ignored'`); `staff_lead_stats` re-made with `status is distinct from 'ignored'`. No data changes. Safe to run twice.

**Code:** new `public/js/leads-tidy.js` (Ignore, Put back, the Ignored list, spotting doubles from the list already loaded, Merge with button to progress, Delete with hold to confirm, the old-link follow). `leads.html` loads it and gets three small hooks (row button, detail box, the folded section); no new inline code beyond the hooks.

**Why two taps are still by hand (owner's rule, 9 Nov 2026):** spam, because a computer cannot be sure and a real customer hidden by mistake is a lost job; at about 3 enquiries a week one tap costs less than that risk. A double, because the same person can send two different jobs (solar now, a fault next month); the app spots it and picks the keeper, the person only taps Merge.

**Not in this:** Ignore for call requests. If spam comes through the call booker too, it gets the same Ignore later.

**Added 23 Dec 2026 (Cooper, from item 17; Jasper to fold into the plan):** two more fixes on the same page, full wording in `docs/UX_REVIEW.md`:
- **130. Call requests:** the list shows every request ever, oldest first. Show the ones not called yet, newest first, with a folded "Done (n)" under them, and Mark as called changes that one row instead of loading the whole list again.
- **131. A lead that is not going ahead** has no way to close, so it stays New and keeps nagging. Suggested: the same button as Ignore with a reason (Spam, Not going ahead), so there is one way to clear a lead, not two. Only spam and wrong numbers should drop out of the staff link counts; a real lead that said no still counts as sent.

**Done means:**
1. Sales login, Leads: press Ignore on an enquiry. It leaves the list, Ignored (1) appears folded underneath, New enquiries drops by one, and the Quotes page Leads tab no longer shows it.
2. Open Ignored, Put back: it is back in Enquiries as New.
3. Two enquiries with the same email both say "Same person as ..."; open one, Merge: one row left, the other's message under Also sent; when the kept one is a quote, its Notes carry the second enquiry.
4. Admin login: in Ignored, hold Delete: the row is gone. Sales login: no Delete button.
5. `leads.html?id=<the merged one>` opens the kept lead.

Touches: `leads.html`, new `js/leads-tidy.js`, `js/hold-confirm.js` (reused, unchanged), migration `20270203000000_lead_ignore_merge.sql` (`leads`, `lead_merge`, `staff_lead_stats`).

Overlaps: item 170 (ready to build, 22 Dec 2026) makes `js/hold-confirm.js` first; reuse it. none. PR 877 (item 1) and two older branches only bump a `?v=` number in `leads.html`; Cooper's items 166 and 167 do not touch these files; items 74, 103 and 112 name `leads.html` but those parts are built.

Kind: feature into `staging`; migration yes; RLS yes (one new delete policy); money, stock and payroll no (the staff link count only, no bonus amounts). A copy of `leads` in `backups` before the production migration.

Size: medium, about 1.5 hours of chat build time, 1 PR. Owner time: the staging test, about 10 minutes.

Test on staging: the build chat adds two fake enquiries with one email and one junk one. Log in as sales@staging.test, then admin@staging.test, and do the Done means clicks.

Simpler: nobody scrolls past spam or gets the 7am nudge about a junk lead; nobody decides which double to keep or copies the second message across. Adds an Ignore button and a Merge button (why by hand: above); Delete is Admin only and tucked inside Ignored.

Best model: Fable 5.2, effort xhigh, because it adds an RLS policy and a migration with code in one go.
