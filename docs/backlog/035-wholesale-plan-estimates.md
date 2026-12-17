# 35. Wholesale plan estimates

**Status:** Backlogged 23 Oct 2026, to do later.

**Stage:** idea

**Was headed:** Wholesale plan estimates (backlogged 23 Oct 2026, to do later)

Owner chose option C from item 34, to build later. Until then the app says "We don't do estimates for wholesale rates" (item 34).

**What it would do:** estimate a year's bill on a wholesale-price plan (Amber, Localvolts, Flow Power, Powerclub) for the home as it is and with the quoted system, so these plans can sit in the plan options table beside the fixed-rate plans.

1. **Past prices:** AEMO's half-hourly (5 minute averaged) regional prices for NSW1 and QLD1, public monthly downloads, kept for the last 2 or 3 years in a table (about 17,500 rows a region a year), topped up monthly by a scheduled function.
2. **Network tariffs:** each network's published network tariff (Essential Energy, Ausgrid, Endeavour Energy, Energex, Ergon Energy): daily charge and time-of-use network rates, a small table updated every 1 July.
3. **Retailer fees:** each wholesale retailer's published fees (monthly or daily membership fee, any margin per kWh, how export is paid) from their CDR plan, kept with the plan.
4. **Model:** price per hour = wholesale price + network rate + fees + GST, run through the same hour-by-hour model in `public/js/solar-roi.js` (load shape from the bill, solar, battery), once for each past year, shown as a range (best year to worst year), never one number.
5. **Battery:** the battery's gain from price spikes (selling into the evening peak) is the hardest part to estimate honestly: assume it only discharges into spikes it could see coming from a simple rule (for example the highest-priced hours each evening), not perfect foresight, and say so.
6. **Wording:** a range labelled as an estimate from past prices, with the same disclaimer as the other plans plus "wholesale prices change every 5 minutes; past prices do not promise future ones".

Size: a bigger build (two tables, a monthly download, model changes, proposal wording). Do it only if wholesale plans come up in enough battery sales. Best model: Fable 5.1, effort xhigh (money shown to customers, new data source, model change).
