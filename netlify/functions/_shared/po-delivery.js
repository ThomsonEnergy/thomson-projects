// Delivery notes (backlog item 127): reads the photo taken when gear arrives and works out which
// PO it is for and which of that PO's lines came. Nothing is received here: the person sees the
// plan and presses Receive, and the database function po_receive_delivery does the receiving.
// Item 129: the same paper is never received twice (checked here when the photo is read, and again
// by po_receive_delivery across the supplier's deliveries), more than was ordered shows as its own
// unticked row, and the slip finds its invoice (and the invoice's PO) by the numbers on either.
// Used by: netlify/functions/po-delivery.js. Reads: suppliers, purchase_orders and their lines,
// materials, material_supplier_links, projects, fleet_vehicles, supplier_bills, supplier_bill_inbox,
// po_deliveries (_po_delivery_seen). Writes: the photo and what was read off it, side by side in
// storage (project-documents/deliveries/).

const crypto = require('crypto');
const { extractSupplierInvoice } = require('./supplier-invoice-ai');
const { matchSupplier, matchPoLine, partNorm } = require('./supplier-bill-intake');
const { normNum } = require('./bill-check');

const BUCKET = 'project-documents';
const READABLE = ['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const digitsOf = (v) => String(v || '').replace(/\D/g, '').replace(/^0+/, '');
const sydneyMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }).slice(0, 7);

// The lines read off the paper: delivered is what came this time; ordered and backordered are the
// paper's own columns when it has them.
function noteLines(ex) {
  return (ex.line_items || []).filter(l => l && l.description).map(l => {
    const delivered = l.quantity == null || l.quantity === '' ? 1 : (Number(l.quantity) || 0);
    return {
      description: String(l.description).trim(), part_number: String(l.part_number || '').trim() || null,
      delivered, ordered: num(l.quantity_ordered), backordered: num(l.quantity_backordered), already: num(l.quantity_already_supplied),
    };
  });
}

// The same paper photographed twice gives the same fingerprint (po_receive_delivery refuses it).
function fingerprint(supplierId, ex, lines) {
  const text = [supplierId || '', ex.related_invoice_number || '', ex.bill_number || '', ex.document_generated_at || ex.bill_date || '',
    ...lines.map(l => `${partNorm(l.part_number) || l.description.toLowerCase()}:${l.delivered}:${l.already ?? ''}`)].join('|');
  return crypto.createHash('sha1').update(text).digest('hex');
}

// The paper's own numbers: a docket number, or an invoice's number. A note that only names the
// invoice it is for adds what each line had already supplied, so the second delivery on the same
// invoice is a different paper. Null when the paper has no number (the fingerprint covers it).
function paperKey(ex, lines, isBill) {
  const own = normNum(ex.bill_number);
  if (own) return `${isBill ? 'invoice' : 'docket'}:${own}`;
  const inv = normNum(ex.related_invoice_number);
  if (!inv) return null;
  return `for:${inv}|` + lines.map(l => `${partNorm(l.part_number) || l.description.toLowerCase()}:${l.delivered}:${l.already ?? ''}`).join('|');
}
const isBillDoc = (ex) => (ex.document_type || 'invoice') === 'invoice' && (Number(ex.total) > 0 || Number(ex.subtotal) > 0);
const fileHash = (buffer) => crypto.createHash('sha1').update(buffer).digest('hex');

// Was this paper (or this very file) received before? { message, po_id } or null.
async function seenBefore(admin, { supplierId = null, poId = null, paper = null, file = null, fp = null }) {
  const { data, error } = await admin.rpc('_po_delivery_seen', { p_supplier: supplierId, p_po: poId, p_paper: paper, p_file: file, p_fp: fp });
  if (error) throw error;
  return data || null;
}

