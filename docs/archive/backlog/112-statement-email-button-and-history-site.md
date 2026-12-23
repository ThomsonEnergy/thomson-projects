# 112. Statement email button and history; site inspections that suggest

**Status:** Live. Part A 24 Nov 2026; parts B and C (PR 624), migration 20261222000000 on production.

**Stage:** live

**By:** Jasper

**Summary:** Statement email button and send history (bug fix), and site inspections that suggest instead of block: nothing required, many labelled photos, notes, tasks suggested from the answers, photos into the job's Photos tab with their labels, one checklist per proposal type

**Status in full (as written 3 Dec 2026):** Planned 24 Nov 2026, Owner's yes 24 Nov 2026 ("Yes build all"); part A live 24 Nov 2026; parts B and C on `staging` 24 Nov 2026 (PR 624), waiting for release night

**High lead time:** Y (part B only) · **Depends on:** None

**Was headed:** Statement email button and send history, and site inspections that suggest instead of block (planned 24 Nov 2026, waiting on yes)

Owner, 24 Nov 2026: "When we send Statement it shows the link in the email rather than a button. There is no history sending statements. Site inspections are too restrictive. The questions should be suggestions but we need more photos and label them then notes section to write stuff and also tasks so when we submit the inspection it prefills some tasks and shows the photos with their labels in the site photos tab. Also each proposal type should have different questions."

**What was found**

