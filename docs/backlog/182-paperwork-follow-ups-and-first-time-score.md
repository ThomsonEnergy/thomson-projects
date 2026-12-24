# 182. Job sign-off record on the employee card

**Status:** Planned 24 Dec 2026 (Cooper), waiting on his yes. After 218.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Each person's own record from the clock-out checkpoint (218): all done, fair reason or should have been done, with the jobs behind it, on the KPIs tab of their card

**Where it came from:** Cooper, 21 Dec 2026 (record d6bc4c34) asked for a "complete first time" score per person; saved for later 22 Dec 2026. On 24 Dec 2026 he asked for the item 218 record "linked to each employee and recorded on the employee card", to track "if they are meeting or exceeding expectations". This plan replaces the first one: its part A (ask the crew from the invoice panels) is now item 218's Ask button and ready to invoice pill.

**What exists (checked 24 Dec 2026)**
- The employee card (`staff.html`) has a KPIs tab: hours, days and jobs, then KPIs typed in by hand. One has ever been added. Admin and Finance open anyone's card; each person can open their own, read only.
- Item 218 will keep, for each job and day, who was asked, each line done or with a reason, and what the office did about it. It is not built, so there is nothing to count yet.
- Last 30 days: 9 people, 180 person days on jobs, 97 job days. 218 asks one person a job a day, so that is at most about 97 answers a month across everyone, about 11 each and uneven (whoever leads most gets most).

**Mock-up:** `docs/mockups/182/employee-card-laptop.webp` (the test site's page with the new parts drawn in, figures made up).

## Plan

**What is counted**
1. **One count each time a person signs off a job at clock-out** (218's checkpoint). It ends as one of three:
   - **All done:** every line green.
   - **Fair reason:** something was not done and the office accepts why. Does not count against them.
   - **Should have been done:** the office says it was not good enough.
2. **The score is "31 of 34": all done plus fair reasons, over all of them.** A reason on its own is never a mark against someone, otherwise people would tick Done to look good.
3. **The office's one tap decides it.** In 218 the Sorted button becomes two: **Fair reason** and **Should have been done**. Still one tap, no extra step. Can be changed later; who and when are kept. Not looked at yet: it shows as waiting and is not in the score.
4. Something missing that is added before anyone in the office taps counts as a fair reason.
5. **Only the person who was asked is counted,** never the rest of the crew on that job. A job day nobody answered (hours typed later) goes to the one person 218's red bar is waiting on, and only once it is a week old.

**On the employee card, KPIs tab, at the top**
6. **Job sign-off:** the score, the three figures behind it, and month by month, for the last three months (or any dates).
7. **Every day they signed off:** newest first, with the job, what was missing, their reason, the office's question and their answer. A tap opens the job at that day. So a catch-up is about real jobs, not a number.
8. **What gets missed:** photos, tasks, materials, site report, CCEW, most first.
9. **Well done:** a button on the job's day record and on the card, one line of praise with the job. The person is told, and it stays on their card. This is the one that shows someone going past what is expected; the score alone only shows things missed.
10. **A KPI that fills itself in:** + Add KPI gets "Job sign-off" as a choice. Set the target and dates, and the app works out the result and Met or Not met. KPIs typed by hand stay as they are.

**Meeting or exceeding**
11. For the first four weeks it only shows figures, no labels. Then one target in Settings (suggested: Meeting 90%, Exceeding 98% with at least one Well done in the three months).
12. Under 10 sign-offs in the dates picked: the count only, never a percentage or a label, because one bad day would swing it.

**Who sees what**
13. Admin and Finance: everyone. Each person: their own, on their card, with one line on My Day ("Job sign-off: 31 of 34"). Nobody else, Sales included; locked on the server.
14. **Team page, Admin and Finance:** one table, everyone by name (not ranked), with score, waiting and what they miss most. A tap opens the card.
15. It never writes a letter or a warning and never changes pay. No AI is used: it is a count.

**Before it goes live**
16. **The draft surveillance notice says TEops and AI are "not used to score, rate or rank individual staff"** (`policies/Thomson Energy Workplace Surveillance Notice and Computer Surveillance Policy.txt`, section 2; not sent to staff yet, item 9 and item 6). That line has to change to say job sign-offs are counted per person by the app, not by AI, and it goes through the same adviser review and 14 days' notice. The AI consent form's line stays true.
17. Tell the crew first, at a Monday meeting: what is counted, that a fair reason does not hurt, and that they can see their own.
18. Counting starts the day it goes live. No old jobs are scored.

**Not in this:** any bonus or pay. Item 154 (crew scorecard, quarterly team bonus) is Jasper's and can use this as one of its numbers. Its other figures (hours against the quote, call-backs, client reviews) join the same tab when that is built.

**Decided against:** a league table the crew can see; counting everyone who was on the job; points that go up and down (hard to explain, and "31 of 34" says it already); blocking an invoice.

**Questions for Cooper**
1. Sorted becomes Fair reason and Should have been done: yes? (Then it is added to item 218, so the record is right from its first day.)
2. Each person sees their own record: yes? (Suggested yes.)
3. Well done in: yes? (Suggested yes.)

**Migration (SQL shown to Cooper first):** a `verdict` on `job_wrapups` (if not already built in 218), new table `staff_well_dones` (person, job, note, by, at; the person reads their own, Admin and Finance read and add, "Active staff only", index on every foreign key), a `measure_key` on `staff_kpis`, and one function `job_signoff_record(person, from, to)`, which gives a person their own and Admin and Finance anyone's. The score is always worked out, never stored.

**Done means:**
- As staff, clock out of a job with everything done: your card, KPIs tab, goes up by one all done.
- Clock out with a reason: it shows as waiting. As admin tap Fair reason: the score counts it as good. Change it to Should have been done: the score drops and the job is in the list.
- Two people on the job: only the one who was asked has it on their card.
- As admin tap Well done on a job day and write a line: the person gets a notification and sees it on their card.
- Add a Job sign-off KPI at 90%: the result fills itself in and matches the card.
- A staff login opening someone else's card, or asking the server for their record, is refused. So is sales.

Touches: `public/staff.html` (one mount in the KPIs tab), `public/team.html` (one mount), `public/my-day.html` (one line), `public/js/signoff-record.js` (new), `public/js/home-attention.js` and `public/js/job-wrapup.js` (the two buttons, if 218 is already built), `public/settings.html` (one mount for the target), one migration.

Overlaps: item 218 (Cooper, waiting on his yes: makes the record this counts, so it goes first), item 204 (Cooper, building in `claude/amazing-bell-713nkd`: `staff.html`), item 154 (Jasper's, not planned: same tab later), items 6 and 9 (the staff notice).

Kind: feature into `staging`; migration yes; RLS yes; no money, stock or payroll.

Size: medium, 2 to 3 hours of chat build time, one PR.

Test on staging: staff@staging.test clocks out of a job with one thing missing and a reason; admin@staging.test taps Fair reason on Home, then opens Team, that person, KPIs; sales@staging.test is refused. No keys needed.

Simpler: nobody keeps a list of who had to be chased, and a catch-up opens with the jobs already there. Adds no step for the crew and none for the office (Sorted was one tap, this is one tap). Well done is a manual tap because only a person can give praise.

Best model: Fable 5.2, effort xhigh, because it is a person's score with RLS and a server function (Opus at max where the account has no Fable).