// The supplier's bill that goes with a slip: its number is the invoice the slip names, or it lists
// the slip's docket number. { bill_id, bill_number, amount, po_id } or null.
async function pairedBill(admin, { supplierId, invoiceNumber, docketNumber }) {
  const inv = normNum(invoiceNumber);
  const docket = normNum(docketNumber);
  if (!supplierId || (!inv && !docket)) return null;
  let billId = null;
  if (inv) {
    const { data } = await admin.from('supplier_bills').select('id, bill_number').eq('supplier_id', supplierId).eq('kind', 'bill').order('created_at', { ascending: false }).limit(300);
    billId = (data || []).find(b => normNum(b.bill_number) === inv)?.id || null;
  }
  if (!billId && docket) {
    const { data } = await admin.from('supplier_bill_inbox').select('bill_id, extracted').eq('supplier_id', supplierId).eq('status', 'saved').not('bill_id', 'is', null).order('created_at', { ascending: false }).limit(300);
    billId = (data || []).find(r => (r.extracted?.delivery_docket_numbers || []).some(n => normNum(n) === docket))?.bill_id || null;
  }
  if (!billId) return null;
  const { data: bill } = await admin.from('supplier_bills').select('id, bill_number, amount, po_id').eq('id', billId).maybeSingle();
  return bill ? { bill_id: bill.id, bill_number: bill.bill_number, amount: Number(bill.amount) || 0, po_id: bill.po_id } : null;
}

// Pairs the note's lines with a PO's lines that have not arrived yet. A line split for several
// places (2 for one job, 13 for Stock) is filled in order until the delivered quantity runs out.
// Returns { rows, rest, matched }:
//   rows: one per PO line receiving something ({ line_id, qty, line_qty, ... }) and one per note line
//         not on the PO ({ line_id: null }: it is added when received); more than the PO ordered is
//         its own row, { line_id: null, over: true }, left unticked (a repeat read is the usual cause);
//   rest: PO lines not received by this note (they become back ordered);
//   matched: how many note lines found a PO line.
function planDelivery(poLines, lines) {
  const waiting = poLines.filter(pl => !pl.received && !pl.arrived_at).map(pl => ({ ...pl, left: Number(pl.quantity) || 0 }));
  const rows = [];
  let matched = 0;
  for (const l of lines) {
    const pool = waiting.filter(pl => pl.left > 0.0001);
    const hit = matchPoLine(pool, l)?.line || null;
    if (!hit) {
      if (matchPoLine(poLines, l)) matched++; // on the PO, already in: nothing to add
      else if (l.delivered > 0) rows.push({ line_id: null, description: l.description, part_number: l.part_number, qty: l.delivered, qty_ordered: l.ordered, qty_backordered: l.backordered });
      continue;
    }
    matched++;
    if (!(l.delivered > 0)) continue; // on the paper with nothing supplied this time: it stays to come
    // the pieces of the same ordered line first (same group), then anything else that pairs
    const group = hit.line_group || hit.id;
    const family = pool.filter(pl => (pl.line_group || pl.id) === group);
    let left = l.delivered, last = null;
    for (const pl of family) {
      if (left <= 0.0001) break;
      const take = Math.min(left, pl.left);
      pl.left -= take; left -= take;
      last = { line_id: pl.id, description: pl.description, part_number: pl.part_number || l.part_number, qty: take, line_qty: Number(pl.quantity) || 0, qty_ordered: l.ordered, qty_backordered: l.backordered, place: pl.place, place_key: pl.place_key };
      rows.push(last);
    }
    if (left > 0.0001 && last) rows.push({ line_id: null, over: true, description: l.description, part_number: l.part_number || last.part_number, qty: left, qty_ordered: l.ordered, qty_backordered: l.backordered });
  }
  const receiving = new Map();
  rows.filter(r => r.line_id).forEach(r => receiving.set(r.line_id, (receiving.get(r.line_id) || 0) + r.qty));
  const rest = waiting.filter(pl => (receiving.get(pl.id) || 0) < (Number(pl.quantity) || 0) - 0.0001)
    .map(pl => ({ line_id: pl.id, description: pl.description, part_number: pl.part_number, qty: (Number(pl.quantity) || 0) - (receiving.get(pl.id) || 0), place: pl.place }));
  return { rows, rest, matched };
}

const jobRef = (p) => (p ? `${p.job_number ? 'J' + p.job_number + ' ' : ''}${p.name || ''}`.trim() : 'a job');
const vehicleName = (v) => (v ? (v.vehicle_name || v.rego || 'Vehicle') : 'a vehicle');

