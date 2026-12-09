// Checks a supplier bill against its PO, line by line (spec A11c, migration 20261019030000).
//
// Issues a bill can have (supplier_bills.check_issues, each { kind, text, ... }):
//   no_po              the bill is not linked to a PO
//   not_on_po          a line that is not on the linked PO (until Accept adds it, or Deny); a line charging nothing (0 supplied or $0) is never one
//   freight            a freight / delivery / handling line (always shown, never on a PO)
//   price_higher       a line charged more than the PO price (over 1%, until accepted)
//   denied             a line a person denied: the bill waits until it is sorted with the supplier
//   over_quantity      more billed for a PO line, across every bill on that PO, than was ordered
//   po_total_exceeded  every bill on the PO together comes to more than the PO (over 2%)
//   po_differs         every line on the PO has been billed (or the PO is closed) and the PO's total is not
//                      what its bills come to, to 5 cents: the job would be costed at the wrong figure
//   already_paid       the invoice itself says it is paid (read off it by the bill reader) and TEops has it
//                      unpaid: never approved for payment until a person marks how it was paid
//   duplicate_number   another bill from the same supplier has the same number
//   possible_duplicate another bill from the same supplier, same amount, within 3 days
//   no_lines           no line items were read off the bill: the total has not been checked by anyone
//   total_differs      the bill's total is not what its lines add up to (ex GST or inc GST)
//   credit_exceeds     a credit note (supplier_bills.kind credit_note, item 82) bigger than what the PO's bills come to
// A credit note gets only the duplicate, total and credit_exceeds checks (it is approved on save); its lines
// (negative quantities) count in the PO total but never in the quantity-per-line check, which sums bills only.
// check_status: matches (nothing wrong), no_po (only that), problems, or it stays queried /
// resolved once a person has dealt with it (the issues are still refreshed).
// Line amounts are ex-GST on both sides (bill lines and PO lines), so totals compare like for like.
// The bill's own total (supplier_bills.amount) is the figure on the bill, usually inc GST.

const money = (n) => '$' + (Number(n) || 0).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// INV-0103, inv103 and INV 103 are the same number
const normNum = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(inv|invoice)/, '').replace(/^0+/, '');
const qty = (n) => Number(n || 0).toLocaleString('en-AU', { maximumFractionDigits: 2 });
const sydneyToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
// a real calendar date as YYYY-MM-DD (2026-11-31 is not one)
const isCalendarDate = (s) => { const d = new Date(String(s || '') + 'T00:00:00Z'); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s; };
// same rule as _is_freight() in the database
const isFreight = (s) => /(freight|delivery|deliver|shipping|postage|courier|handling|cartage)/i.test(String(s || ''));
// A line that charges nothing (0 supplied on this invoice, or $0): shown as No charge, never an extra
// to accept, never added to a PO. The bill's own total check still catches a price the reader missed.
// Same rule as isNoCharge() in supabase-client.js.
const isNoCharge = (l) => !(Number(l.quantity) > 0) || !(Number(l.unit_cost) > 0);
// A carrier's bill: every line that charges something is freight or a levy on it. Its lines are what
// the PO is for, so they go on the PO like any other line instead of waiting for Accept.
const isFreightBill = (lines) => {
  const charged = (lines || []).filter(l => !isNoCharge(l));
  return charged.some(l => isFreight(l.description)) && charged.every(l => isFreight(l.description) || /(levy|surcharge|tailgate|toll)/i.test(String(l.description || '')));
};

