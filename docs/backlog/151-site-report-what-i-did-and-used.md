# 151. Site report: what I did and what I used, asked at clock-out
**Status:** Built 17 Dec 2026 (PR 885 into `staging`), waiting on the owner's yes to the SQL (migration 20270121000000). Spec A43.

**Stage:** waiting on you

**Stage:** waiting on you

Owner, 16 Dec 2026: the crew find it hard to write down what was done and what was used, mostly on do and charge jobs with no scope of works; gear that is not in Stock cannot be put on the job; tasks may be the wrong place; "they need to be prompted what to say and what they used".

## What the last 30 days show (production, read only, 16 Dec 2026)

- 39 do and charge jobs worked, 104 person-days.
- The clock-out "Note" box (`project_field_notes`): used 0 times. Clock-in notes: 0 of 114.
- The crew write in the job Feed instead (21 of 39 jobs), materials as loose text (J7131: "20 meters of 6mm 2 core and earth, 2 32A circuit breaker, 3 20A Rcbos..."). None of that reaches the job's costs or the invoice lines.
- Stock used was logged on 8 of 39 jobs; 20 of 39 have no materials at all (no stock, no PO).
- 42 Stock items are waiting on a price; 125 of 302 Stock items have a count anywhere.

## Why it is hard today (from the code)

- What was done and what was used are asked in two places: an optional two-line note on "Before you go" (after clock-out, easy to tap past) and a separate "Did you take any stock?" popup, once per job per day. Otherwise the Used stock button is only on My Day while clocked in; there is nothing on the job page.
- The stock panel (`js/used-stock.js`) only knows two sources, a van or the Warehouse. Gear picked up from a wholesaler on the way has nowhere to go.
- Every line asks "Left in the van?", even for a part the app has never counted, and a new part asks "Left there" too. That is a stocktake question in the middle of a job.
- Consumables are left out of the search, and "Not in Stock? + Add it" sits below the list, so a search with no match reads as a dead end.
- Tasks are for what is still to do. Nothing on the job is the record of what happened on a visit.

## The plan

1. **One screen, "Site report", replaces the note box and the stock popup.** It opens by itself at clock-out on every job with a J number, and from a button on My Day and the job page at any time. Three prompts: What did you do? What did you use? Anything left to do?
2. **Talk or type.** A "Say it" button records the tech talking it through; Sparky turns it into tidy work-done lines, a list of what was used matched to Stock with quantities, and anything left to do, and asks about what is missing ("you said cable, how many metres?"). The tech checks it and taps Save. Typing works the same way. With no AI key or no signal it is the plain three boxes.
3. **Anything can go on the job.** Each used line has a source: the van, the Warehouse, or Bought for this job (matched to that day's PO on the job when there is one, otherwise the office is told a bill is coming). A part not in Stock is just its name and quantity, flagged Needs a price as now. "How many left?" is only asked when the app has a count for that part at that place. Nothing blocks the save.
4. **A crew writes one report.** The screen shows what crewmates already wrote today; "X is writing it up" is one tap. A do and charge job with time on it and no report for the day shows a red bar on that crew's My Day until one of them writes it.
5. **Site reports card on the job Summary:** one row per visit day (who, work done, used, left to do, photos), newest first. Left to do becomes tasks (or Next visit tasks) by itself. The Feed stays for talk.
6. **The invoice follows.** Used lines are already job costs (stock PO), so Invoice actual costs bills them; the "Work completed" note (`generate-invoice-notes`) reads the reports first.

## Answers (owner, 17 Dec 2026)

Required on do and charge jobs: yes. Voice through Sparky: yes. Client signature: no.

## What changed from the plan while building

- `po_create_stock_pull` is not changed: `site_report_save` fills in "left after" itself, so the two Warehouse callers keep their limit.
- A Bought line costs nothing on the job until the supplier's bill arrives (no double count); the office gets a notification instead.
- Tested in a browser against the staging database from a local copy of the pages (Netlify made no preview for PR 885), so Say it and Sort it out still need a run on the staging site, which needs the `anthropic` and `assemblyai` keys there.

## Questions asked

1. Should the report be required on do and charge jobs (red bar until done), or only asked?
2. Voice through Sparky: yes or no? (It uses the AI key; a few cents a report.)
3. Should the client sign the report on site when they are there (the note box has a Sign tick today, never used)?

## Done means

- Clock out of a do and charge job on a phone: the Site report opens, three prompts, no separate stock popup.
- Say "replaced the RCBO, used 20 metres of 6mm and an enclosure from Middys": the lines appear matched to Stock, the enclosure as Bought for this job, new parts flagged Needs a price, and it saves.
- Add a part the app has no count for: no "how many left" question.
- The job Summary shows the report; the job's Actual cost includes the parts; Invoice actual costs offers them and the Work completed note uses the report.
- A second person on the crew sees the first report and taps past in one tap.

## Footer

- Touches: `supabase-client.js` (clock-out step 3, `maybeAskUsedStock`), `project.html` (one card mount only), `my-day.html`, `used-stock.js`, new `js/site-report.js`, new function `site-report-read.js` with its prompt in `agents/prompts/`, `generate-invoice-notes.js`, new `js/site-reports-list.js`, `_shared/site-report-sort.js`, one migration (`site_reports` table, `site_report_save`, `site_reports_owing`); `used-stock.js` deleted.
- Overlaps: item 147 (variations signed on site, also on the tech's phone, different files), item 123 (walkthrough fixes, touches `my-day.html`), item 62 (`my-day.html`). Build after or with 123 if it has started.
- Kind: feature (into `staging`); migration yes; stock yes (backup before the production migration).
- Size: large (two days).
- Test on staging: log in as a tech, clock in to a do and charge job, clock out, fill the report by voice and by typing, then as admin open the job Summary and Invoice actual costs. Needs the AI key on the staging site.
- Simpler: the crew no longer choose between the Feed, tasks, the note box and the stock panel, or answer a stock count to log a part; the office no longer retypes Feed posts into costs. Still manual: the tech checks what Sparky heard before saving (it is money and stock, so a person confirms).
- Best model: Fable 5.1, effort xhigh, because it changes a stock function and a migration with code in one go.
