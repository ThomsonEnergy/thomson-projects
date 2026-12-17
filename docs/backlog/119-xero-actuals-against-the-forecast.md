# 119. Xero actuals against the forecast

**Status:** Planned 29 Nov 2026, waiting on yes.

**Stage:** waiting on you

**Summary:** Xero actuals against the forecast: TEops saves the Xero Profit and Loss by month and the bank balance each night, and a Forecast page shows actual against the owner's FY27 forecast, hours charged against 11,000 a year, and progress to $300,000 spare

**High lead time:** N · **Depends on:** Xero custom connection needs `accounting.reports.read` (same owner step as item 100)

**Was headed:** Xero actuals against the forecast (planned 29 Nov 2026, waiting on yes)

Owner's ask (29 Nov 2026): "Can't you pull Xero figures from TEops?" No: cloud chats cannot reach Xero or the live site, and TEops keeps no Xero figures (the Overheads sync has never run and reads expense accounts only). The owner's target and FY27 forecast are in `docs/GROWTH_PLAN.md` under "The target".

**Plan.**
- **Each night TEops reads Xero and keeps it.** The Profit and Loss month by month (income, cost of sales, every expense account) from July 2025, and the balance of each bank account (Xero's Bank Summary). Saved in `xero_pnl_months` and `xero_bank_balances`, written only by the server, read only by Finance and Admin. Thomson Energy Australia only. Read only: nothing is ever posted to Xero by this.
- **The forecast is data, not a spreadsheet.** `forecast_months` holds the owner's FY27 forecast (income, materials, each expense line, by month), loaded by the migration from the spreadsheet he shared. A figure is changed on the page by Finance or Admin.
- **One page, `forecast.html` (Finance and Admin), filling the screen.** Months July to June across, rows income, materials, gross profit, wages and super, other expenses, net profit, each as forecast, actual and difference, with year to date at the right. Beside it: bank balance today and spare cash against $300,000 (bank less a float the owner sets once), hours charged this month against 917 (11,000 a year, from timesheets), labour invoiced per charged hour against the rate card.
- **Fresh by itself.** Nightly, and when the page opens on figures older than today it refreshes them first. No Sync button.
- **Not in this item:** overheads (item 100 rebuilds `overheads.html` and should read its Profit and Loss from `xero_pnl_months` once this is in, so Xero is asked once a night, not twice), cash flow forecasting, anything written to Xero.

**Done means:** (1) As Finance, Forecast in the menu opens a page with July to November actuals beside the forecast, and the November income matches Xero's Profit and Loss for November to the dollar. (2) The bank tile matches the Xero Dashboard balance. (3) Change one forecast figure: the difference and the year to date move, and it is still there after a reload. (4) As a sales or staff login: no Forecast in the menu, and the page says Finance and Admin only with no numbers. (5) Open the page the next morning without touching anything: the "as at" date is today.

Touches: `public/js/supabase-client.js` (one Finance nav item), `public/forecast.html` (new), `public/js/forecast.js` (new), `netlify/functions/_shared/xero-actuals.js` (new), `netlify/functions/sync-xero-actuals-nightly.js` (new), `netlify/functions/sync-xero-actuals.js` (new, `requireFinanceRole`), `netlify.toml` (the schedule), `scripts/page-budgets.json` (the new page), one migration (`xero_pnl_months`, `xero_bank_balances`, `forecast_months` with the FY27 figures, finance-only RLS), `?v=` bumps on the pages that load `supabase-client.js`.
