# 153. Plan builder: its own page for drawing plans, with a Plans dashboard

**Status:** Planned 17 Dec 2026, mockups sent, waiting on yes and two questions.

**Stage:** waiting on you

Replaces the drawing parts of items 152 and 114.

**Summary:** A desktop-only Plan builder page and a Plans dashboard (like Pylon's): open it from a quote or job, start from an uploaded picture set to scale, an aerial picture picked on a map, a PDF or a blank sheet, drag items from a toolbar in four groups (Solar, Electrical, Trenching, Aircon), draw runs that measure themselves, send the counts to the quote as lines and the sheets to the proposal.

**Owner's ask (17 Dec 2026):** "Rather than doing these in the quote or job page lets make a whole page for building plans. It doesn't need to work on mobile for now, only desktop, and each quote will say build in plan builder. It then pushes the job info into that page and we have a dashboard like the Pylon one where all the plans go. You click into them and can upload a picture and set it to size, or type an address in and select the grid where you want the pic using Google Maps or Nearmap and purchase it. Then you can draw in what you want. Have a toolbar to the left or right with different categories: solar, electrical, trenching, aircons. Drag and drop the items to where we want and run the cable runs and it counts how many metres."

**Owner's answers the same day:** aerial button yes; item 114's stages stay separate plans, built as needed; trenching and garden light prebuilds do not exist and are to be added.

**Plan, one branch, parts in order (each its own PR)**

1. **Plans dashboard, `plans.html`.** A grid of plan cards (thumbnail, Q or J number, client, suburb, status Draft, On a quote, On a job), search and filters, + New plan. In the top bar on desktop.
2. **Plan builder, `plan-builder.html`.** Full window: toolbar on the left, the sheet in the middle, counts on the right. Every quote and job gets a "Build in plan builder" button that opens it with the client, address and Q or J number already filled. A plan has one or more sheets (site, each floor). Marks are saved as data (`plans`, `plan_sheets` with the shapes as JSON), saved as you go, undo and redo.
3. **Start a sheet four ways:** upload a drone shot or screenshot then Set scale on a known length; "Aerial picture of this address" (the address is typed or comes from the job, drag a box over the area on a map, the picture comes in with the scale already set); a PDF page; a blank grid with Wall and Door tools.
4. **Toolbar in four groups:** Solar (panel, array, inverter, battery, isolator, meter), Electrical (the 23 symbols the old editor has), Trenching (trench, conduit, cable, under bore, pit, garden light, uplight, bollard, flood, gate light, PE cell, driver, board), Aircon (wall split, cassette, ducted unit, outlet, return air, outdoor unit, isolator, controller; pipe pair, drain, power feed, flex duct). Items drag on and stay movable; runs are click, click, double click and show their metres.
5. **Counted from the plan** (right side): every item and run counted, each row tied to a prebuild. "Add lines to the quote" puts them on the quote; a row with no prebuild cannot go until one is picked. New prebuilds are added in the build as drafts for a pricing role to price: trench per metre (hand dug, machine dug), conduit and garden cable per metre, garden light, uplight, bollard, gate light, pit, driver.
6. **Put in proposal:** each sheet ticked becomes a page of the client's proposal with its legend (`get_quote_by_token` returns the pages) and a PDF on the job's Documents.
7. **Old editor stays** for quick photo markup on a phone; plans drawn in it are not moved over.

**Aerial picture costs (looked up 17 Dec 2026, public pages; the suppliers' own price pages could not be opened from the cloud session, so confirm before buying)**

- **Google Maps:** pay as you go, no subscription. The map to pick the area and the picture each fall in a group with a free monthly allowance (10,000 a month for most map products), then about US$2 to US$7 per 1,000. At Thomson's volume: nothing, or cents a month. To check before building: Google's terms on keeping the picture and printing it in a proposal, and the picture is about 15 to 30 cm a pixel in the country, often a few years old.
- **Nearmap:** a yearly subscription by quote, no per-picture purchase. One third-party guide puts the entry price near US$4,000 a user a year (not confirmed by Nearmap). Sharper (about 5 to 7 cm) and newer, API included in plans, but it flies towns and cities: a farm at Tyalgum may not be covered.
- **Nearmap, checked again 17 Dec 2026:** direct from Nearmap it is a subscription (yearly, per user, by quote; a small business plan, MapBrowser Essentials, for five users or fewer was announced Oct 2026, no public price; older reviews say about $250 a month). Per picture exists only inside other software: OpenSolar about $6 a picture, SolarPlus $8 a site, and those pictures stay in that software. For the builder, Nearmap means our own subscription with API access; ask Nearmap whether Essentials includes the API and printing in proposals.
- **MetroMap (Aerometrex):** a listing shows a Pro plan about $264 a month; API access is on the quoted Enterprise plan.
- **NSW Government imagery (Spatial Services):** free, statewide including farms, usually a few years old. Its licence reads differently in different places (CC BY 3.0, or no changes allowed), to confirm with Spatial Services. Queensland has its own free equivalent.
- **Suggested:** build the picker so the source is a setting. Start with Google (cents) and NSW Government (free), upload for drone shots, and add Nearmap only if a trial shows the sharper picture wins jobs.

**Owner's answers (17 Dec 2026, later):** the Solar group is to replace Pylon in the end (panel layout on the roof, strings, production), built last, as its own plan after the rest of the builder is live; until then Solar is a simple array and equipment layout and Pylon stays. Picture source still open.

**Questions for the owner**

1. Sources to start with: Google and NSW Government as suggested, or get a Nearmap quote first?
2. Solar group: a simple array and equipment layout only (Pylon stays the design tool), yes?

**Done means**

- Quotes > a quote > Build in plan builder: the builder opens with the client and address filled.
- Aerial picture of this address: drag the box, Use this picture: the sheet opens with the scale set.
- Trenching: draw a trench, drag on 10 garden lights and a pit: the right side shows metres and counts.
- Add lines to the quote: the quote has those lines. Put in proposal: the client's proposal shows the sheet.
- Plans: the plan is on the dashboard; open it and every mark still moves.
- Blank sheet > Wall: draw four rooms, drag on three wall splits and their pipe and power runs.

Touches: `public/js/supabase-client.js` (a shared top bar link only), `public/project.html` (one button, loaded from its own file), new `public/plans.html`, new `public/plan-builder.html`, new `public/js/plan-builder.js`, new `public/js/plan-items.js`, new `public/js/plan-counts.js`, `public/js/electrical-symbols.js`, `public/quote.html`, new `netlify/functions/aerial-picture.js`, `scripts/page-budgets.json` (two new pages), one migration (`plans`, `plan_sheets` with RLS and indexes, a prebuild mapping column, the draft prebuilds, `get_quote_by_token`).
Overlaps: item 152 (replaced by this item: its site plan box on the quote is not built), item 114 (its drawing moves here; its Air Conditioning quote type and questions stay as 114), items 89 and 115 (Sparky drafting, later, onto this builder), PR 629 item 113 (`project.html`, quote steps). No open branch touches these files.
Kind: feature into `staging`; migration yes; RLS yes (two new tables); money: it writes quote lines and draft prebuilds (a person prices and sends), stock and payroll no.
Size: very large, 10 to 14 hours over 4 to 5 PRs (dashboard and builder shell; pictures and scale; the four toolbars and runs; counts to quote lines; proposal pages).
Test on staging: Admin test login on a laptop; the Done means clicks; the aerial button needs the Google key on the staging site.
Simpler: one place for every plan, the job's details arrive by themselves, the scale sets itself from an aerial picture, metres and counts are never typed. Desktop only for now by the owner's choice.
Best model: Fable 5.1, effort xhigh, because it is a migration with RLS plus a new page that writes quote lines.
