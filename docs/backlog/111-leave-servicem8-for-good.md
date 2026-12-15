# 111. Leave ServiceM8 for good

**Status:** Planned 24 Nov 2026, five answers in, waiting on the yes to build (draft PR 607).

**Stage:** waiting on you

**Summary:** Leave ServiceM8 for good: every Work Order job, every quote and every Completed job brought across in one run (Completed ones land Archived under their old ServiceM8 number with photos, documents, labour, notes and line items), a check report that proves nothing is missing, then cancel ServiceM8

**Status in full (as written 3 Dec 2026):** Planned 24 Nov 2026, five answers in, waiting on the yes to build

**High lead time:** N · **Depends on:** Owner marks unwanted jobs Unsuccessful in ServiceM8 first and sorts the phone before cancelling

**Was headed:** Leave ServiceM8 for good (planned 24 Nov 2026, waiting on yes)

Owner, 24 Nov 2026: "I want to stop paying for sm8. We will change all the jobs we don't want to move over to unsuccessful so don't bring them but quotes and jobs come over as quotes and jobs and completed jobs should come over as archived jobs so we can still see all the photos and docs and labour ect that is on them for reporting or going back to later if the customer asked."

**Today (spec A27):** Settings > ServiceM8 Import brings open Work Order jobs and open quotes from the last 6 months, ticked one at a time on a review screen, then copies photos, documents, check-ins (as time already paid) and checklists in a background run. Completed jobs are not brought at all, and older quotes are left behind.

**The plan:**

1. **One run, no ticking.** A "Bring everything across" button on the same screen. The rule is ServiceM8's own status: Unsuccessful and deleted jobs stay behind; Quote comes as a quote (every one, the 6 month limit goes); Work Order comes as a job (as now); Completed comes as an Archived job. Already imported jobs are skipped, so it can be run again any time up to the day ServiceM8 is cancelled.
2. **Completed jobs land Archived under their old number.** TEops J numbers start at 7000 and ServiceM8's are below that, so a Completed ServiceM8 job #4809 becomes J4809 (the Archived stage gives out no new J number, so the importer sets it). Search "4809" finds it. Lettered claim jobs (4515A) fold into the main job as now. Each one carries its line items, notes, client and site, STCs, completed date, photos, documents, ServiceM8 invoice PDFs (Invoices tab, "From ServiceM8") and check-ins as time already paid.
3. **Archived means finished, nothing fires.** Invoiced in full as an imported claim (Left to invoice $0, nothing can be invoiced twice), no invoice rows, no Xero push, no payroll, no notifications, no review request, no lead reward, no payment reminder, no client email. Each of those is checked in the code before the first run, not assumed. Imported time stays out of Timesheets and KPIs as now but counts in job costs for reporting.
4. **Clients match themselves.** Same ServiceM8 company id, or the same name with the same email or phone, is the same client; no match makes a new client. Only the unsure ones are listed for one pick each.
5. **Runs by itself to the end.** The job import and the file copy work through the list in the background and carry on from where they stopped (ServiceM8 limits calls per minute and per day, so a few thousand photos take a night or a weekend). A progress line on the screen: jobs done, files done, files failed with the reason.
6. **A raw copy of everything.** Every job's full ServiceM8 record (job, lines, notes, payments, contacts, check-ins) is also saved as a file in storage, so a field we did not map is not lost when the account closes.
7. **A check report before cancelling.** ServiceM8 counts against TEops counts: jobs by status, files per job, hours per job, clients; anything missing listed by number. Completed jobs still owing money in ServiceM8 are listed (their invoices are already in Xero, which is where they get chased after the cancel). ServiceM8 is only cancelled when this report reads zero missing.
8. **The dry run comes first.** Before anything is written it shows how many jobs of each status, how many files and roughly how big, so the storage cost and the run time are known up front.

**Outside the import, before cancelling (owner steps, listed in the cutover checklist the build writes into `docs/`):** disconnect ServiceM8 from Xero; ServiceM8 Pay deposits still unallocated in Xero (`docs/BUSINESS_FACTS.md`); anything still pointing at ServiceM8 (website or email booking links, recurring jobs, forms); download ServiceM8's own data export as a second copy; cancel on the billing date.

**Owner's answers, 24 Nov 2026 (no questions left, waiting on the yes to build):**
1. Calls: "Yes we will organise the phone before canceling sm8". An owner step on the cutover checklist, not part of the build.
2. Clients: "All clients". Every active ServiceM8 client comes across, with or without a job, matched to an existing client the same way (point 4) so nobody is doubled. Item 110 (merge two clients) is the tidy-up for any doubles that are already there.
3. Old quotes: yes, every quote not marked Unsuccessful, however old.
4. J number: yes, ServiceM8 #4809 is J4809.
5. Client portal: "Yes but as default have it unticked but show all invoices". The archived jobs show in the client's portal; their photos and documents come across not shared (the share tick off on every one, staff tick what the client should see); every ServiceM8 invoice PDF on the job shows to the client without a tick.

**Done means:**
- The dry run shows a count for Quote, Work Order and Completed, and zero Unsuccessful.
- After the run, the Archived folder on Jobs holds every Completed ServiceM8 job, and searching an old ServiceM8 number opens it.
- An archived job shows its photos, documents, ServiceM8 invoices, Time tab hours and notes, shows $0 left to invoice, and has no Invoice button that can bill it again.
- In the client portal, a client sees their archived ServiceM8 job and every ServiceM8 invoice on it, and none of its photos or documents until a staff member ticks one as shared.
- A ServiceM8 client with no job is on the Clients page once, not twice.
- No email, text or notification went to any client or staff member from the run, and nothing new appeared in Xero.
- The check report reads zero missing jobs and zero failed files.
- Running it a second time adds nothing.

Touches: `public/sm8-import.html`, `netlify/functions/_shared/sm8-import.js`, `netlify/functions/sm8-import-jobs.js`, `netlify/functions/sm8-import-preview.js`, `netlify/functions/sm8-import-lines.js`, `netlify/functions/sm8-copy-attachments-background.js`, `netlify/functions/_shared/sm8-labour.js`, a new background function for the whole run and a new check report function, one migration (run progress table, completed date and raw copy path on `projects`, additions only), `public/projects.html` and `public/js/global-search.js` only if the old number does not already search, `docs/PROJECT_SPEC.md` A27; the client portal's job and invoice functions (`_shared/portal-session.js` and the portal page) so ServiceM8 invoice PDFs show there. Not `project.html` or `settings.html`.
