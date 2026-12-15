# 113. Hot Water quote type

**Status:** Planned 24 Nov 2026, answers in, waiting on yes (draft PR 629).

**Stage:** waiting on you

**Summary:** Hot Water quote type: STCs set from the unit, other rebates (ESCs, PRCs) from a Settings list, and the saving off the bill for a timer, a solar diverter (CatchPower) or a daytime plan, with or without solar, and the hot water form made in Formbay the same as solar

**Status in full (as written 3 Dec 2026):** Planned 24 Nov 2026, answers in 24 Nov 2026, waiting on yes

**High lead time:** Y · **Depends on:** None

**Was headed:** Hot Water quote type (planned 24 Nov 2026, waiting on yes)

Owner, 24 Nov 2026: "create 2 more quote templates, one for hot water units it should show stcs and any additional prcs or rebates we can offer and should show how much they will save off the bill based on if they have solar and using catch power or timer or a special energy plan."

**Today (from the code).** Six quote types (`TEMPLATE_INFO` in `public/js/template-questions.js`, the database check on `projects.proposal_template`). STC and BSTC credits sit on the quote and only show on Solar and Battery. The savings estimate (`public/js/solar-roi.js`) runs the home hour by hour from the bill reading and the plan's rates, and the plan finder lists other retailers' plans. Nothing in the app knows about hot water, ESCs or PRCs.

**Plan**

