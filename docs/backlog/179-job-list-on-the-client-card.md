# 179. Every job on the client card

**Status:** Planned 22 Dec 2026 (Cooper asked). Waiting on Cooper's yes. No migration.

**Stage:** waiting on you

**The problem (Cooper, 3 and 9 Dec 2026, records 727922d2 and dfe06cd4):** "when opening a clients job card i want to be able to see all their jobs, active and completed", "so I can find a job easily if I only know the name of the client".

**What exists:**
- `clients.html`: the list on the left, the open client's edit form on the right (item 77). The form shows only a job count beside each site. Pricing roles only.
- The top bar search finds jobs by the client name typed on the job, a few at a time. 12 jobs carry a different name from their client card, so it can miss them. The card goes by the link (`projects.client_id`), which 204 of 206 jobs and quotes have.
- 849 clients, 114 with a job or quote. Most have one; ZASK has 19 (10 active, 9 finished), Ocean Blue 12.
- Any quote not yet approved is a row with no J number. An approved quote stays as its own row beside the job it became (`source_quote_id`, 9 today).

**Plan:**
1. **A Jobs column on the open client**, new file `js/clients-jobs.js`, loaded when the first client is opened. Laptop: the details form in the middle, Jobs on the right, each scrolling on its own; on a window too narrow for three, Jobs sits above the form. Phone: Jobs first, the details below.
2. **Three groups, in this order:** Active jobs (open, newest first), Quotes (not yet approved, open), Finished (Complete and Archived, folded, with its count; open by itself when there is nothing else). Each heading has its count. Declined and archived quotes sit in Finished.
3. **One line per job:** J or Q number, name, the pipeline stage in the Jobs page's own colours, and the site address under it. Tap anywhere on the row to open the job; Back returns to the same client (the open client goes in the page address, `?id=`).
4. **Nothing shown twice:** an approved quote that became a job shows only as the job; merged jobs and quote alternatives are left out. A warranty job shows with a "Warranty" tag.
5. **A find box** over the jobs, only when there are more than 8: number, name, address.
6. **Counts on the client list:** "10 active, 9 finished" on each client's line, so the right one of two similar names is plain before opening it. The search box also finds a client by a site address or a job number.
7. **+ New quote** at the top of Jobs: opens the new quote page with this client already picked (`new-project.html?client_id=`, the same way a lead or an email fills it).
8. A new client that is not saved yet shows no Jobs column. No jobs: "No jobs yet" and the + New quote button.

One read of `projects` with the client list gives the counts, the groups and the job count beside each site, so opening a client asks for nothing more (the read `openClientForEdit` makes today goes). Read in pages of 1,000 so none are cut off as jobs grow.

Decided against: dollar amounts on the rows (the Statement line on the card already shows what they owe), a filter switch for active or finished (the groups do it), changing the A to Z order of the client list.

**Done means:**
- Clients, search a client, open them: every job shows without a click, active first, finished folded with a count.
- Tap a job: it opens. Back: the same client is open.
- A quote that became a job shows once, as the job.
- The client list shows active and finished counts that match the card.
- Search a J number in the Clients search: its client comes up.
- + New quote: the new quote page opens with that client picked.
- On a phone, Jobs is the first thing on the open client.

Touches: `public/clients.html`, `public/js/clients-jobs.js` (new), `public/new-project.html`.

Overlaps: PR 935 (item 157, Jasper) changes `clients.html` (a "No marketing" tick in the same form, the list's badge line and three script versions), so build after it is on `staging`. PRs 877 and 629 change only a script version line there. The same three PRs also change `new-project.html`: look at that part again at the start of the build.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: small to medium, 1 to 1.5 hours of chat build time, one PR.

Test on staging: sales@staging.test, Clients, open a client that has jobs; tap one, press Back; then + New quote. No keys needed.

Simpler: nobody has to remember a J number, search job by job, or scroll the Jobs page to find a client's work; no retyping a client into a new quote. No new switch or setting.

Best model: Opus 5.5, effort high, because it is one page and one new file of known shape with no database change.
