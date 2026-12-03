# 23. Investment breakdown page on proposals (built 21 Oct 2026, migration 20261114000000)

Owner's ask: a toggle on the quote, default off, that adds an "Investment breakdown" page straight after the Investment summary listing each stage's line items; a prebuild shows as its client description, never its parts.

Plan:
1. New column `projects.show_investment_breakdown` (default off), added to the fields `get_quote_by_token` returns (one migration).
2. Tick box "Show investment breakdown" on the job's quote edit form next to Deposit.
3. Proposal page: when ticked, an A4 page "Investment breakdown" after the Investment summary: per stage its name, then its lines (description and quantity), then the stage price ex GST. Long lists carry on over extra sheets with the stage heading repeated (same pagination as the summary).
4. No line prices on the page: 4 of 12 priced stages have a hand-set stage price that differs from the sum of their lines, so line prices would not add up for the client. The click-to-open stage lines on the web summary already show line prices; the plan leaves that as is unless the owner says otherwise.
5. Variation approval pages and quick estimates: no breakdown.

Built as planned (points 1 to 5), detail in `docs/PROJECT_SPEC.md` A22.

Also found and fixed in the same delivery: Jasper's own My inbox has never finished a Gmail history page (last synced never), the same one-by-one fault fixed for sales@ on 20 Oct. Fix: the personal sync uses the sales@ page logic (known mail ruled out in one query, drafts skipped, 4 at a time).
