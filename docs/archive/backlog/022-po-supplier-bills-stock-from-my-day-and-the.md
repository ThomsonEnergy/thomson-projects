# 22. PO, supplier bills, stock from My Day and the tools register (reviewed 20 Oct 2026)

**Summary:** PO, bills, stock from My Day, tools register (review and 4-delivery plan)

**Status when moved to the archive:** Built 20 Oct 2026, all four LIVE (spec A10, A11c, A12, A12a)

**High lead time:** N · **Depends on:** Airwallex payouts still to build (needs the payout key)

Full review, bug list, gaps and the four-delivery plan are in `docs/PO_REVIEW.md`. In short: delivery 1 fixes the PO, bill and stock rules (bill save never touches stock, Close is the approval, pay-on date, mark paid and a pay batch, one server function for every stock count change); delivery 2 shows bills and their lines in red on the PO with Add to PO and Query supplier, and lets an open PO fill from the invoice; delivery 3 adds Used stock on My Day and the clock-out prompt, adding a missing part with "Needs a price", and the adjustment history on Stock; delivery 4 is the tools and equipment register (Tools PO, any PO line marked as a tool, serial / photo / receipt over $500). Tools register detail from item 1 moves there when built. Owner's answers to the 10 questions are in `docs/PO_REVIEW.md`. Parked for later: returns to supplier and credit notes; usage-based consumable depletion (AI suggests pack use from job materials and prebuild ratios, a person confirms) once a few months of job data exist.
