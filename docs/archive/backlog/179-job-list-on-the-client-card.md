# 179. Every job on the client card

**Status:** Built 23 Dec 2026, on `staging` for release night. What was built: spec A47. No migration.

**Stage:** on staging
**By:** Cooper

**Order:** ahead of Jasper's PR 935 on Cooper's yes, 23 Dec 2026.

**The problem (Cooper, 3 and 9 Dec 2026, records 727922d2 and dfe06cd4):** "when opening a clients job card i want to be able to see all their jobs, active and completed", "so I can find a job easily if I only know the name of the client".

**What exists:**
- `clients.html`: the list on the left, the open client's edit form on the right (item 77). The form shows only a job count beside each site. Pricing roles only.
- The top bar search finds jobs by the client name typed on the job, a few at a time. 12 jobs carry a different name from their client card, so it can miss them. The card goes by the link (`projects.client_id`), which 204 of 206 jobs and quotes have.
- 849 clients, 114 with a job or quote. Most have one; ZASK has 19 (10 active, 9 finished), Ocean Blue 12.
- Any quote not yet approved is a row with no J number. An approved quote stays as its own row beside the job it became (`source_quote_id`, 9 today).

**Plan (Cooper, 22 Dec 2026: "an expandable tile so it isn't too in your face"):**
1. **One slim Jobs tile** at the top of the open client, under the name and above the details form, which keeps its full width. New file `js/clients-jobs.js`, loaded when the first client is opened. It uses the app's fold (`details.po-fold` in `style.css`); item 180 (mobile Home tiles) uses the same one, so both look and move alike.
2. **Closed (always how it starts, nothing remembered):** a top line "Jobs, 10 active, 9 finished" with + New quote and the arrow, and under it one row, the newest active job, which opens that job. No active job: the newest open quote, else the newest finished job.
3. **A client with one job or quote:** the tile is just that row, no arrow.
4. **Open:** Active jobs, then Quotes (open ones), newest first, then Finished (Complete, Archived and declined) folded inside with its count. About 8 rows high, then it scrolls inside itself.
5. **One row per job:** J or Q number, name, stage in the Jobs page's own colours, "Booked Tue 5 Jan" when it has a coming booking, the site address under it. Tap anywhere to open the job; Back returns to the same client (the open client goes in the page address, `?id=`).
6. **Nothing shown twice:** an approved quote that became a job shows only as the job; merged jobs and quote alternatives are left out. A warranty job has a "Warranty" tag.
7. **A find box** in the open tile, only with more than 8 jobs: number, name, address.
8. **Counts on the client list** ("10 active, 9 finished"). The Clients search also finds a client by site address or by J or Q number; opened from a number, the tile starts open with that job highlighted (the one time it does not start closed).
9. **+ New quote** opens the new quote page with this client picked (`new-project.html?client_id=`, the way an email already does it).
10. **Site job counts are tappable:** "3 jobs" beside a site opens the tile showing only that site's jobs, finished ones too, with "Show all" to clear it.
11. **Unsaved changes are not lost:** leaving an edited client (a job, + New quote, another client, + New client) asks "Save changes to this client first?" with Save, Leave without saving and Stay. Only when something really changed. Save that fails stays put.
12. **Call and Email buttons** beside the client's name, from the saved phone and email; missing ones do not show.
13. A new client not saved yet has no tile. No jobs: "No jobs yet" and + New quote.

How: one read of `projects` with the client list gives the counts, the groups and the job count beside each site, so the read `openClientForEdit` makes today goes. Read in pages of 1,000 so none are cut off. Bookings come from the existing `jobs_list_facts` RPC (`next_booked`), for the open client's active jobs only.

Decided against: dollar amounts on the rows (the Statement line shows what they owe), sort and filter options, icons per job, photos or notes in the tile, changing the A to Z order of the client list.

**Done means:**
- Clients, open a client with several jobs: a closed tile of about two lines with the counts and the newest active job; tap it and the active jobs show, finished folded.
- Tap a job, then Back: the same client is open.
- A client with one job shows that job, with nothing to expand; a quote that became a job shows once.
- Search a J number in the Clients search and open the client: the tile is open with that job highlighted. A site's "3 jobs" opens it on those jobs.
- Change the phone number and tap a job: it asks to save first. Change nothing: it does not ask.
- + New quote opens with that client picked; Call and Email beside the name use the client's own details; a booked job shows its date.

Touches: `public/clients.html`, `public/js/clients-jobs.js` (new), `public/new-project.html`.

Overlaps: PR 935 (item 157, Jasper) changes `clients.html` (a "No marketing" tick in the same form, the list's badge line and three script versions), so build after it is on `staging`. PRs 877 and 629 change only a script version line there. The same three PRs also change `new-project.html`: look at that part again at the start of the build.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: medium, about 2 hours of chat build time, one PR.

Test on staging: sales@staging.test, Clients, open a client that has jobs; open the tile, tap a job, press Back; change the phone number and tap a job; then + New quote. No keys needed.

Simpler: nobody has to remember a J number, search job by job, or scroll the Jobs page to find a client's work; no retyping a client into a new quote; no losing an edit by tapping away; no opening a job to see when it is booked. The save question is the one extra step, and only when something changed: saving by itself would change invoices and Xero details nobody meant to change. No new setting.

Best model: Opus 5.5, effort high, because it is one page and one new file of known shape with no database change.
