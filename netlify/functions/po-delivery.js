// POST /.netlify/functions/po-delivery   (backlog item 127: Gear arrived)
//
// Any active user (the apprentice in the shed). Two actions:
//   { action: 'read', fileBase64, mediaType, po_id? }
//       reads the photo of the delivery note (or invoice), finds the supplier and which of their
//       open POs it is for, and returns the plan the Gear arrived screen shows. Receives nothing.
//   { action: 'receive', file_path, po_id | supplier_id, lines: [{ line_id, qty, dest, job_id,
//       cost_centre_id, vehicle_id, description, part_number, qty_ordered, qty_backordered }] }
//       receives those lines in one database step run as the caller (po_receive_delivery: the
//       database applies its own rules), files the photo on the PO, then, as the server, links
//       the invoice: a photographed invoice is saved as the bill on that PO, and a bill already
//       emailed with the invoice number named on the note is saved on it too (item 129: or a bill
//       saved earlier with no PO, found by either number, moves onto it).
//       dest 'unallocated' (item 129, Don't know): arrived, waiting on the PO for someone to place it.
//       The same paper twice is refused by the database (paper key, photo file, fingerprint).
// The paper's details (numbers, dates, what was read) come from what the read step kept in
// storage, never from the browser. Tables written: through po_receive_delivery and the bill intake.

const { requireActiveUser } = require('./_shared/require-active-user');
const { getUserClient } = require('./_shared/require-admin');
const { readDeliveryNote, loadNote, noteLines, fingerprint, paperKey, pairedBill } = require('./_shared/po-delivery');
const { saveWaitingBillForDelivery, saveUploadedBill } = require('./_shared/supplier-bill-intake');
const { checkBillAndSiblings } = require('./_shared/bill-check');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const DESTS = ['job', 'warehouse', 'vehicle', 'unallocated'];

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  const { supabaseAdmin: admin, user } = auth;
  const token = (event.headers.authorization || event.headers.Authorization || '').replace(/^Bearer\s+/i, '');

  try {
    const body = JSON.parse(event.body || '{}');

    if (body.action === 'read') {
      if (!body.fileBase64 || !body.mediaType) return json(400, { ok: false, error: 'Take a photo of the delivery note first.' });
      return json(200, { ok: true, note: await readDeliveryNote(admin, { fileBase64: body.fileBase64, mediaType: body.mediaType, poId: body.po_id || null }) });
    }

    if (body.action === 'receive') {
      if (!Array.isArray(body.lines) || !body.lines.length) return json(400, { ok: false, error: 'Tick what arrived first.' });
      const { ex, isBill, file } = await loadNote(admin, body.file_path);
      let supplierId = body.supplier_id || null;
      if (body.po_id) {
        const { data: po } = await admin.from('purchase_orders').select('supplier_id').eq('id', body.po_id).maybeSingle();
        if (!po) return json(400, { ok: false, error: 'That PO no longer exists.' });
        supplierId = po.supplier_id;
      } else if (!supplierId) return json(400, { ok: false, error: 'Pick the supplier first.' });

      const invoiceNumber = isBill ? (ex.bill_number || null) : (ex.related_invoice_number || null);
      const p = {
        po_id: body.po_id || null,
        new_po: body.po_id ? null : { supplier_id: supplierId },
        delivery: {
          docket_number: isBill ? null : (ex.bill_number || null), invoice_number: invoiceNumber, note_date: ex.bill_date || null,
          file_path: body.file_path, file_name: isBill ? 'Invoice photo' : 'Delivery note photo',
          fingerprint: fingerprint(supplierId, ex, noteLines(ex)), paper_key: paperKey(ex, noteLines(ex), isBill), file_hash: file, extracted: ex,
        },
        lines: body.lines.map(l => ({
          line_id: l.line_id || null, qty: Number(l.qty) || 0,
          dest: DESTS.includes(l.dest) ? l.dest : null, job_id: l.job_id || null, cost_centre_id: l.cost_centre_id || null, vehicle_id: l.vehicle_id || null,
          description: l.description || null, part_number: l.part_number || null,
          qty_ordered: l.qty_ordered == null ? null : Number(l.qty_ordered), qty_backordered: l.qty_backordered == null ? null : Number(l.qty_backordered),
        })),
        backorder_rest: true,
      };
      const { data: result, error } = await getUserClient(token).rpc('po_receive_delivery', { p });
      if (error && error.code === 'P0001') return json(400, { ok: false, error: error.message });
      if (error) throw error;

      // the invoice, linked by the server (saving a bill is not something every role may do themselves)
      let bill = null;
      try {
        if (isBill && supplierId) {
          const mime = /\.pdf$/i.test(body.file_path) ? 'application/pdf' : 'image/jpeg';
          const saved = await saveUploadedBill(admin, { filePath: body.file_path, fileName: `Invoice ${ex.bill_number || ''}`.trim(), mimeType: mime, extracted: ex, supplierId, poId: result.po_id, userId: user.id });
          bill = saved.bill_id ? { number: ex.bill_number || '', saved: true } : { number: ex.bill_number || '', saved: false, why: saved.error };
        } else {
          const number = invoiceNumber ? await saveWaitingBillForDelivery(admin, { supplierId, invoiceNumber, poId: result.po_id }) : null;
          const saved = number ? null : await pairedBill(admin, { supplierId, invoiceNumber, docketNumber: ex.bill_number || null });
          if (saved && !saved.po_id) {
            const { error: moveErr } = await admin.rpc('supplier_bill_relocate', { p_bill_id: saved.bill_id, p_po_id: result.po_id, p_note: 'Its packing slip was received on this PO', p_user: user.id });
            if (moveErr) throw moveErr;
            await checkBillAndSiblings(admin, saved.bill_id);
          }
          if (number) bill = { number, saved: true };
          else if (saved) bill = { number: saved.bill_number || '', saved: true };
          else if (invoiceNumber) bill = { number: invoiceNumber, saved: false, why: 'It is linked to this PO by itself when it arrives.' };
        }
      } catch (err) {
        console.error('po-delivery: the gear is received, the bill was not linked:', err.message);
      }
      const { data: po } = await admin.from('purchase_orders').select('id, po_number, status, closed_at').eq('id', result.po_id).maybeSingle();
      return json(200, { ok: true, result, bill, po });
    }

    return json(400, { ok: false, error: 'Unknown action.' });
  } catch (err) {
    console.error('po-delivery failed:', err.message);
    return json(500, { ok: false, error: err.message });
  }
};
