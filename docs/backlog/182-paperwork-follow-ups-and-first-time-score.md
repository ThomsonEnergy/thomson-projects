# 182. Job sign-off record on the employee card

**Status:** Draft PR. Waits on the staff notice.

**Stage:** waiting on you

**By:** Cooper

**Order:** build after item 218, in the same chat. Hold it off the live site until the staff notice is changed and its 14 days are up (point 16).

**Summary:** Each person's own record from the clock-out checkpoint (218): all done, reason given or chased, with the jobs behind it, on the KPIs tab of their card

**Where it came from:** Cooper, 21 Dec 2026 (record d6bc4c34) asked for a "complete first time" score per person; saved for later 22 Dec 2026. On 24 Dec 2026 he asked for the item 218 record "linked to each employee and recorded on the employee card", to track "if they are meeting or exceeding expectations". This plan replaces the first one: its part A (ask the crew from the invoice panels) is now item 218's Ask button and ready to invoice pill.

**What exists (checked 24 Dec 2026)**
- The employee card (`staff.html`) has a KPIs tab: hours, days and jobs, then KPIs typed in by hand. One has ever been added. Admin and Finance open anyone's card; each person can open their own, read only.
- Item 218 will keep, for each job and day, who was asked, each line done or with a reason, and what the office did about it. It is not built, so there is nothing to count yet.
- Last 30 days: 9 people, 180 person days on jobs, 97 job days. 218 asks one person a job a day, so that is at most about 97 answers a month across everyone, about 11 each and uneven (whoever leads most gets most).