// This supplier's open POs with what each line's part numbers are and where each line is for.
async function loadSupplierPos(admin, supplierId, onlyPoId = null) {
  let q = admin.from('purchase_orders')
    .select('id, po_number, description, supplier_id, supplier_name, project_id, vehicle_id, po_kind, order_date, projects(name, job_number), fleet_vehicles!vehicle_id(vehicle_name, rego), purchase_order_line_items(id, material_id, description, quantity, part_number, received, arrived_at, is_backordered, line_group, for_type, for_job_id, for_vehicle_id, is_tool, created_at)')
    .is('closed_at', null).is('stock_source', null);
  q = onlyPoId ? q.eq('id', onlyPoId) : q.eq('supplier_id', supplierId);
  const { data: pos, error } = await q;
  if (error) throw error;
  const all = (pos || []).flatMap(po => po.purchase_order_line_items || []);
  const matIds = [...new Set(all.map(l => l.material_id).filter(Boolean))];
  const jobIds = [...new Set(all.map(l => l.for_job_id).filter(Boolean))];
  const vehIds = [...new Set(all.map(l => l.for_vehicle_id).filter(Boolean))];
  const [{ data: mats }, { data: links }, { data: jobs }, { data: vehicles }] = await Promise.all([
    matIds.length ? admin.from('materials').select('id, part_number').in('id', matIds) : { data: [] },
    matIds.length && supplierId ? admin.from('material_supplier_links').select('material_id, part_number').eq('supplier_id', supplierId).in('material_id', matIds) : { data: [] },
    jobIds.length ? admin.from('projects').select('id, name, job_number').in('id', jobIds) : { data: [] },
    vehIds.length ? admin.from('fleet_vehicles').select('id, vehicle_name, rego').in('id', vehIds) : { data: [] },
  ]);
  (pos || []).forEach(po => {
    const own = po.po_kind === 'tools' ? 'Tools register' : po.project_id ? jobRef(po.projects) : po.vehicle_id ? vehicleName(po.fleet_vehicles) : 'Stock';
    po.where = own;
    po.purchase_order_line_items = (po.purchase_order_line_items || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    po.purchase_order_line_items.forEach(pl => {
      pl.part_numbers = [pl.part_number, ...(mats || []).filter(m => m.id === pl.material_id).map(m => m.part_number),
        ...(links || []).filter(k => k.material_id === pl.material_id).map(k => k.part_number)].map(partNorm).filter(Boolean);
      pl.place = pl.is_tool || po.po_kind === 'tools' ? 'Tools register'
        : pl.for_type === 'job' ? jobRef((jobs || []).find(j => j.id === pl.for_job_id))
        : pl.for_type === 'vehicle' ? vehicleName((vehicles || []).find(v => v.id === pl.for_vehicle_id))
        : pl.for_type === 'warehouse' ? 'Stock' : own;
      pl.place_key = pl.for_type ? `${pl.for_type}:${pl.for_job_id || pl.for_vehicle_id || ''}` : 'own';
    });
  });
  return pos || [];
}

// Reads the paper and returns what the Gear arrived screen shows. poId: the PO the person opened
// it from (then only that PO is offered).
async function readDeliveryNote(admin, { fileBase64, mediaType, poId = null }) {
  if (!READABLE.includes(mediaType)) throw new Error('Take a photo, or pick a PDF.');
  const buffer = Buffer.from(fileBase64, 'base64');
  // the very same file again (picked from the phone's photos twice): stop before reading it
  const file = fileHash(buffer);
  const sameFile = await seenBefore(admin, { file });
  if (sameFile) return { already: sameFile };
  const ext = mediaType === 'application/pdf' ? 'pdf' : (mediaType.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const filePath = `deliveries/${sydneyMonth()}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const { error: upErr } = await admin.storage.from(BUCKET).upload(filePath, buffer, { contentType: mediaType });
  if (upErr) throw upErr;

  const ex = await extractSupplierInvoice({ fileBase64, mediaType });
  // what was read is kept beside the photo: the receive step reads it back from here, never from the browser
  await admin.storage.from(BUCKET).upload(`${filePath}.json`, Buffer.from(JSON.stringify({ ...ex, file_hash: file })), { contentType: 'application/json' });

  const lines = noteLines(ex);
  let supplier = null;
  let pos = [];
  if (poId) {
    pos = await loadSupplierPos(admin, null, poId);
    if (!pos.length) throw new Error('That PO is closed or no longer exists.');
    supplier = pos[0].supplier_id ? { id: pos[0].supplier_id, name: pos[0].supplier_name } : null;
    if (supplier) pos = await loadSupplierPos(admin, supplier.id, poId); // again, with this supplier's part numbers
  } else {
    const { data: suppliers } = await admin.from('suppliers').select('*');
    const m = matchSupplier(suppliers, ex);
    if (m?.supplier) supplier = { id: m.supplier.id, name: m.supplier.name };
    if (supplier) pos = await loadSupplierPos(admin, supplier.id);
  }

  const isBill = isBillDoc(ex);
  // a number means nothing without knowing whose it is: with no supplier and no PO only the file is checked
  const already = (supplier || poId) && await seenBefore(admin, { supplierId: supplier?.id || null, poId, paper: paperKey(ex, lines, isBill), fp: fingerprint(supplier?.id || null, ex, lines) });
  if (already) return { already };
  const invoiceNumber = isBill ? (ex.bill_number || null) : (ex.related_invoice_number || null);
  const docketNumber = isBill ? null : (ex.bill_number || null);
  const bill = isBill ? null : await pairedBill(admin, { supplierId: supplier?.id, invoiceNumber, docketNumber });

  const onNote = new Set(String(ex.our_order_reference || '').match(/\d{3,7}/g)?.map(d => d.replace(/^0+/, '')) || []);
  const offers = pos.map(po => {
    const plan = planDelivery(po.purchase_order_line_items, lines);
    const named = !!po.po_number && onNote.has(digitsOf(po.po_number));
    return {
      id: po.id, po_number: po.po_number, where: po.where, description: po.description || '', order_date: po.order_date,
      named, score: lines.length ? plan.matched / lines.length : 0, rows: plan.rows, rest: plan.rest,
    };
  }).filter(o => poId || o.named || o.score > 0 || pos.length <= 6)
    .sort((a, b) => (b.named - a.named) || (b.score - a.score) || String(b.order_date || '').localeCompare(String(a.order_date || '')));

  // sure: our PO number is on the paper, or one PO pairs with at least half the lines and no other comes close
  // or the slip's invoice is already saved on one of these POs
  let picked = null;
  if (poId) picked = poId;
  else if (bill?.po_id && offers.some(o => o.id === bill.po_id)) picked = bill.po_id;
  else if (offers.filter(o => o.named).length === 1) picked = offers.find(o => o.named).id;
  else if (offers.length && offers[0].score >= 0.5 && (offers.length === 1 || offers[1].score < offers[0].score / 2)) picked = offers[0].id;

  return {
    file_path: filePath, kind: isBill ? 'invoice' : 'note',
    supplier, supplier_read: ex.supplier || null,
    invoice_number: invoiceNumber, docket_number: docketNumber,
    bill: bill ? { number: bill.bill_number, amount: bill.amount, on_po: !!bill.po_id } : null,
    note_date: ex.bill_date || null,
    lines: lines.filter(l => l.delivered > 0).map(l => ({ line_id: null, description: l.description, part_number: l.part_number, qty: l.delivered, qty_ordered: l.ordered, qty_backordered: l.backordered })),
    came: lines.filter(l => l.delivered > 0).length, to_come: lines.filter(l => !(l.delivered > 0)).length,
    pos: offers.slice(0, 8), picked,
  };
}

// What was read off a photo, loaded back from storage for the receive step.
async function loadNote(admin, filePath) {
  if (!/^deliveries\/[\w-]+\/[\w.-]+$/.test(String(filePath || ''))) throw new Error('That photo was not found. Take it again.');
  const { data, error } = await admin.storage.from(BUCKET).download(`${filePath}.json`);
  if (error || !data) throw new Error('That photo was not found. Take it again.');
  const { file_hash: file = null, ...ex } = JSON.parse(Buffer.from(await data.arrayBuffer()).toString('utf8'));
  return { ex, isBill: isBillDoc(ex), file };
}

module.exports = { readDeliveryNote, loadNote, noteLines, fingerprint, paperKey, pairedBill };
