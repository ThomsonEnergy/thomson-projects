# 8. invoice@ supplier bill intake agent

**Summary:** invoice@ supplier bill intake agent

**Status when moved to the archive:** Live 18 Oct 2026, suggest-only for 2 weeks

**High lead time:** N · **Depends on:** Owner checks matches, then auto-save on

**Goal:** suppliers email bills to invoice@thomsonenergy.com.au. An agent reads each bill and attaches it to the right PO, so nobody uploads bills by hand.

**Built 18 Oct 2026:** see `docs/PROJECT_SPEC.md` A11a. Google side done by the owner 18 Oct: invoice@ (Google Group) delivers to sales@, Gmail filter skips the inbox and labels `Supplier Bills` ("Bills" is reserved by Gmail). Only supplier bills go to invoice@ ("Hola Supply" was voice typing for "only supply"). accounts@ not used: TEops reads sales@ only.

**Next:**
- Migration 20261019000000 applied to production 18 Oct 2026 (staging skipped at the owner's request).
- 2 weeks suggest-only on production. If the confident matches are right, turn on auto-save (`api_keys` `supplier_bill_auto_save` = `on`).
- Price lists emailed to sales@ or invoice@ built 18 Oct 2026 (spec A11b): auto-update under 20% on known parts, the rest waits.
- Bill checks against POs, supplier queries from invoice@ and statement reconciliation built 18 Oct 2026 (spec A11c).
- Supplier or contractor type, suppliers created from bills, ABN Lookup check on every bill: built 18 Oct 2026 (spec A11a).
- Later: contractor licence and insurance expiry (certificate reader as for staff), warn before approving a bill from a contractor whose insurance has lapsed. Offered 18 Oct 2026, not yet asked for.
- Later: credit notes emailed to invoice@ (matched against queried bills) (today they land in To check as "not a bill"), add to stock from an emailed bill, Xero bill push.
