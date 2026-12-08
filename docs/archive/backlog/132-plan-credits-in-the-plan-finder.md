# 132. Plan credits and the NSW VPP incentive in dollars on plan options

**Status:** Built 8 Dec 2026 (owner's yes that day), live the same day (owner: push to main). What was built is in spec A03 ("Plan credits in dollars").

**Summary:** A plan's published credits are read into dollars and counted on its row and on the proposal's plan option, with a plain statement that we only read public information and cannot help with a VPP

Owner, 8 Dec 2026 (after item 130, Q1047): "Will it also show estimated rebate they get from the plan? Any extra money they can get from the plan". Then: "Yes add that in but also make it clear that this is just us reading what's on the public information and we aren't promising or promoting a business for profit we are trying to get the most out of the system for our client ... put those figures into the ROI so they can see the savings if they chose the vpp. But make it clear we don't help out with that they need to talk directly to the retailer once it's installed we have no affiliation and can't help".

**Plan:**
- The nightly download reads a dollar amount out of each published incentive where the words carry exactly one plain amount, and marks it yearly (a day, week, month, quarter or year amount) or one-off. "Up to", a percentage, a per kWh amount or two amounts stay in words only. Gifts are never counted.
- Yearly credits come off the plan's yearly bill. One-off credits and the NSW VPP incentive (VPP plan, battery on the quote, NSW site) are shown as extra in the first year only and never in the yearly bill.
- A VPP or battery plan's credits only count when the quote has a battery.
- The proposal says, wherever a VPP plan is offered: the figures are our reading of what the retailer published, not a promise; we promote no retailer for profit; no affiliation; we cannot sign anyone up or help with a VPP; talk to the retailer directly once the system is installed.

**Done means**
- A plan with a plain yearly credit shows a lower yearly bill and "the yearly bill counts about $X a year in plan credits".
- A VPP plan on a NSW battery quote shows "about $X more in the first year only" with the NSW VPP incentive named.
- The same line is on the proposal's plan option, with the statement under the table.
- A plan whose credit words have no plain amount shows the words only.

Touches: `public/project.html` (version bumps only), `netlify/functions/_shared/energy-plans.js`, `public/js/solar-roi.js`, `public/js/quote-plan-list.js`, `public/quote.html`. No migration.