**Mock-up:** `docs/mockups/182/employee-card-laptop.webp` (the test site's page with the new parts drawn in, figures made up).

## Built 25 Dec 2026 (draft PR into `staging`, spec A58)

As planned. What is left, in this order:

1. **The staff notice is one email (Cooper, 25 Dec 2026, draft v3):** `policies/Thomson Energy Job Sign-off Records Email.txt`. The whole notice is in it; each person replies to confirm they have read it. Date sent = the email's date, proof = the reply. The start date is at least 14 days later. The surveillance notice's section 2 no longer says nobody is scored. It covers every original feature; cut it back if Cooper drops any.
2. The adviser reads the notice with the rest of item 9, it goes to the crew, and 14 days pass.
3. Tell the crew at a Monday meeting (point 17), then merge the draft PR into `staging`. Counting starts the day after its database change runs live.

**Original features kept for now (Cooper, 25 Dec 2026).** He looked at a version with no score, then one with percentages only, then asked for all the original features back, to decide what stays. The built code never changed. Still to decide:

- Meeting, Exceeding and Under target, and the target in Settings: keep or drop.
- The side by side list on Team: he said "do not compare staff members", so drop it unless he says otherwise.
- "31 of 34, no chasing needed", or percentages for each thing (`docs/mockups/182/percent-card.webp`).
- Offered with it: a reason the office is happy with (item 222) counts as done; photos added later turn the day to all done; no notification for Well done (he finds notifications too busy).
- My Day: nothing when all is done. One amber line that opens, "1 job needs photos", with Add photos, only while something is missing (`docs/mockups/182/my-day-amber.webp`). It goes when the thing is added, the office ticks the reason, or 2 working days pass; an Ask keeps it until answered. Replaces the score line on My Day.

**Why the reasons are kept (Cooper, 25 Dec 2026):** the paperwork is an expectation of the role, so lazy reasons need following up. Every reason is already saved for good (`job_wrapup_items`, item 218). **Yes to both of these on the card (Cooper, 25 Dec 2026), planned, not to be built until he says:**

- **A Reasons list:** date, job, what was not done, their words, and how it ended: Happy with that, Followed up (Ask, with the answer) or Not looked at. The person sees the same list on their own card.
- **"Photos missed 3 times this month"**, a line at the top of the card from 3 times in a calendar month (Sydney). Photos, site report, tasks and CCEW are each counted on their own. A reason ticked Happy with that does not count, and one put right later comes off. "No materials used" with a reason is not a miss. No notification to anyone.
- A person decides if a reason is lazy, never AI. The notice email says missed work is followed up (v3).

Done means: 2 misses show no line and the 3rd does; ticking one as happy takes it away again; adding the photos later does too; the person sees the same list on their own card; another crew member cannot open it.

**Item 224, not now (Cooper, 25 Dec 2026: "just make it an email then, don't build yet"): send the notice from TEops and get it signed there.** TEops already has read and sign (`onboarding_documents`, `policy-update.html`, signed PDF, version, `signed_at`). Missing: who it was sent to and when, the email, the start date.
- Settings > Onboarding, a "Send to staff" button on a document: each active person gets the email with the whole notice in it, and the send date and time is kept per person. The start date fills in as 15 days after the last send and cannot be set earlier.
- They sign in TEops, as for the other policies. A list shows Sent, Signed, or Not signed for each person, with Send again (the first send date stays).
- The record does not show or count until the start date. Someone who has not signed is still notified: the sent date is what counts, the signature is proof they saw it. New staff get it with their onboarding, and their own record waits 14 days from their own send date.

**Item 223, planned, not to be built yet (Cooper, 25 Dec 2026): Happy client.** "+ Happy client" at the top of the job (in the ... menu on a phone): type what the client said, Save. Green box in Site reports, a Feed line, and Well done on the card of everyone with on-site time on the job. No notifications. The red bar "Is J7139 finished?" becomes "You missed some questions for J7139 on Wednesday. Answer now".

**Changed while building (Cooper, 25 Dec 2026):**

- **"No materials used" is an answer, not a miss.** With the photos and the report in, it counts as All done and is not in What gets missed. The words still show, and the office can still Ask. (Only one person a job is asked anyway, and parts in anyone's site report that day count.)
- **"Reason given" is plain, not amber,** so a good reason never looks like a mark. It never lowers the score.
- He asked if AI should read the reasons and sort the good ones. Not built: no reason costs anything, so there is nothing to sort, and the staff notice and the AI consent form both say AI is not used to score staff.
- An Ask only counts for a line that person was asked at that sign-off. A task given to someone else, or something that went missing on a later day, is no mark against them.

**Waiting on a yes (item 218's screens, already on the test site):** the same for the clock-out screen, the pill and Home, where "no materials" with a reason is still amber and still listed under Not done as expected.

**Worth deciding before then:** someone who never signs off (hours typed in later, the red bar left there, or the office clocked them out) has no sign-off, so nothing is counted for that day, good or bad. They show on Home as not signed off. If that turns out to be common, count those days too.

## Plan

**What is counted (Cooper, 24 Dec 2026: no extra admin, so nobody judges anything)**
1. **One count each time a person signs off a job at clock-out** (218's checkpoint). The app works out which of three it is from what already happened:
   - **All done:** every line green.
   - **Reason given:** something was not done, they said why, and nobody in the office needed to ask.
   - **Chased:** someone in the office tapped Ask about that day (218). The only one that counts against them.
2. **The score is "31 of 34, no chasing needed":** all done plus reasons given, over all of them. A reason on its own is never a mark against someone, otherwise people would tick Done to look good.
3. **Reasons are still counted and shown beside the score,** with what gets missed most and tasks that keep being moved, so someone who always has an excuse stands out without anyone marking it.
4. One job day is one chase, however many times they are asked. A small "Don't count this" on the ask takes it out of the score, for the rare ask that was not fair; nobody has to use it. A phone call does not count, because the app cannot know about it.
5. **Only the person who was asked at clock-out is counted,** never the rest of the crew on that job. An ask on an older job with no sign-off is not counted.
   A CCEW is never counted on an apprentice's or trade assistant's record: only a tradesman is asked for it (item 218).

**On the employee card, KPIs tab, at the top**
6. **Job sign-off:** the score, the three figures behind it, and month by month, for the last three months (or any dates).
7. **Every day they signed off:** newest first, with the job, what was missing, their reason, the question if they were chased, and their answer. A tap opens the job at that day. So a catch-up is about real jobs, not a number.
8. **What gets missed:** photos, tasks, materials, site report, CCEW, most first, and tasks moved more than twice.
9. **Well done:** a button on the job's day record and on the card, one line of praise with the job. The person is told, and it stays on their card. Only for when someone feels like it: no figure or label depends on it.
10. **A KPI that fills itself in:** + Add KPI gets "Job sign-off" as a choice. Set the target and dates, and the app works out the result and Met or Not met. KPIs typed by hand stay as they are.

**Meeting or exceeding**
11. For the first four weeks it only shows figures, no labels. Then one target in Settings (suggested: Meeting 90%, Exceeding 98%).
12. Under 10 sign-offs in the dates picked: the count only, never a percentage or a label, because one bad day would swing it.

**Who sees what**
13. Admin and Finance: everyone. Each person: their own, on their card, with one line on My Day ("Job sign-off: 31 of 34"). Nobody else, Sales included; locked on the server.
14. **Team page, Admin and Finance:** one table, everyone by name (not ranked), with score, reasons given and what they miss most. A tap opens the card.
15. It never writes a letter or a warning and never changes pay. No AI is used: it is a count.

**Before it goes live**
16. **The draft surveillance notice says TEops and AI are "not used to score, rate or rank individual staff"** (`policies/Thomson Energy Workplace Surveillance Notice and Computer Surveillance Policy.txt`, section 2; not sent to staff yet, item 9 and item 6). That line has to change to say job sign-offs are counted per person by the app, not by AI, and it goes through the same adviser review and 14 days' notice. The AI consent form's line stays true.
17. Tell the crew first, at a Monday meeting: what is counted, that a reason does not hurt, and that they can see their own.
18. Counting starts the day it goes live. No old jobs are scored.

**Not in this:** any bonus or pay. Item 154 (crew scorecard, quarterly team bonus) is Jasper's and can use this as one of its numbers. Its other figures (hours against the quote, call-backs, client reviews) join the same tab when that is built.

**Decided against:** a league table the crew can see; counting everyone who was on the job; points that go up and down (hard to explain, and "31 of 34" says it already); the office marking each reason fair or not (extra admin, Cooper 24 Dec 2026); blocking an invoice.

**Decided (Cooper, 24 Dec 2026):** no judging and no Sorted button, being chased is the only mark; each person sees their own record.

**Migration (SQL shown to Cooper first):** the asks come from 218's tables (plus a "not counted" mark on an ask); new table `staff_well_dones` (person, job, note, by, at; the person reads their own, Admin and Finance read and add, "Active staff only", index on every foreign key), a `measure_key` on `staff_kpis`, and one function `job_signoff_record(person, from, to)`, which gives a person their own and Admin and Finance anyone's. The score is always worked out, never stored.

**Done means:**
- As staff, clock out of a job with everything done: your card, KPIs tab, goes up by one all done.
- Clock out with a reason: it shows as Reason given and the score does not drop. As admin tap Ask on that line and Send: it turns to Chased and the score drops by one. Tap Don't count this: it goes back.
- Two people on the job: only the one who was asked has it on their card.
- As admin tap Well done on a job day and write a line: the person gets a notification and sees it on their card.
- Add a Job sign-off KPI at 90%: the result fills itself in and matches the card.
- A staff login opening someone else's card, or asking the server for their record, is refused. So is sales.

Touches: `public/staff.html` (one mount in the KPIs tab), `public/team.html` (one mount), `public/my-day.html` (one line), `public/js/signoff-record.js` (new), `public/settings.html` (one mount for the target), one migration.

Overlaps: item 218 (Cooper, waiting on his yes: makes the record this counts, so it goes first), item 204 (Cooper, building in `claude/amazing-bell-713nkd`: `staff.html`), item 154 (Jasper's, not planned: same tab later), items 6 and 9 (the staff notice).

Kind: feature into `staging`; migration yes; RLS yes; no money, stock or payroll.

Size: medium, 2 to 3 hours of chat build time, one PR.

Test on staging: staff@staging.test clocks out of a job with one thing missing and a reason; admin@staging.test opens Team, that person, KPIs (Reason given), then taps Ask on Home and looks again (Chased); sales@staging.test is refused. No keys needed.

Simpler: nobody keeps a list of who had to be chased, nobody marks anyone, and a catch-up opens with the jobs already there. Adds no step for the crew or the office. Well done and Don't count this are there for when someone wants them.

Best model: Fable 5.2, effort xhigh, because it is a person's score with RLS and a server function (Opus at max where the account has no Fable).
