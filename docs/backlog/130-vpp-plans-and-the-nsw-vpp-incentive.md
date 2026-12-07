# 130. VPP plans in the plan finder, and the NSW VPP incentive on a battery quote

**Status:** Planned 7 Dec 2026, waiting on yes and two answers (do we claim battery PRCs through Formbay; which VPPs we connect).

**Summary:** The plan finder marks VPP and battery plans, can show only those, and costs their evening export rate; a battery quote in NSW shows the NSW VPP incentive as a credit beside the federal one

Owner, 7 Dec 2026 (Q1047): "this client wants vpp so find out if our plans find vpps and if not add them. Also find out if there is additional rebates for vpps that we can give them".

**What is there today (production `energy_plans`, 7 Dec 2026):** the nightly download already holds VPP and battery plans, but nothing marks them and they are costed as ordinary plans. On Essential Energy: 52 of 1,296 residential plans name a VPP or a battery (ActewAGL Battery Saver, CovaU SolarMax, GloBird ZEROHERO VPP, Nectr Battery Evening Export, Origin Battery plans, Amber and Flow Power). 21 can be costed; Amber and Flow Power follow the wholesale price and are never costed (item 35). Three gaps:
- no badge and no filter, so staff cannot tell which rows are VPP plans, and the list shows only each retailer's cheapest plan, which is rarely its VPP one;
- `convertPlan` takes the lowest feed-in rate when it varies by time and only lists conditional credits, so a VPP plan's evening export rate and daily credits are left out and it looks dearer than it is;
- VPPs sold as an add-on to any plan (not published as a plan on Energy Made Easy) are not in the data at all and cannot be downloaded.

**The NSW VPP incentive (from web search of energy.nsw.gov.au pages, 7 Dec 2026; the pages themselves could not be opened from the cloud session, so check before quoting it):** a one-off incentive under the Peak Demand Reduction Scheme for signing a battery up to a VPP, paid as Peak Reduction Certificates through an Accredited Certificate Provider. About $55 a kWh of usable capacity at the July 2025 rates ($1,485, 594 certificates, for 27 kWh in the NSW position paper; "up to $1,500"), counted on the first 28 kWh; batteries up to 50 kWh eligible from 1 July 2026; once per NMI; stacks with the federal Cheaper Home Batteries discount. What the customer gets depends on the certificate price and the provider's share. The NSW installation incentive ended when the federal discount began (1 July 2025). `docs/BUSINESS_FACTS.md` says our NSW certificates (ESCs, PRCs) go through Formbay.

**Plan:**
- A. `convertPlan` marks a plan `vpp` when its name, description or eligibility names a VPP or a battery, and keeps the dearest time-varying feed-in window as the plan's battery export deal (from, to, rate). The plan comparison then lets the battery sell in that window for that plan (the maths is already there for the current plan's export window). Converter version bumped so the next download converts every plan again.
- B. The plan finder shows a "VPP" badge and, on a quote with a battery, lists VPP plans first with a "VPP plans only" switch that is on by itself when step 1 says VPP capable. Credits that cannot be costed stay listed in words.
- C. A battery quote in NSW gets "NSW VPP incentive" as a third credit line beside STC and BSTC, worked out from the usable kWh (first 28) and a certificate price in Settings, shown only when the customer is joining a VPP. Needs the two answers first.

Done means: a battery quote on Essential Energy finds plans and shows VPP badges; "VPP plans only" leaves only those; a Nectr Battery Evening Export row costs less than the same plan with the export left out; the client proposal's plan options show the badge; (C) a 27 kWh NSW battery quote shows the VPP incentive line and the total drops by it.

Touches: `netlify/functions/_shared/energy-plans.js`, `public/js/solar-roi.js`, `public/js/quote-plan-list.js`, `public/js/solar-roi-staff.js`, `project.html` and `quote.html` (wiring and `?v=`), for C one migration (a credit column and price setting) and `settings.html` wiring
Overlaps: PR 732 (item 128 follow-up, `solar-roi.js` and `quote-savings-assumptions.js`): merge it first. Item 35 (wholesale plans) and item 113 (credits from a Settings list) touch the same ideas.
Kind: feature, into `staging`. Migration: A and B no, C yes. Money, stock, RLS or payroll: C yes (a credit on the quote's price).
Size: A and B medium (a morning); C medium.
Test on staging: admin@staging.test: a battery quote with a bill on Essential Energy, Find plans, switch VPP plans only.
Simpler: nobody reads 1,296 plan names to find the VPP ones. Adds one switch that sets itself from the step 1 answer.
Best model: Opus 5.5, effort high, because it changes the shared plan costing; Fable 5.1 and xhigh for part C (a credit on the price plus a migration).
