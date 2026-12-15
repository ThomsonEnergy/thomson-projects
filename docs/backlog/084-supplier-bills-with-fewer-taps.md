# 84. Supplier bills with fewer taps

**Status:** Reviewed 13 Nov 2026, waiting on yes (first slice in PR 475). Build after item 121.

**Stage:** waiting on you

**Summary:** Supplier bills with fewer taps: confident bills and credit notes save themselves, Accept all on a bill, no total prompt when the reader got it, uploads through the same path as emails, the Stock match default leaves junk out, Sales get the bills-to-match push

**Status in full (as written 3 Dec 2026):** Reviewed 13 Nov 2026, waiting on yes

**High lead time:** N · **Depends on:** Turn `supplier_bill_auto_save` on with it

**Was headed:** Supplier bills with fewer taps (second pass over the whole process, 13 Nov 2026, waiting on yes)

**Owner, 16 Nov 2026 (asked after item 88 went live):** on a PO with no lines, after picking the right bill under "Waiting to be matched", is it still line by line, or does it land on the PO to tick, move or query? **Today it depends on how the PO was made:** an Open PO takes every bill line by itself; a fixed PO (the panel's default even with nothing typed) shows every line red for Accept one at a time. Query supplier shows only on a bill with a red line, so an Open PO's bill has no query button. Live on 16 Nov: one lineless fixed PO (PO2017, Tradezone, J7057), three lineless Open POs.

**First slice offered 16 Nov 2026 (waiting on yes):** (a) new: a PO with no lines takes its lines from the bill whatever its type, in both save paths (`saveInboxItem` in `_shared/supplier-bill-intake.js` and `supplier_bill_save_review`), so nobody has to remember Open PO and PO2017 works as it stands; (b) point 3, Accept all on a bill; (c) point 4, Create PO with no lines typed saves as an Open PO; (d) new: Query supplier on every unpaid bill, not only one with a red line; (e) point 2, no total prompt when the reader read a total the lines add up to. Touches: `public/js/supabase-client.js` (the PO type choice), `netlify/functions/_shared/supplier-bill-intake.js`, `netlify/functions/supplier-bill-inbox.js` (accept all), `public/js/po-bills.js`, `public/js/po-bills-match.js`, one migration (`supplier_bill_save_review`, the same rule), `docs/PROJECT_SPEC.md` A10 and A11a.

**Owner, 13 Nov 2026:** "Check over the whole process again and make sure it's simple and look for ways it can be streamlined."

**The path as it stands (part A live, items 82 and 83 B and C on `staging`), counted from the last 30 days on production:** 15 bills came by email, 3 by upload or scan. Every one of the 15 was saved on the PO the reader suggested (8 of them were "confident": our PO number on the bill). 10 of the 18 saved bills ended up with red lines, nearly all "not on the PO" on fixed POs whose lines were typed by hand with fewer items than the supplier sent. 3 Stock items were created from bills in the month by the review screen's default. Auto-save (`supplier_bill_auto_save`) is still off: the 2-week trial from 18 Oct (item 8) was never switched on, so every confident bill still waits for a Save tap and a total prompt.

**Still by hand today, in order, and what to do about each:**
1. **Save on a confident bill (our PO number on it, supplier matched by account, ABN or bank).** 8 of 8 were right. Turn auto-save on, and let a confident **credit note** save itself the same way (the price rule decides returned or price credit; the PO page shows what it did). A person still sees it: the bill lands on the PO page, green or red, and Move / Remove undo a wrong one in a tap. Nothing changes for a guessed PO or a "New, check details" supplier: those still wait.
2. **The total prompt on every Save.** Ask only when the reader read no total, or the lines do not add up to it; otherwise the total shown on the card is the total. One tap fewer on every bill.
3. **Red lines one by one.** A bill with 10 lines not on a fixed PO takes 10 Accepts. Add **Accept all** (and **Deny all**) on the bill, next to Query supplier, and on the Bills needing a decision tab. Same database step per line, one tap.
4. **Fixed PO by default.** The Create PO panels default to "Lines known now"; the supplier then sends more than was typed and it all goes red. Keep the choice but default to **Open PO** when the panel has no lines typed (a PO raised "for the fit-off, whatever they have") and to Lines known now when lines are typed. No new toggle, the default follows what the person did.
5. **Two ways in.** An uploaded or scanned invoice goes through the review screen on the supplier page (Stock match per line, create-as-new default); an emailed one goes through the intake (one-tap save, no Stock creation). Make the upload go through the same intake: the file becomes a card (same reader, same matching, same card with the plan and the file beside it), so there is one path and one screen to learn; the review screen stays only behind Review in full. Until then: the review screen's Stock match defaults to **Not in Stock, leave it off** instead of "+ Create as new material", so junk items stop appearing (3 a month).
6. **Who hears.** The "bill needs checking" push goes to Admin and Finance only; sales staff now match bills from the PO page. Send the bills-to-match push to Sales too, naming the POs it could be for, and link it to the PO page when there is one candidate.
7. **Already paid in three places** (Emailed bills card, Bill checks, supplier page) and **Not a bill / Delete** side by side: left as they are, each has a reason.

Not changed: Close is still the approval step; Pay bills due and Record as paid stay by hand until Airwallex payouts (item 1); Xero push stays behind the three switch-on steps in item 83 part C.

**Done means:** (1) an emailed bill with our PO number on it is on the PO page within 5 minutes with nobody tapping, logged "saved automatically"; a credit note with our PO number the same. (2) Save on a guessed bill asks for no total when the reader read one that the lines add up to. (3) A bill with 4 red lines: Accept all makes them green in one tap and the bill is approved when the PO closes. (4) Create PO with no lines typed is an Open PO; with lines typed, Lines known now. (5) Upload invoice on a supplier page: the file appears as a card on the Emailed bills page with the file beside it, Save bill works the same; Review in full still opens the review screen, whose Stock match defaults to leaving the item off. (6) A sales login gets the "bill to match" push and lands on the PO page.

Touches: `netlify/functions/_shared/supplier-bill-intake.js` (auto-save for credit notes, the total rule, upload intake), `netlify/functions/supplier-bill-inbox.js` (upload action, accept_all), `netlify/functions/extract-supplier-invoice.js` or a new `upload-supplier-bill.js`, `public/js/po-bills.js` (Accept all, Deny all), `public/purchase-orders.html` (Accept all on the tab), `public/supplier-bills.html` (no total prompt), `public/supplier-detail.html` (Upload goes to the intake; review screen default), `public/js/supabase-client.js` (the PO type default in `poTypeChoiceHtml`), `public/js/po-scan.js` (scan goes through the intake too), `netlify/functions/_shared/supplier-bill-intake.js` `notifyToCheck` (Sales), `api_keys` row `supplier_bill_auto_save` = on (production, one row).
Overlaps: none (items 82 and 83 are merged; item 81 part B is on `staging` and touches the PO create panel's approve path only).
Kind: feature (into `staging`); migration no; money no (nothing approves or pays by itself that did not before), stock no, RLS no.
Size: medium (a morning for 1 to 4 and 6; 5 is another half day).
