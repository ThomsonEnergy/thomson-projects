# 198. Edit a saved Site report

**Status:** Approved 23 Dec 2026 (Cooper). Build 4 of 4, with item 202: goes to ready to build once item 197 is on `staging`.

**Stage:** planned

**By:** Cooper

**Check this plan before building (Cooper, 23 Dec 2026).** It was planned on Opus 5.6 at medium effort and is to be built at high or above, so read it as a careful draft, not as settled fact. Before writing any code: read the pages, functions and tables it names on `staging`, and check that the files are right, nothing on the live page is missing, the figures and sums still hold, and the Done means can really be clicked. Look hardest at: putting stock back and re-costing a line, twice-tapped saves, lines already invoiced, and item 169's save as it was really built. Fix small slips in this file and carry on. If something changes what people see, a price, stock or hours, tell Cooper in plain words and wait for his answer. What he decided stands.

**From Cooper, 23 Dec 2026:** "I would still like the option to edit a report after it has been saved. Someone might remember something later on and want to change something."

**Today:** a saved report (built 151, spec A43) cannot be changed. The only way to add something is a second report through "+ Site report". A wrong amount has to be fixed on the Stock PO by hand.

**Plan:**

1. **Edit** on each report on the job's Site reports card. It opens the same Site report screen with everything filled in, and Save changes in place of Save report.
2. **All three parts can change:** what you did, what you used (more, less, a part added, a part taken off, a different place) and what is left to do.
3. **Stock and the job cost follow by themselves,** in one database function, all or nothing. Less used: the difference goes back where it came from and comes off the job. More used: the difference is taken and costed. Only the difference moves, never the whole report again. Uses item 169's own pieces (`count_took`, `_site_report_po_line`, the sum in `_site_report_uncount`), not a second copy.
4. **The line says what will happen** before saving ("Was 18 m: 6 m goes back to My van").
5. **Left to do:** a new line makes an on site task; a removed line takes its task away only if nobody has ticked or changed it.
6. **Who changed it and what it said before** are kept, shown as "Changed by ..., 5:10 pm" on the card.
7. **What stays put:** a part already invoiced to the client cannot be changed here. The words still can, and the office gets a notification with what was asked for. The same when the Stock PO line was changed by hand. Cable off a drum asks the metres left on that drum again.
8. With two reports on one job and day, a save runs item 169's combine again. A double up the office already settled is not reopened.

**Settled (Cooper, 23 Dec 2026):**

1. Who can edit: the person who wrote it, and the office (Admin, Finance, Sales).
2. For how long: two weeks for the crew, the same as writing one late; the office any time until it is invoiced.

**Done means:**

1. As the tech who saved a report with 18 m of cable, tap Edit, make it 12 m, Save changes: the card says 12 m, the van count is up by 6 m and the job's cost is down by 6 m.
2. Add a forgotten RCBO the same way: one comes off the van and one is costed, and the cable does not move again.
3. Tap Save changes twice on bad signal: it changes once.
4. A part already on an invoice: its amount cannot be changed, the words can, and the office gets a notification.
5. Another tech who did not write it sees no Edit button.
6. The card shows who changed it, and the report as it was before can be opened.

Touches: `public/js/site-report.js`, `public/js/site-reports-list.js`, `public/js/supabase-client.js` (`?v=` only), `public/project.html` (`?v=` only), `public/my-day.html` (`?v=` only), `netlify/functions/site-report-combine-background.js`, a new migration (`site_report_edit`, a table for old copies with RLS).

Overlaps: item 169 (Jasper, on `staging`): build on its copy on `staging` of `site-report.js` and `site_report_save`. Item 197 (Cooper) also changes `site-report.js`: one after the other. 197 does not wait for this.

Kind: feature into `staging`; migration yes; stock and job costs yes, RLS yes: backup before the production migration.

Size: medium to large, about 3 hours of chat build time, 1 PR.

Test on staging: tech login, open a job, Site reports, Edit, change an amount; then admin login for the job's cost and the van's count. No keys needed for the edit itself.

Simpler: nobody has to write a second report or ask the office to fix a PO when they remember something later. Adds no switch.

Best model: Opus 5.6, effort xhigh, because it moves stock and job costs in one database function (Cooper chose Opus, 23 Dec 2026; item 202 has the extra checks).
