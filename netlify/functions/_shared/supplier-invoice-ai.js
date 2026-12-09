// Reads a supplier invoice or bill (PDF or photo) with Claude and returns the
// structured fields. Shared by extract-supplier-invoice.js (manual upload) and
// the invoice@ bill intake (_shared/supplier-bill-intake.js), so both read
// bills the same way. Extraction only: nothing is saved here.
// The sums are done here in code, never left to the reading (settleLineMaths): a line's printed
// total sets its unit price, and a discount on the whole invoice is spread across the lines so
// they add up to what the invoice charges.

const fetch = require('node-fetch');
const { getIntegrationKey } = require('./get-integration-key');
const { claudeJson } = require('./claude-json');

// Returns { extracted, usage } (usage = the Claude tokens, for the ops manager's log).
async function extractSupplierInvoiceWithUsage({ fileBase64, mediaType }) {
  const apiKey = await getIntegrationKey('anthropic');
  const isPdf = mediaType === 'application/pdf';

  const prompt = `This is a supplier invoice or bill for an electrical/solar contracting business. Extract the following as accurately as possible:

- supplier: the supplier/vendor's business name
- our_account_number: the account number THIS SUPPLIER uses to identify US as their customer - often labelled "Charge To", "Customer Account", "Account No", "Customer No", or similar, shown near the billing address. This is NOT their ABN and NOT their own bank details - it's specifically the number that identifies our account with them. Null if not shown.
- our_order_reference: the reference to OUR purchase order, if the supplier's invoice shows one - often labelled "Your Order", "Customer PO No", "PO Number", "Order Ref", or similar. This is different from their own invoice number. Null if not shown.
- abn: the supplier's own ABN, if shown
- contact_phone: the supplier's phone number, if shown
- contact_email: the supplier's email address, if shown
- bank_account_name: the account name for paying them by bank transfer, if shown
- bsb: their BSB, if shown
- bank_account_number: their bank account number, if shown
- bpay_biller_code: their BPAY Biller Code, if shown
- bpay_reference: the BPAY reference/Ref number for paying this account, if shown
- document_type: one of "invoice" (a tax invoice or bill to pay), "credit_note", "statement" (a list of several invoices or an account summary), "delivery_docket" (a packing slip, delivery docket, proof of delivery, pick slip or order confirmation: goods listed with no amount to pay), or "other" (a quote, remittance or anything else)
- supplier_kind: "contractor" if the bill is mostly labour or services (hours, call-out, installation, labour hire, equipment hire with an operator, trade work), "supplier" if it is mostly goods or materials
- bill_number: their invoice or bill number. On a delivery docket: the docket's own number when it prints one (Docket No, Delivery No, Pick No), otherwise null
- related_invoice_number: on a delivery docket only, the invoice it says it is for (for example "Delivery for Invoice N52559" gives "N52559"); null on anything else or when not shown
- delivery_docket_numbers: on an invoice only, the packing slip, delivery docket or consignment numbers it lists (for example "Delivery Docket 88213" or "Packing slip: 88213, 88240" gives ["88213", "88240"]), as an array of strings; [] when none are shown
- document_generated_at: the date and time the document says it was printed or generated, exactly as written, null if not shown
- bill_date: the invoice date, as YYYY-MM-DD
- line_items: an array of every line item, each with:
  - description: the item/material description as written
  - part_number: the supplier's product code, part number or catalogue number for the line, exactly as printed (often its own column, such as "Code", "Item", "Part No" or "Product"), null if the line has none
  - quantity: the quantity supplied on THIS invoice, as a number. When the line shows separate ordered, supplied (shipped, delivered, "This Delivery") and back-ordered figures, use the supplied one. A blank in that column is 0: an item listed with 0 supplied (already delivered and invoiced earlier, or still on back order) is quantity 0, not the ordered quantity. Default to 1 only when no quantity is shown at all
  - quantity_ordered: the total ordered for the line when the document has that column ("Total Ordered", "Ordered", "Ord"), as a number, null when not shown
  - quantity_backordered: the back-ordered figure for the line when the document has that column, as a number, null when not shown
  - quantity_already_supplied: what was supplied on earlier deliveries when the document has that column ("Already Supplied", "Prev Supplied"), as a number, null when not shown
  - unit_cost: the cost per unit after any discount shown on that line, ex-GST if both are shown, as a plain number (no currency symbols)
  - line_total: the line's own total exactly as printed in its Amount, Total or Ext column (after any discount on that line, ex-GST if both are shown), as a plain number, null when the line prints none
  - unit: what the unit price is per, as printed in the line's unit or UOM column (EA, EACH, M, MTR, DRUM, ROLL, COIL, BOX, PK, BAG), null when the invoice shows none
- discount: a discount taken off the whole invoice rather than off one line (a "Discount", "Less discount", "Trade discount", "Promotion" or "Rebate" row or column total, at the foot or among the lines), ex-GST, as a positive plain number; null when there is none. Never list such a discount as a line item, and never take it off the line prices yourself
- subtotal: the subtotal before GST and after any discount, as a plain number. On a credit note, quantities, unit costs, subtotal, gst and total are the size of the credit as positive numbers (never negative)
- paid_status: "paid" when the document shows it has already been paid (a PAID or RECEIPT stamp, "amount due $0.00" or "balance $0.00" with payments listed, "paid by card", "tendered", a point-of-sale or counter receipt), "unpaid" when it asks for payment (a due date, "amount due" above zero, "please pay", bank or BPAY details for paying), "unknown" when you cannot tell
- payment_method: when paid, how: "card", "cash", "bank_transfer" or "other"; null when not paid or not shown
- amount_due: the amount still owing as printed, as a plain number; 0 when it shows nothing owing; null when not shown
- gst: the GST amount, as a plain number
- total: the total amount, as a plain number

If a field genuinely isn't visible or determinable, use null rather than guessing. Respond with ONLY a JSON object, no other text, no markdown fences.`;

  const contentBlock = isPdf
    ? { type: 'document', source: { type: 'base64', media_type: mediaType, data: fileBase64 } }
    : { type: 'image', source: { type: 'base64', media_type: mediaType, data: fileBase64 } };

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: claudeJson({
      model: 'claude-sonnet-5-5',
      max_tokens: 4000,
      messages: [{
        role: 'user',
        content: [contentBlock, { type: 'text', text: prompt }],
      }],
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Anthropic API error: ${res.status} ${text}`);
  }

  const data = await res.json();
  const raw = data.content.map((b) => b.text || '').join('').trim();
  const cleaned = raw.replace(/^```json/i, '').replace(/```$/, '').trim();
  return { extracted: settleLineMaths(JSON.parse(cleaned)), usage: data.usage || {} };
}

const round4 = (n) => Math.round(n * 10000) / 10000;
const lineSum = (lines) => lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unit_cost) || 0), 0);

// The arithmetic on a reading, done in code. Returns the same object, changed in place.
//  1. A line whose quantity x unit price is not its printed total: the printed total wins and the
//     unit price is worked back from it (a discount on the line, or a list price read by mistake).
//  2. A discount on the whole invoice: when taking it off makes the lines equal what the invoice
//     charges ex GST, it is spread across the lines in proportion (discount_applied records it).
//     Any other gap is left alone: the bill check shows it in red (total_differs).
function settleLineMaths(ex) {
  if (!ex || !Array.isArray(ex.line_items)) return ex;
  const lines = ex.line_items.filter(l => l && Number(l.quantity) > 0 && Number(l.unit_cost) > 0);
  lines.forEach(l => {
    const q = Number(l.quantity), u = Number(l.unit_cost), t = Number(l.line_total);
    if (!(t > 0) || Math.abs(q * u - t) <= Math.max(0.02, t * 0.005)) return;
    if (Math.abs(q * u * 1.1 - t) <= Math.max(0.02, t * 0.005)) return; // the printed total includes GST
    l.unit_cost = round4(t / q);
  });
  const total = Number(ex.total) || 0, gst = Number(ex.gst) || 0, sub = Number(ex.subtotal) || 0;
  const net = total > 0 && gst > 0 ? Math.round((total - gst) * 100) / 100 : sub; // what the invoice charges ex GST
  const discount = Math.abs(Number(ex.discount) || 0);
  const sum = lineSum(lines);
  const gap = sum - net;
  const close = (a, b) => Math.abs(a - b) <= Math.max(0.05, net * 0.001);
  if (net > 0 && discount > 0 && gap > 0.05 && (close(gap, discount) || close(gap, discount / 1.1))) {
    lines.forEach(l => { l.unit_cost = round4(Number(l.unit_cost) * net / sum); });
    // rounding left over goes on the biggest line, so the lines add up to the cent
    const big = lines.reduce((a, b) => (Number(b.quantity) * Number(b.unit_cost) > Number(a.quantity) * Number(a.unit_cost) ? b : a));
    big.unit_cost = round4(Number(big.unit_cost) + (net - lineSum(lines)) / Number(big.quantity));
    ex.discount_applied = Math.round(gap * 100) / 100;
    ex.subtotal = net;
  }
  return ex;
}

async function extractSupplierInvoice(file) {
  return (await extractSupplierInvoiceWithUsage(file)).extracted;
}

module.exports = { extractSupplierInvoice, extractSupplierInvoiceWithUsage };
