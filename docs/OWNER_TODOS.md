# Owner to-dos

Short steps only the owner can take: things to click on features that are already built, and outside accounts with a long wait. Strike a line when it is done. A chat that ships something with an owner step adds the line here in the same PR.

Live progress on the outside accounts (D-U-N-S, Apple, Twilio, Telstra, Google Workspace) is in `docs/EXTERNAL_ACCOUNTS.md`.

## Left over from shipped items

- **Item 143, leave counts working days only (live 15 Dec 2026).** (1) On the first push with Christmas leave in it, read the green lines: each leave request says its hours and "corrected" when Xero had counted a public holiday. A yellow line "Xero has ..h, it should be ..h" means Xero would not take the change: fix that one in Xero (Payroll > Employees > the person > Leave) with the hours the line gives. This step has only been tested against a pretend Xero. (2) Dempsey's request (23 Dec to 1 Jan) is still waiting for approval. (3) Andrew has no employment type on his staff card, so a public holiday counts as leave for him: set it if he is full time. (4) Point the crew at Timesheets > Request leave > How leave works.
- **The staging site is not answering (found 15 Dec 2026).** https://staging--thomsonprojects.netlify.app and the PR preview links return Netlify's "Not Found", and Netlify no longer posts a deploy tick on PRs. In Netlify: thomsonprojects > Deploys, look for failed or paused builds; then Project configuration > Build & deploy > Branches and deploy contexts, check Branch deploys still lists `staging` and Deploy Previews is on. Item 143 was tested on a local copy against the staging database instead.
- **Item 134 (live 8 Dec 2026): $5 review bonus, tour, notifications pop up.** When you see a new Google review, open Reviews, find that staff member's link open and press **Posted on Google, pay bonus**. Everyone will be asked to sign version 2 of the Lead Bonus Scheme at their next login. The $5 is paid through payroll by hand, like the link bonus. Tour cards use icons: send screenshots of My Day, Schedule and Timesheets on a phone if you want real pictures on them.
- **Item 131, new hire join link (live 8 Dec 2026, went to `main` without a staging test).** First use: Team > New hire, make a link for yourself with a spare email and run it right through before sending one to a real hire. Check the casual contract it builds reads right (it is the legal wording, spec A38). The 25% casual loading, the award and the 24 month restraint are still worth a look by your employment adviser. Send Jade `docs/guides/xero-new-employee.pdf`: the steps from the "needs to be onboarded in Xero and linked in TEops" notification to Link to Xero and Push pay rates to Xero.
- **Google Maps billing is off (found 3 Dec 2026): address suggestions do not work anywhere.** Since 26 Nov 2026 Google refuses the Maps key in TEops (Settings > Company Details) and the one on thomsonenergy.com.au with "You must enable Billing" (tested in a browser as each site). Nothing in the code changed and the key is saved correctly. Fix: console.cloud.google.com, pick the project the Maps key is in, Billing, link a billing account with a working card (or pay what is owing). Suggestions come back within a few minutes with no deploy. Jobs made since 26 Nov (23 with an address and no map point) fix themselves the next time each is opened by someone who can see prices.
- **Item 120, job money figures (live 1 Dec 2026).** Still to do by the owner, each one fixes figures the build cannot:
  - On J7077 and J7031 open Invoices, **Invoiced in ServiceM8**, **+ Add a ServiceM8 invoice** and type what ServiceM8 invoiced (ex GST) and the date. Invoiced, Left to invoice and Profit then follow.
  - Check the 17 long ServiceM8 check-ins (amber "Long shift, check the finish" on each job's Time tab): J7002 (13 Oct 2026), J7009 (24 Sep), J7022 (17 Aug), J7031 (3 Dec 2025), J7047 (two on 25 Sep), J7061 (15 and 16 Sep), J7077 (5 Dec 2025, 27 Mar, 31 Mar, 27 May and 4 Sep 2026), J7086 (two on 10 Aug, two on 11 Aug). Tap the shift, fix the finish, Save. The 12 over 16 hours add about $21,690 of labour cost that never happened.
  - In Stock, set a cost price on: Hager ADC916T, ADC925T, ADC910T, SBR164, MSN150, MSN163, Adaptable box, Earth stake, Voltex WPP1H-15V2. The jobs they were used on at $0 then fix themselves.
  - J7088: tick its PO received and draw the panels and inverter from Stock ($10,989 of materials quoted, $0 costed).
  - Two to look at: J7016's stage shows $8,092.83 and its lines come to $6,620.83; J7043's ServiceM8 material costs ($28,683) are above what the job sold for ($21,055).
- **Website battery prices, by 1 January 2027 (owner asked for this reminder, 21 Nov 2026).** The federal battery rebate steps down on 1 Jan 2027 and the website shows after-rebate battery prices, so they need redoing then. Say "redo the website battery prices" to any chat: the before-rebate figures and the rebate used are in the website repo (`website-updates-9e18ed`, `.claude/CLAUDE.md`, "Price guide"). Any other price change is the same ask. Strike this when item 105 is built (it makes the change happen by itself).
- **Item 110, merge clients, Find duplicates, Find ABNs (live 24 Nov 2026).** Still to do by the owner: test on the live site (the click list is in `docs/spec/item-110-client-clean-up.md`, "Client clean-up"): press Find ABNs and Find duplicates on Clients, wait for the notifications, review a few, and merge one real duplicate pair. The first merge is the first real run of the screens.
- **Item 109, disconnect and reconnect price list (live 24 Nov 2026).** Still to do by the owner: test it on a real job (see the click list in `docs/spec/item-109-price-list-jobs.md`); add the air conditioning prebuilds in the "Disconnect and reconnect" category on Prebuilds and tick Shown; say whether the price list should be for trade clients only (every portal login can see it now) and whether rail and clamps belong in the refit share on an upgrade quote.
- Item 22: Airwallex payouts still to build (needs the payout key).
- Item 24: record the SAA GCBS (battery) accreditation under Team with "battery" in the licence name (item 83's battery fix now reads the class code, so check it is there).
- Item 36: allow `*.netlify.app` on the cloud environment so phone sessions can run the smoke run.
- Item 56: yes to turn auto labels on for the 4 mailboxes.
- Item 57: open Edit on the seven stock items chipped "Looks like cable" and set them to Cable.
- Item 66: check the Interest charged account (270) in Settings > Xero Mapping.
- Item 68: the first real card payment with interest: check the interest invoice lands in Xero.
- Item 92: Schedule > Plan > Plan settings, tick who is on the tools (Staff are ticked by default) and check the four numbers.
- Item 70: one Allow tap for the production checklist change (point 9).
- Item 71: Settings > Import from ServiceM8 once, "Deposits to add", tick, Import.
- Item 73: run the picture tagger dry run in Settings (the tagger is off until then); a Photoroom key for the automatic cut-out.
- Item 75: prove the live sun records fetch and Pylon's location call on one draft Solar quote.
- Item 83 part C: purchase account codes for the Xero bill map.
- Item 88: PO2020 is still doubled. Open it, press Delete on the five typed lines tagged "Not on a bill", then Tick all and Receive: it reads $24,987.20 and is ready to close.
- Item 93: download the Approved Seller logo from the NETCC portal (members.newenergytech.org.au) and upload it in Settings > Company Details > Proposal pictures > NETCC Approved Seller logo (once the release is live).

## High lead time, start now

- **Apple Developer organisation account:** approved and paid 8 Dec 2026 (order W1590102116, A$149 a year). Once the activation email arrives, do the 9 setup steps in `docs/IOS_APP.md` (app ID, push key, App Store Connect listing, GitHub secrets, first TestFlight build). Unblocks item 3, and so item 7.
- **Twilio:** Business Profile and AU Mobile bundle approved 18 Oct 2026, test number active. Next: port 0455 415 464 from Telstra once the build is tested. Item 7 is built after the native app.
- **NSW surveillance notice:** get the notice and policy reviewed by Formby or an HR adviser, then 14 days' written notice before AI reading or tracking starts. Blocks AI on chat, email, voice and location (items 2, 5, 6).
- **BCNSW eCert API access (item 102):** owner to ask BCNSW for API access, the technical pack and test credentials, and whether a fixed IP address is needed (asked for 20 Nov 2026, not yet sent). Blocks item 102 (CCEW sent from the job). Item 116 part A files the finished CCEW from BCNSW's own email without the API, so the API now only saves the typing.
- **Google OAuth app:** internal Google Workspace app, no Google verification needed, so this is fast. The shared inbox already uses one; per-user Gmail scopes are an extension.


- **Item 127 (Gear arrived), live 7 Dec 2026:** try it on the next real delivery (Home, Gear arrived, photo of the note) and check the PO it picked and what it received. The backup taken before the release is in the `backups` schema (`r20261207_*` tables): drop them once it has run cleanly for a week.
- **Item 129 parts 7 to 9, live 8 Dec 2026:** photo a packing slip and Receive, then photo the same slip again: it should say "already received" with no Receive button. Try "Don't know" once and send it from the Unallocated gear tile. Backup before the migration: `backups.r20261208_*` tables, drop after a clean week.
- **Signed documents tidy, 15 Dec 2026:** once happy the staff files look right (Staff, a person, Signed documents), the backup table can go: `drop table public.signatures_backup_20261215;` in the Supabase SQL editor (production). No rush.