1. **New type "Hot Water"** on New quote: single stage, deposit, the bill card shown (the same bill upload and reading as Solar).
2. **Questions (step 1):** the heater there now (electric on the full rate, electric on controlled load, gas mains, LPG bottles, solar hot water, none); its size and age; people in the home; the new unit (heat pump or electric storage, litres); where it goes and whether that is the same spot; solar on the roof now (filled from the bill or the existing system answer); how it will be run (see 5); tempering valve needed; plumber: ours, theirs or a subcontractor.
3. **STCs by themselves.** A hot water prebuild carries its STC count per zone (typed once per model from the Clean Energy Regulator's register, in the prebuild form). Adding the unit to the quote sets the quote's STC count and credit, at the Settings price per STC. The STC block shows on this type.
4. **Other rebates as data.** Settings > Rebates: a list (name, state, what it applies to, a fixed amount or certificates times a price, the wording the client sees, on or off). A quote offers the ones that fit its type and the site's state, ticked by default; each prints on the proposal as its own line under the STC credit ("NSW energy savings certificates", "Peak reduction certificates"). Nothing is typed into code, so a scheme that changes is one edit. Which schemes Thomson can actually offer, and how the money comes back, is question 2: until that is answered a rebate prints as a discount line only.
5. **The saving off the bill.** The hot water becomes a load in the same hour by hour estimate: what the old heater costs a year on their plan, then the new one, run each way so the client sees the choices side by side: as it is now; on a timer in the solar hours; on a solar diverter (CatchPower: the element takes the spare solar first); on a plan with free or cheap daytime power (picked from the plan finder). With no solar on the roof the solar rows do not show. A heat pump uses about a third to a quarter of the power of an element (the figure is on the prebuild); a diverter is offered for element tanks and a timer or relay for heat pumps. The proposal shows the yearly saving, the payback after the rebates, and lists its assumptions, as the solar one does.
6. **Job tasks at approval:** order the unit, book the plumber, create the STCs after install, the rebate paperwork for each ticked rebate, old unit taken away.
8. **Formbay, the same as solar (owner, 24 Nov 2026: "hot water units will connect to Formbay same as solar").** Today the job's STCs tab already takes a hot water row and the Payment Advice import already reads Formbay's hot water (SWH) lines, but Create form (`formbay-create-form.js`, `_shared/formbay-sync.js`) makes only solar and battery forms. This adds the hot water form: on a Hot Water job the STCs tab's Create form makes the draft in Formbay with the owner, address, the unit picked from Formbay's own water heater list, the install date and the installer; signing and submitting stay in Formbay's app as now; the status then follows by itself through the webhook and the payment matches by Formbay job id, exactly as a solar row does. Where Formbay's list gives a model's STC count, the prebuild takes it from there instead of being typed (point 3). The "create the STCs" job task becomes "Create the Formbay form", ticked by itself once the form exists. To prove first on the build: that Formbay's API makes a hot water form and lists water heaters the way it does panels and inverters (the solar path was built from their API; the hot water one has not been tried). This is the Formbay half of spec Tier 3 item 3.
7. **Inspection list (item 112):** photos of the old heater and its nameplate, the spot for the new one, the switchboard, the hot water circuit and its breaker, the meter (controlled load or not), the pipe run, drainage for the relief valve, access for the unit; questions on circuit size, distance to the board, a slab or base needed, noise near a bedroom or a neighbour (heat pump).

**Owner's answers (24 Nov 2026)**

1. Units: both, "mainly heat pumps". Electric storage is offered too; the heat pump is the default choice on the form.
2. The NSW certificates (ESCs and PRCs) go through **Formbay**, the same as STCs. So they are handled as STCs are: each kind is a credit off the client's price on the quote, a row on the job's STCs tab, claimed through Formbay and paid on Formbay's Payment Advice, and it reaches Xero through the STC mapping as the BSTC credit does. The Settings > Rebates list still holds each kind's name, state, certificate count rule and price, so nothing is typed into code. To prove on the build: how Formbay names these lines on a Payment Advice (the import reads PV, BSTC and SWH today) and whether its API takes them on the hot water form. No Queensland rebate was named, so none is set up.
3. The list of old heaters to compare against is right.

No questions left on this item.

**Done means**

- New quote > Hot Water: the hot water questions and the bill card show.
- Add a heat pump prebuild: the STC count and credit fill themselves; the NSW rebates are ticked and print as their own lines.
- With a bill read in and solar on the roof: the preview shows the old heater's yearly cost and four ways of running the new one, each with its saving.
- With no solar: only "as now", timer off-peak and the plan row show.
- Approve it: the job has the order, plumber, Formbay form and rebate tasks.
- On the job's STCs tab, Create form: a hot water draft appears in Formbay with the unit and the client on it, and the row shows its Formbay number and status.

Touches: `public/project.html` (no new inline code: the type shows the existing bill and STC blocks, the hot water card is its own file), `public/js/supabase-client.js`, `public/settings.html` (a Rebates tab as its own file), `public/js/template-questions.js`, `public/js/solar-roi.js`, new `public/js/hot-water.js`, `public/js/prebuild-form.js`, `public/new-project.html`, `public/quote.html` (the proposal), `netlify/functions/_shared/template-job-tasks.js`, `netlify/functions/_shared/solar-compliance-rules.js`, `netlify/functions/generate-sow.js`, `netlify/functions/generate-scope.js`, `netlify/functions/extract-email-job.js`, `netlify/functions/formbay-create-form.js`, `netlify/functions/_shared/formbay-sync.js`, `public/js/formbay-card.js`, one migration (the type added to the check, `rebates` table, STC and efficiency columns on prebuilds, the quote's ticked rebates, `get_quote_by_token` returns them).
Overlaps: item 112 (same chat, `template-questions.js`), item 99 (quote steps in `project.html`), item 114, item 107 (Formbay payments to Xero, waiting on yes: different files, but hot water payments will flow through it). Build in this chat after 112.
Kind: feature into `staging`; migration yes; money yes (a rebate changes what the client pays, and how it is invoiced and reaches Xero depends on question 2), so a backup before the production migration.
Size: large.
Test on staging: Admin test login; the Done means clicks; the bill reading needs the AI key on staging.
Simpler: nobody works out STCs, rebates or the saving by hand or in a spreadsheet. One list to keep: Settings > Rebates, because the schemes change and only the owner knows what he offers.
Best model: Fable 5.1, effort xhigh, because it touches money and a migration plus code.
