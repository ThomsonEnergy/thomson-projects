# 107. Formbay payments post themselves to Xero

**Status:** Planned 21 Nov 2026, waiting on yes.

**Stage:** waiting on you

**Summary:** Formbay payments post themselves to Xero (Part L phase 3): importing a Payment Advice makes the one Xero entry that matches the bank line, 2003 cleared at the booked price, the gain to 2003-1, the fee to 2003-2 with its GST

**High lead time:** Y (Xero ids on the advice, a fee mapping row) · **Depends on:** Accountant confirms the method and tax codes

**Was headed:** Formbay payments post themselves to Xero (planned 21 Nov 2026, waiting on yes)

Why: a customer invoice already takes the STC credit to 2003 STC Receivable, but nothing clears it when Formbay pays. Today the bank line has to be coded by hand, which is where GST gets overpaid (the whole deposit coded as a sale) and where 2003 stops matching. On 21 Nov 2026 production had 3 invoices carrying $45,271 of STC and battery STC credits and no Payment Advice imported.

Plan (method from `docs/archive/HANDOFF_formbay_stc.md`, accountant to confirm): saving an imported Payment Advice with its FEE invoice makes one Receive Money in Xero for the cash that lands: 2003 at the booked price per job, 2003-1 the gain or loss, 2003-2 the fee with GST on expenses, GST on units only where the advice shows it. Never a sales invoice to Formbay (owner, 14 Oct 2026). An advice not addressed to Thomson Energy Australia is refused at import (owner, 22 Nov 2026: Thomson Energy Australia only). The STCs page shows 2003 per job (credited, paid, still owed) so a job Formbay never paid stands out.

To check with the build: the `stc_trading_variance` mapping is GST on Income today; on a home job Formbay pays no GST, so that code would hand over 1/11 of every gain.

Touches: `stcs.html`, `supabase-client.js`, `netlify/functions/` (new push function, `_shared/`), one migration (Xero ids on `formbay_payment_advices`, a `stc_trading_fees` mapping row).
