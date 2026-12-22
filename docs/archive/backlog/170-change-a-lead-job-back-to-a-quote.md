# 170. Change a job made from a lead by mistake back to a quote

**Status:** Built 22 Dec 2026 (Cooper), on `staging` in PR 1041, goes live on release night. Spec A03.

**Stage:** on staging

**By:** Cooper

**The problem (Cooper, 22 Dec 2026):** "I had a lead come in and accidentally said create job instead of quote. Is there a way to convert it back to a quote?" J7143 (battery add-on) was made a job by one click on the lead.

**What exists:**
- `leads.html` `createJobFromLead()`: one click, no form. Makes the client (when no client has the lead's email or phone), a do and charge job with its J number and an empty Labour & Materials stage, and marks the lead converted.
- No way back. The job's stage list hides the quote stages (`js/job-stage.js`), and Job type (`js/job-type.js`) only switches how it is invoiced. The only way out is Dev Mode (admin and its password), Jobs, tick, Delete selected. Then Create quote makes a second client unless someone picks the first one in the client search (`new-project.html` never picks one by itself).
- Live on 22 Dec 2026: 10 leads turned into work, 7 jobs and 3 quotes. So the buttons stay where they are: making Create quote the main button would only move the mistake to the other side.

**The plan:**
1. **Change to quote** on the job Summary, beside Job type (`js/job-type.js`). It shows only on a job that came from a lead, not from a quote, with nothing on it yet: no time, bookings, supplier bills, POs, invoices, stock, stage lines, photos, documents, tasks, field notes, site inspections, linked emails or client messages. Sales, Finance and Admin (the roles that see Leads).
2. Hold the button for a second (hold to confirm, `docs/MOTION.md` move 2; let go early and it drains back, no popup). It removes the job and its empty stage with `deleteProject()` (which checks again), puts the lead back to New, and opens the quote form filled from the lead, the same as Create quote.
3. **A quote from a lead picks its client by itself** (`new-project.html`): the client with the lead's email or phone, the same lookup Create job uses, shown as "Using existing client: ...". The client the mistake made is reused, never doubled, and a returning customer's enquiry no longer makes a second client either.
4. **Hold to confirm built once**, as `public/js/hold-confirm.js` plus its fill in `style.css`, so item 168's Delete and later deletes reuse it. `docs/MOTION.md` notes it as built.

J7143 is left as it is (Cooper, 22 Dec 2026): it was checked empty on 22 Dec, and once this is live Change to quote is used on it, as long as nothing has been put on it by then.

Once anything is on the job, the button is not shown: by then it is a real job, and the Dev Mode delete stays the way out. The J number used by the mistake is not reused (a gap, as with any deleted job).

**As built (22 Dec 2026):** `js/hold-confirm.js` already existed (live 22 Dec, PR 1001), so it is reused as it is and `style.css` is not touched. New `js/lead-client.js` holds what `leads.html`, `new-project.html` and `js/job-type.js` share about a lead. The button also stays hidden once anyone has typed on the job (notes, address, phone, email, scope), moved it past booking, or made another job or quote from the same lead. The client is matched by email first (capitals ignored), then phone. Create job no longer fails on a lead with no AI summary. J7143 was already gone from the live site on 22 Dec. Known: an incident report filed on the job is not seen by a Sales login's check (only Admin and Finance can read those).

**Done means:**
1. Admin login, Leads, a New enquiry, Create job: the job Summary shows Change to quote beside Job type. A job made from a quote, or one with an hour logged, does not show it.
2. Hold Change to quote and let go halfway: it drains back and nothing changes. Hold the full second: the quote form opens filled from the lead and says "Using existing client: <name>".
3. Save the quote: Leads shows the enquiry Converted and it opens the quote; the J number is gone from Jobs; Clients has one client for that person, not two.
4. A New enquiry whose email matches an existing client, Create quote: the form picks that client by itself.

Touches: `project.html` (only the `?v=` of `job-type.js`), `style.css` (the hold fill), `new-project.html` (lead prefill picks the client), `js/job-type.js` (the button, its checks, the undo), new `js/hold-confirm.js`, `docs/MOTION.md`, spec A03.

Overlaps: none that clash (checked again 22 Dec 2026). Item 168 (Leads ignore, merge and delete, left for Jasper to build on Fable) reuses `js/hold-confirm.js`: this build makes it first. Item 167 A and B are live; Jasper's item 169 (planned) changes only a `?v=` line in `project.html`, as this does. PRs 935 (Jasper's) and 877 only bump `?v=` numbers in `new-project.html` and `leads.html`.

Kind: feature into `staging`; migration no; money, stock, RLS and payroll no (it removes only a job with nothing on it).

Size: small, about 1 hour of chat build time, 1 PR. Owner time: the staging test, about 5 minutes.

Test on staging: admin@staging.test, then the Done means clicks.

Simpler: nobody needs Dev Mode, an admin password or a chat with Claude to undo a wrong click, and nobody has to remember to pick the client in the search. Adds one button, shown only while it can do no harm; it cannot be automatic because the app cannot tell a wrong click from a real job.

Best model: Opus 5.5, effort high, because it is a small feature with a known shape and no migration, money or stock.
