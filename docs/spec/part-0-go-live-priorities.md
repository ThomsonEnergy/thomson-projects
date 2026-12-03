# PART 0: Go-live priorities

**Aim: the whole company working in the app from day one.** Anything not on the day-one list must not block starting.

### Day-one checklist
Manual steps only a person can do (the code is live):
1. **Supabase > Authentication > URL Configuration:** Site URL `https://projects.thomsonenergy.com.au`, and add `https://projects.thomsonenergy.com.au/**` to Redirect URLs (keep the old one). Until done, invite and password-reset emails link to the old address.
2. **Google Cloud:** add redirect URI `https://projects.thomsonenergy.com.au/.netlify/functions/google-oauth-callback` (keep the old one); add the new site to the Maps key restrictions if it has any.
3. **Airwallex, Xero and Formbay dashboards:** webhook URLs point at `https://projects.thomsonenergy.com.au/.netlify/functions/airwallex-webhook`, `.../xero-webhook` and `.../formbay-webhook`.
4. **Settings:** check Company Details, Payment details (in Payment Terms & T&Cs), the Google review link and Billable Rates (they print on every quote, invoice and estimate).
5. **Everyone:** log in once on the new address, re-add the app to the phone home screen, press "Enable phone notifications".
6. **One full dry run with a real job:** quote, email it, accept and sign from the link, check the job lands at quote_approved, pay the deposit, check it moves to Awaiting Our Action or Ready to Book, schedule, clock in and out (slider), invoice, push to Xero, pay, check PAID. Fix anything that breaks before anyone depends on it.
7. **Bookkeeper:** confirm the Employment Hero to Xero payroll cutover (H2), and push each employee's pay rates (Settings > Users & Roles) before the first real pay run.
8. **ServiceM8 cutover:** re-run the SM8 import (Settings > ServiceM8 Import) on cutover day, then the attachment copy.

### Order of importance

**Tier 1: must work on day one.** All built; the work is the live walkthrough (item 6) and fixing what it finds.
1. Logins, roles, permissions, Log out everywhere (A14, B2, B3).
2. Clock in/out, cost-centre slider, timesheets (A1).
3. Quotes: build, send, client signs, job created (A3, A6, A22).
4. Job page, Schedule, My Day (A13, A17, A19).
5. Invoicing and getting paid: Xero push, card payment, PAID stamp (C, H3, A22).
6. Purchase orders and stock basics (A10, A12).
7. Notifications and the shared sales@ inbox (A18, A20).

**Tier 2: first 2 to 4 weeks**
1. Timesheet and leave approval by each person's manager; Finance and above approve all (M1).
2. Archive or delete duplicate signed documents per employee (M2).
3. Credit notes: test on a real Xero invoice (built, never tested live).
4. Client cards: one hub per client (E1).
5. Reactive jobs: formalise Direct Job into a proper small-jobs flow (Part F).
6. Field forms: SWMS, Take 5, inspection forms with PDFs (G1). Move to Tier 1 if digital safety paperwork is needed on day one.
7. Materials list export per cost centre (E3).
8. Clean-up: categorise the 67 "Needs Review" materials; link prebuild materials to the Materials Database (A9a).
9. Part I gaps: deposit vs pay in full on acceptance, auto PO suggestions, auto Ready to Book when POs received.

**Tier 3: growth**
1. ~~Gantt-style job windows driving scheduling and ordering (M3).~~ Built as A36 (item 92, 17 Nov 2026).
2. Xero Division tracking category on invoices, credit notes and job bills (H5).
3. Formbay: hot water (SWH) forms the same way as solar and battery forms, and posting settlements to Xero (Part L).
4. Job page charts and flags (Part J).
5. Stay logged in and Face ID login (B4).
6. Offline support (G2), only if poor signal proves a real problem.
7. SMS and calling (G3), after the native iPhone app.
8. In-app solar pricing tool (Part K).

**Tier 4: AI helpers and automation (deliberately last)**
1. AI prebuild creation (D3).
2. Plan-reading takeoff and wholesaler quote loop (D4).
3. Assistant (Sparky) upgrades and the agents in `docs/AI_AGENTS_PLAN.md`.
4. Airwallex supplier payouts (moves real money, test first). Supplier bills to Xero: built (H4), switch on with `api_keys` `xero_bills_push` once one bill has been pushed by hand and checked in Xero.

**Tier 5: security sweep (last, once major additions stop)**
1. Full security sweep and hardening: re-enter password on admin pages, idle lock, two-factor for Admin and Finance, leaked password protection, RLS and function checks, key rotation, 2FA on outside accounts. Detail: `docs/IDEAS_BACKLOG.md` item 15.
