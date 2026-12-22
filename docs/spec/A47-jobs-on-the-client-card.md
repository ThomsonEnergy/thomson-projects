# A47. Every job on the client card (backlog item 179, built 23 Dec 2026, no migration)

Cooper, 3 and 9 Dec 2026: "when opening a clients job card i want to be able to see all their jobs, active and completed". Clients page (Sales, Finance, Admin); `public/js/clients-jobs.js`, the page keeps thin hooks.

- **The tile** sits under the client's name, above the details, and starts closed: the counts ("10 active, 9 finished"), + New quote, and one row, the newest active job (else the newest open quote, else the newest finished). Open: Active, Quotes, then Finished folded with its count, in a box that scrolls on its own. One job in all: just its row. None: "No jobs yet" and + New quote. A new client not yet saved has no tile.
- **A row** is the J or Q number, name, stage in the Jobs page's colours (`js/jobs-columns.js`), the next booking (`jobs_list_facts`, active jobs only) and the site address. The whole row opens the job. The open client is in the address (`?id=`), so Back returns to them.
- **Each piece of work once:** a quote that became a job shows as the job, a quote's options as the quote, a merged job as the one it went into. Finished is Complete, Archived or declined. A warranty job carries a Warranty tag.
- **Finding one:** a find box in the tile from 9 jobs. The Clients search also matches the office or site address and a J or Q number (a bare number from 3 digits); opened that way the tile is open with the job marked, and an old quote number marks the job it became. A site's "3 jobs" shows only that site's jobs, with Show all. The client list shows the same counts.
- **Unsaved changes:** opening a job, + New quote, another client or + New client from an edited form asks "Save changes to this client first?" (Save, Leave without saving, Stay). Only when something really changed; a save that fails stays on the form with the reason. Cancel closes the form without asking.
- **Call and Email** beside the name use the saved phone and email; Email opens the usual email window. + New quote opens `new-project.html?client_id=` with the client picked.
- **How:** one read of every client's jobs (pages of 1,000) with the client list gives the counts, groups and site counts, so opening a client no longer waits on a read.
- **Test clicks:** `scripts/steps/client-jobs.js` (needs a client with many jobs, see its first lines).