- The statement email (`public/js/client-statement.js`) types the statement address into the message. The invoice email passes the same kind of link as `quoteLink`, which the composer turns into a button. The statement never did.
- Every statement send is written to `activity_log` (entity `client`, action `statement_sent`; 2 rows on production) but no page reads client activity, so nobody can see it.
- Production has 7 site inspections: 3 in progress, 4 scheduled, none ever completed. Every item on the "Solar & Battery Install" checklist is required, each photo item takes one photo, and Mark complete stays grey until all are done. There is no notes box, no way to add a photo that is not on the list, no tasks, and the photos stay on the inspection page (never in the job's Photos tab). The checklist is picked by hand when the inspection is booked, and there are two: "Solar & Battery Install" and "General Electrical".

**Part A: statements (bug fix, into `main`, no migration). BUILT 24 Nov 2026, live.**

1. The statement email gets a "View and pay your statement" button, the same way the invoice email does. The address is no longer typed in the message.
2. The Statement line on the Clients page shows "Last sent 21 Nov to accounts@... by Jasper", with a History fold listing every send (date, who to, who sent it, the amount owing at the time). The invoice panel's Email statement button shows the same last-sent line beside it. Read from the activity log rows already being written, so the 2 sends already made show up.

**Part B: site inspections (feature, into `staging`, one migration). BUILT 24 Nov 2026 with part C, draft PR, the SQL waiting on its yes.** As built: the checklist tables gain `proposal_types`, the choice and short answer kinds, `task_when`, `task_text` and `fills_answer`; photos are in `site_inspection_photos`; `submit_site_inspection()` lands everything through `land_site_inspection()`; a trigger on `projects.lead_id` lands a lead's inspection when its quote is made (so no change to `leads.html` or `email-compose.js`); the page is `public/js/site-inspection.js`, the Settings editor `public/js/inspection-templates.js`. A photo or question two lists share (the switchboard on Solar and Battery) is asked once. Not built: working with no signal (the page needs a connection, as before).

1. **Nothing blocks Submit.** Every question and photo is a suggestion. Submit always works; what was skipped is listed quietly at the bottom ("Not done: Roof profile, Meter upgrade"), for the office to see.
2. **Photos.** Each suggested photo takes any number of pictures (camera or library) and they carry that label. "Add photo" at the bottom takes anything else with a label typed or picked from the checklist's labels. A label can be changed after.
3. **Questions.** Yes or No, a choice, or a short answer (metres, fuse size), each with an optional one line note. No question hides another one behind it any more: the photo that used to appear after a Yes is just a suggested photo.
4. **Notes.** One big notes box on the inspection, saved as typed.
5. **Tasks.** A Tasks list on the page. An answer can suggest a task (Meter upgrade needed: Yes gives "Apply for the meter upgrade"), ticked by default, and anyone can type more. On Submit the ticked ones become tasks on the quote or job.
6. **Submit** is one database step: the inspection is marked done, the tasks are made, every photo is in the job's Photos tab with its label as the name ("Inspection: Switchboard"), the notes are added to the quote's Internal notes, and any answer that is also a pre-quote question (roof type, supply, existing system, what must stay on in a blackout, built before 1990 and so on) fills that answer where it is blank. This replaces "Copy what it found into the pre-quote answers above". Running it twice adds nothing.
7. **An inspection on a lead** (no quote yet): the photos, notes and tasks wait on the inspection and land on the quote the moment the quote is made from the lead.
8. **One checklist per proposal type, picked by itself.** Booking an inspection from a quote or job no longer asks which checklist: it takes the one for the quote's type. Solar with Batteries as well gets the solar list and the battery list together. A lead still asks (the type is not known yet). Checklists stay editable in Settings > Inspection Checklists, with the new boxes: proposal type, answer kind, the task an answer suggests, the pre-quote answer it fills.
9. **The 7 open inspections** keep their answers and photos and open in the new page, where they can finally be submitted.

**Part C: the Service Work quote made general (owner, 24 Nov 2026: "the whole quote should be more general"; goes with part B, no migration)**

Today the Service Work type reads as a call-out for a fault: its questions are Urgency, "Fault or request" (example: a tripping circuit), "Repeat issue", and the job it makes gets "Photograph the fault and the repair". The email reader is told service work is "a repair, fault or small call-out".

1. Step 1 asks first **Kind of work**: Repair or fault, Upgrade or replacement, New install or addition, Maintenance or testing, Other. Then **What the client wants done** (the old "Fault or request" box under the same saved answer, so nothing already typed is lost; example text "6 new power points and an oven circuit"), When it is needed (the old Urgency choices), Power off OK, Parts or equipment to order, Induction, Site contact. "Repeat issue" shows only when the kind is Repair or fault.
2. The job's tasks follow the kind: "Photograph the work before and after" for everything; the root cause task only on a repeat fault.
3. The type's description on New quote reads "General electrical work: repairs, upgrades, additions and maintenance", the AI scope of works is told the kind of work, and the email reader's rule for picking this type is widened the same way.
4. The referral form's "Service work" choice already asks "What do they need?"; no change.
5. The type is called Electrical work on screen (owner, 24 Nov 2026); the saved value stays `service_work`.

**Suggested lists (all editable in Settings; owner to confirm or change)**

- **Solar.** Photos: property front; meter box, door open; meter and NMI; main switchboard, cover off; sub board; each roof face panels go on; roof sheet or tile close up; where the ladder goes; inverter spot; cable route, roof to inverter to board; existing system (panels, inverter nameplate); shading (trees, neighbours); power bill. Questions: roof type (fills the quote); roof safe to work on; storeys; single or three phase (fills the quote); main switch or service fuse size; room in the board for the solar breaker; switchboard upgrade needed (task); meter upgrade needed (task); service fuses needed (task); asbestos in the board or eaves (task); on a shed or carport; tilt frames needed; edge protection or scaffold needed (task); cable run inverter to board, metres; phone or Wi-Fi signal at the inverter spot.
- **Battery** (also added to a Solar inspection with Batteries as well). Photos: battery spot, wide; the wall and floor at the spot; what is within a metre (windows, doors, gas, hot water, aircon); inverter spot; gateway spot; main switchboard; meter box; existing solar inverter nameplate; cable route battery to board; power bill. Questions: where it goes (garage, outside wall, inside, shed); wall type (brick, fibro, timber or cladding, steel); in or beside a habitable room, exit or window (AS/NZS 5139); bollard needed (task); all in one unit; gateway needed; what must stay on in a blackout (fills the quote); whole home or chosen circuits; room in the board for backup, or an upgrade (task); cable run, metres; in full sun or weather (shade cover); Wi-Fi at the spot; existing solar inverter make and size (fills the quote).
- **Renovation.** Photos: property front; switchboard; meter box; each room being worked on; roof space and manhole; under the floor; existing wiring; the plans or a marked-up drawing; smoke alarms; anything to make good. Questions: built before 1990 (fills the quote); asbestos suspected (task); wiring type (TPS, rubber, cloth); switchboard upgrade (fills the quote, task); safety switches on every circuit; roof space access; under floor access; occupied during the works (fills the quote); other trades on site (fills the quote); smoke alarm upgrade (fills the quote); mains or three phase upgrade (task); points agreed with the client.
- **New Build.** Photos: the block or slab; builder's temporary supply; where the meter goes; the plans. Questions: plans supplied; new connection or Level 2 work needed (task); mains run, metres, overhead or underground; who digs the trench; stage of the build (slab, frame, lock-up); solar or EV provision; data and NBN.
- **Service Work and Quick Estimate** (one list, general electrical: owner 24 Nov 2026, "service work is for general electrical not always faults could be upgrades"). Photos: property front; the work area, wide; the work area, close up; switchboard, cover off; meter box; the equipment or its nameplate (what is there now, or what is being replaced); the cable route; access (roof space, under floor, height). A fault adds: the fault or damage. Questions: what we found on site; room in the switchboard for it, or an upgrade needed (task); safety switches on the circuits being worked on; cable run, metres; roof space or under floor access; ladder, lift or roof access needed; OK to switch the power off (fills the quote); parts or equipment to order (task); two people needed; hours it should take; asbestos (task); site induction (fills the quote); anything to make good after (patching, painting).

**Owner's answers (24 Nov 2026)**

1. Quick Estimate shares the general electrical list; New Build gets its own short list.
2. Yes to an off-grid list that joins a Solar inspection when the grid answer is Off grid: photos of the generator and its nameplate, the shed or plant room, the spot for the batteries and inverters, the run from the array to the shed; questions on the loads (pumps, welders, aircon, anything three phase), generator size and auto start, distance from the array to the shed in metres, phone signal on site, truck access.
3. The tasks an inspection makes go to the person who booked it.
4. Build with the lists as written; the owner edits them in Settings after.
5. The Service Work type is called **Electrical work** on screen (the saved value stays `service_work`, so old quotes are untouched).

No questions left on this item.

**Done means**

- Email a statement from the Clients page: the email shows a blue "View and pay your statement" button and no typed address; the button opens the statement.
- Back on the client: the Statement line reads "Last sent today to ..." and History lists it.
- Open a Solar quote, step 2, Schedule inspection: no checklist to pick. Open it: the solar list, nothing marked required.
- Take three photos under Switchboard and one under Add photo labelled "Dog on site"; answer Meter upgrade Yes; type a note; press Submit with most of the list skipped: it submits.
- The quote's Photos tab shows the four pictures named "Inspection: Switchboard" (three) and "Inspection: Dog on site"; its tasks include "Apply for the meter upgrade"; the note is in Internal notes; roof type on step 1 is filled.
- Schedule an inspection from a lead, add a photo and a task, submit, Create quote: both are on the new quote.

Touches: `public/settings.html` (the Inspection Checklists panel's code moves out to a new `public/js/inspection-templates.js`, nothing added inline), `public/project.html` (one line removed on step 2, no new code), `public/js/supabase-client.js` (`openScheduleInspectionPanel`, `findLinkedSiteInspection`), `public/site-inspection.html` (rewritten, its code in a new `public/js/site-inspection.js`), `public/js/client-statement.js`, `public/clients.html` and `public/js/invoice-actions.js` (`?v=` only), `public/js/email-compose.js` and `public/leads.html` (carry a lead's inspection onto the new quote), part C: `public/js/template-questions.js`, `netlify/functions/_shared/template-job-tasks.js`, `netlify/functions/generate-sow.js`, `netlify/functions/generate-scope.js`, `netlify/functions/extract-email-job.js`, one migration (next free number: `inspection_checklist_templates.proposal_type`; items gain answer kind, choices, task text, the pre-quote answer filled; `site_inspection_answers` gains text and note; new `site_inspection_photos`; `site_inspections` gains notes and tasks; `submit_site_inspection()`; the new lists seeded, the two old ones switched off).
Overlaps: none found on branches not yet merged into `staging` (the photo tag plan branches `docs/plan-photo-tags` are docs only). Item 99 (the quote saves itself) also works on the quote steps in `project.html`; this build removes one line there.
Kind: part A bug fix into `main`, no migration. Part B feature into `staging`, migration yes; money, stock, RLS or payroll: RLS yes (one new table), so the SQL is shown for a yes first. No existing row changes except the two old checklists being switched off, so no backup.
Size: part A small; part B large.
Test on staging: the Admin test login; the clicks are the Done means list. No keys needed (the statement email needs Gmail on staging to actually send; the button shows in the composer's preview either way).
Simpler: nobody picks a checklist, nobody is stopped by a missing photo, nobody copies inspection answers, photos or follow-ups onto the quote by hand, nobody wonders whether a statement went. No toggle or manual step added.
Best model: Fable 5.1, effort xhigh, because part B is a migration with a new table, RLS and a database function plus code in one go.
