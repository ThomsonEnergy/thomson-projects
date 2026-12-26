# 233. Safety paperwork

**Status:** Planned 26 Dec 2026 (Jasper), waiting on his yes. Not built.

**Stage:** waiting on you

**Summary:** Safe work method statements, tickets and the safety policies held in TEops, so a principal contractor or a tender panel can be shown them

**Where it came from:** Jasper, 26 Dec 2026, while the capability statements were written: "No safety culture, everything is in TEops, if we need something then add it in." The statements say each task has a safe work method statement, all field staff hold working at heights and CPR with low voltage rescue, and incidents are recorded. TEops cannot show any of that today. Two dates need it: the package for the WA FIFO work (`docs/WA_FIFO_WORK.md`, about 6 Feb 2027) and the council's VendorPanel profile, which asks for a WHS policy and a sample safe work method statement (`docs/GROWTH_PLAN.md` 3.3, from 11 Jan 2027).

## What is missing (checked on production, 26 Dec 2026)

- No WHS policy, drug and alcohol policy or fitness for work and fatigue policy among the required sign-offs. Item 9 already lists them as policies to write; this item does not write them twice.
- No safe work method statements anywhere in TEops.
- Tickets: profiles hold only electrical licences and white cards. Working at heights, CPR with low voltage rescue, elevated work platform and first aid are held but not recorded.
- The incident register is empty: the lost time injury of October 2026 was never entered.
- One electrician's WA licence is not on his profile.

## Plan

**Part A, no build, this week.** Each person adds their own tickets with the expiry date and a photo (My profile, Licences). Jasper enters the October injury in the incident register. If the list of licence types has no entry for a ticket, add the types in Settings (data, not code).

**Part B, the policies.** WHS, drug and alcohol, fitness for work and fatigue: written under item 9, then loaded as required sign-offs the same way as the notice in item 157. Jasper reviews the wording; the drafts come from this item's chat.

**Part C, safe work method statements.** A statement is a saved template: the task, the hazards, the controls, the protective gear and who is in charge. Templates live in Settings. A job picks up the statements for its type of work by itself. Each person signs on to them from My Day the first time they clock on to that job, and the signed statement prints as a PDF for the principal contractor. First templates: work on roofs and at heights, switchboard work and isolation, room refurbishment electrical, test and tag, battery installs.

**Part D, the share link.** The licences and insurance link also carries each person's tickets and the job's signed statements, so one link is the whole pre-start package.

## Done means

1. A person adds a working at heights ticket on their profile and it shows on the shared link with its expiry date.
2. Staff see the WHS and drug and alcohol policies as required sign-offs at their next login.
3. A new solar job shows the roof and switchboard statements without anyone attaching them.
4. A crew member clocking on to that job is asked to sign on to its statements once, and not again.
5. The signed statements open as one PDF from the job.
6. The October 2026 injury is in the incident register with its investigation.

## Open questions

1. Who writes the statements: drafts from this chat for Jasper to correct, or a safety adviser?
2. Signing on: does an unsigned statement stop the clock-on, or only warn?
3. Pre-start and toolbox records for our own jobs too, or only where a site asks?

Touches: `public/my-day.html`, `public/share-licences.html`, `public/js/licence-share.js`, `netlify/functions/get-licence-share.js`, a new Settings tab file, a new migration (statement templates and sign-ons)
Overlaps: item 9 (the policy wording) and item 157 (required sign-offs) for part B. No open branch on these files on 26 Dec 2026.
Kind: feature (into `staging`); migration yes; money, stock or payroll no; new tables with RLS yes.
Size: Large, 4 to 6 hours over 2 PRs (part C first, then D). Part A is an hour of the crew's own time, no build.
Test on staging: the admin login to make a template, a crew login to clock on and sign. No keys needed.
Simpler: nobody attaches a statement, chases a ticket date or builds a safety pack by hand. It adds one sign-on tap per person per job, which cannot be automatic because the signature is the point.
Best model: Fable 5.2, effort xhigh, because it adds tables with RLS and a public link in one go.