async function checkBill(admin, billId) {
  const { data: bill } = await admin.from('supplier_bills').select('*').eq('id', billId).maybeSingle();
  if (!bill) return null;
  const { data: lines } = await admin.from('supplier_bill_line_items').select('*').eq('bill_id', bill.id);
  const issues = [];
  let poClosed = false;

  // duplicates among our own bills from this supplier
  if (bill.supplier_id) {
    const { data: others } = await admin.from('supplier_bills').select('id, bill_number, amount, bill_date').eq('supplier_id', bill.supplier_id).eq('kind', bill.kind || 'bill').neq('id', bill.id);
    const num = normNum(bill.bill_number);
    (others || []).forEach(o => {
      if (num && normNum(o.bill_number) === num) {
        issues.push({ kind: 'duplicate_number', other_bill_id: o.id, text: `Bill ${bill.bill_number} is in TEops twice` });
      } else if (Math.abs((Number(o.amount) || 0) - (Number(bill.amount) || 0)) < 0.01 && bill.bill_date && o.bill_date
        && Math.abs(new Date(o.bill_date) - new Date(bill.bill_date)) <= 3 * 86400000) {
        issues.push({ kind: 'possible_duplicate', other_bill_id: o.id, text: `Same amount (${money(bill.amount)}) as bill ${o.bill_number || '(no number)'} from ${o.bill_date}: entered twice?` });
      }
    });
  }

  if (!bill.po_id) {
    issues.push({ kind: 'no_po', text: 'Not linked to a PO' });
  } else {
    const { data: po } = await admin.from('purchase_orders').select('id, po_number, po_type, budget_cap, received, closed_at').eq('id', bill.po_id).maybeSingle();
    const { data: poLineRows } = await admin.from('purchase_order_line_items').select('id, description, quantity, unit_cost').eq('po_id', bill.po_id);
    if (po) po.purchase_order_line_items = poLineRows || [];
    poClosed = !!po?.closed_at;
    const poLines = po?.purchase_order_line_items || [];
    const { data: poBills } = await admin.from('supplier_bills').select('id, kind').eq('po_id', bill.po_id);
    const billIds = (poBills || []).map(b => b.id);
    const creditIds = new Set((poBills || []).filter(b => b.kind === 'credit_note').map(b => b.id));
    const { data: allLines } = billIds.length ? await admin.from('supplier_bill_line_items').select('bill_id, po_line_item_id, quantity, unit_cost').in('bill_id', billIds) : { data: [] };

    (bill.kind === 'credit_note' ? [] : (lines || [])).forEach(l => {
      if (l.resolution === 'denied') { issues.push({ kind: 'denied', line_id: l.id, text: `"${l.description}" (${qty(l.quantity)} x ${money(l.unit_cost)}) denied${l.resolution_note ? ': ' + l.resolution_note : ''}, waiting on the supplier` }); return; }
      if (l.resolution === 'accepted' || l.resolution === 'added' || isNoCharge(l)) return;
      if (!l.po_line_item_id) {
        if (isFreight(l.description)) issues.push({ kind: 'freight', line_id: l.id, text: `Freight / delivery: "${l.description}" ${money((Number(l.unit_cost) || 0) * (Number(l.quantity) || 1))}` });
        else issues.push({ kind: 'not_on_po', line_id: l.id, text: `"${l.description}" (${qty(l.quantity)} x ${money(l.unit_cost)}) is not on ${po?.po_number || 'the PO'}` });
        return;
      }
      const pl = poLines.find(p => p.id === l.po_line_item_id);
      if (!pl) return;
      if (Number(l.unit_cost) > Number(pl.unit_cost) * 1.01 + 0.005) {
        issues.push({ kind: 'price_higher', line_id: l.id, text: `"${l.description}" charged ${money(l.unit_cost)} each, ${po.po_number} says ${money(pl.unit_cost)} (${money((l.unit_cost - pl.unit_cost) * l.quantity)} more)` });
      }
    });

    // quantities across every bill on this PO
    const billedByPoLine = {};
    (allLines || []).filter(l => !creditIds.has(l.bill_id)).forEach(l => { if (l.po_line_item_id) billedByPoLine[l.po_line_item_id] = (billedByPoLine[l.po_line_item_id] || 0) + (Number(l.quantity) || 0); });
    const mine = new Set(bill.kind === 'credit_note' ? [] : (lines || []).map(l => l.po_line_item_id).filter(Boolean));
    poLines.filter(pl => mine.has(pl.id)).forEach(pl => {
      const billed = billedByPoLine[pl.id] || 0;
      if (billed > (Number(pl.quantity) || 0) + 0.001) {
        issues.push({ kind: 'over_quantity', po_line_id: pl.id, text: `"${pl.description}": ${qty(billed)} billed across ${billIds.length > 1 ? 'the bills on ' : ''}${po.po_number}, only ${qty(pl.quantity)} ordered` });
      }
    });

    const linesTotal = poLines.reduce((s, p) => s + (Number(p.quantity) || 0) * (Number(p.unit_cost) || 0), 0);
    const capped = po?.po_type === 'open' && Number(po.budget_cap) > 0;
    const poTotal = capped ? Number(po.budget_cap) : linesTotal;
    const billedTotal = (allLines || []).reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0);
    // the PO against its invoices, to the cent, once nothing more is coming (every line billed in full,
    // or the PO closed): the job is costed from the PO's lines, so the two must be the same figure
    const charged = poLines.filter(p => (Number(p.quantity) || 0) * (Number(p.unit_cost) || 0) > 0);
    const allBilled = charged.length > 0 && charged.every(p => (billedByPoLine[p.id] || 0) >= (Number(p.quantity) || 0) - 0.001);
    // bills only: a credit note takes money off the supplier's account, the PO's lines stay as ordered
    const billsOnlyTotal = (allLines || []).filter(l => !creditIds.has(l.bill_id)).reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0);
    const differs = bill.kind !== 'credit_note' && linesTotal > 0 && billsOnlyTotal > 0 && (allBilled || poClosed) && Math.abs(linesTotal - billsOnlyTotal) > 0.05;
    if (differs) {
      issues.push({ kind: 'po_differs', text: `${po.po_number} is ${money(linesTotal)}, its bills come to ${money(billsOnlyTotal)} ex GST (${money(Math.abs(linesTotal - billsOnlyTotal))} apart)` });
    } else if (bill.kind !== 'credit_note' && poTotal > 0 && billedTotal > poTotal * 1.02 + 0.01) {
      issues.push({ kind: 'po_total_exceeded', text: `Bills on ${po.po_number} come to ${money(billedTotal)} ex GST, the PO is ${money(poTotal)}` });
    }
    // a credit note bigger than what the PO's bills (less earlier credits) come to
    if (bill.kind === 'credit_note') {
      const billsOnly = (allLines || []).filter(l => !creditIds.has(l.bill_id)).reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0);
      const otherCredits = (allLines || []).filter(l => creditIds.has(l.bill_id) && l.bill_id !== bill.id).reduce((s, l) => s + Math.abs((Number(l.quantity) || 0) * (Number(l.unit_cost) || 0)), 0);
      const thisCredit = (lines || []).reduce((s, l) => s + Math.abs((Number(l.quantity) || 0) * (Number(l.unit_cost) || 0)), 0);
      if (thisCredit > 0 && thisCredit > billsOnly - otherCredits + 0.01) {
        issues.push({ kind: 'credit_exceeds', text: `Credit ${money(thisCredit)} ex GST on ${po.po_number}, the bills on it come to ${money(Math.max(0, billsOnly - otherCredits))}` });
      }
    }
  }

  // the bill's total against its own lines: a bill read as the "balance owing" figure, or a poor scan
  // with no lines, must not count as matching (nobody has confirmed the total)
  const amount = Math.abs(Number(bill.amount) || 0);
  if (!(lines || []).length) {
    issues.push({ kind: 'no_lines', text: `No line items on this bill: check the total ${money(amount)} against the bill itself` });
  } else {
    const linesTotal = Math.abs(lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0));
    const incGst = Math.round(linesTotal * 1.1 * 100) / 100;
    const tolerance = Math.max(1, Math.abs(amount) * 0.001); // rounding on GST per line
    if (Math.abs(linesTotal - amount) > tolerance && Math.abs(incGst - amount) > tolerance) {
      issues.push({ kind: 'total_differs', text: `The lines add up to ${money(linesTotal)} ex GST (${money(incGst)} inc), the bill total is ${money(amount)}` });
    }
  }

  // the invoice says it is paid already (a prepaid order, a card at the counter): paying it from the
  // pay run would pay it twice, so it waits for a person to say how it was paid
  if (!bill.paid && bill.kind !== 'credit_note') {
    const { data: read } = await admin.from('supplier_bill_inbox').select('extracted').eq('bill_id', bill.id).limit(1);
    if (read?.[0]?.extracted?.paid_status === 'paid') {
      issues.push({ kind: 'already_paid', text: 'The invoice says it is already paid. Mark it paid (Bill checks, or the supplier\'s page) with how it was paid, so it is not paid twice' });
    }
  }

  const real = issues.filter(i => i.kind !== 'no_po');
  let status = real.length ? 'problems' : (bill.po_id ? 'matches' : 'no_po');
  if (['queried', 'resolved'].includes(bill.check_status) && status !== 'matches') status = bill.check_status;
  const update = { check_status: status, check_issues: issues, checked_at: new Date().toISOString() };
  // matches a PO that is already closed (the approval step): approved for payment, pay on the later of the
  // supplier's terms date and today (same rule as closing the PO)
  const { data: sup } = bill.supplier_id ? await admin.from('suppliers').select('needs_review').eq('id', bill.supplier_id).maybeSingle() : { data: null };
  if (status === 'matches' && poClosed && !bill.paid && !bill.approved_for_payment && !sup?.needs_review && bill.kind !== 'credit_note') {
    const today = sydneyToday();
    Object.assign(update, { approved_for_payment: true, approved_at: update.checked_at, pay_on: bill.due_date && bill.due_date > today ? bill.due_date : today });
  }
  await admin.from('supplier_bills').update(update).eq('id', bill.id);
  return { status, issues };
}

// Every bill on a PO is checked again when one of them changes (quantities add up across bills).
async function checkBillAndSiblings(admin, billId) {
  const r = await checkBill(admin, billId);
  const { data: bill } = await admin.from('supplier_bills').select('po_id').eq('id', billId).maybeSingle();
  if (bill?.po_id) {
    const { data: siblings } = await admin.from('supplier_bills').select('id').eq('po_id', bill.po_id).neq('id', billId);
    for (const s of siblings || []) await checkBill(admin, s.id);
  }
  return r;
}

module.exports = { checkBill, checkBillAndSiblings, normNum, sydneyToday, isCalendarDate, isFreight, isNoCharge, isFreightBill };
