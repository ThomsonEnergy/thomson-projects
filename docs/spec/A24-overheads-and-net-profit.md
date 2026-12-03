# A24. Overheads and net profit

- `overheads.html` (Finance). Overheads v3 (migration 148, built on 141/142): **direct** employee overhead per person (on-costs, leave, public holidays, training over their billable hours), **indirect** employee overhead (non-billable wage hours spread over all billable hours), **company** costs as a share of job profit or price.
- Xero expense accounts are mapped to buckets on the page (`sync-overheads.js`); `sync-overheads-nightly.js` refreshes from the Xero Profit and Loss report daily.
- `get_project_overheads` (net profit per job, job page) and `get_monthly_net_summary` (business-level monthly net).
