// Price list jobs: work billed at fixed prices, not time (backlog items 109 and 165). The one copy of
// how: setting a job up, the crew's sheets, what the job is charged, the client's booking questions,
// the price emails and the upgrade quote. Which lists there are and how they differ (disconnect and
// reconnect, subcontract solar install) is public/js/service-lists.js; every read here is for one list,
// the one the job is on (projects.service_list). Called by service-job.js (staff), service-booking.js
// (the client's link, no login), service-prices.js (the price list page), portal-requests.js (a request
// from the portal), job-actuals.js and create-invoice.js / update-invoice-lines.js (the invoice). Plain
// inputs, plain results; throws Refused (statusCode 400) with a message a person can read.
//
//   setupServiceJob(admin, projectId, actorId, { list, emailQuestions })  make a job a price list job
//   sheetData(admin, projectId, { withPrices })                     the sheet: items, quantities, photos
//   saveSheet(admin, projectId, user, input, { pricing })           quantities, and finishing a sheet
//   saveAnswer(admin, projectId, user, input)                       one photo or yes / no on the sheet
//   pricedLines(lines)                                              each line at the price list price
//   serviceActuals(admin, projectId, centres, invItems)             per cost centre, for the invoice panel
//   forceServicePrices(admin, projectId, claims)                    an invoice never carries another price
//   bookingByToken / saveBooking                                    the client's answers
//   priceListByToken(admin, token) / priceListLink(admin, list)     the price list page and its link
//   prebuildPrices(admin, list)                                     the prebuilds' own prices, for the editor
//   priceEmailDraft / sendPriceEmail / sendQuestionsEmail
// Writes projects (service_* columns), cost_centres, job_service_lines, job_sheet_answers, job_tasks,
// job_contacts, project_photos, clients, activity_log, notifications.

const crypto = require('crypto');
const { publicBaseUrl } = require('./site-url');
const { prebuildUnitPrice } = require('./invoice-items');
const { SERVICE_LISTS, serviceListOf, serviceStartQuantity, serviceQuestionShows } = require('../../../public/js/service-lists.js');

const UPGRADE_NOTE = 'Refitting your panels is already covered in your roofing quote, so it is allowed for in this price.';

class Refused extends Error { constructor(msg) { super(msg); this.statusCode = 400; } }
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const money = (n) => `$${r2(n).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);
const jobRef = (p) => (p.job_number ? `J${p.job_number}` : p.quote_number ? `Q${p.quote_number}` : 'Job');
const must = ({ data, error }) => { if (error) throw error; return data; };

// ---------------------------------------------------------------- prices

// A line at the price list price. The quantity charged is never under the item's minimum; the price
// each is split between the two visits by the item's disconnect share, to the cent, so the two
// halves always add back to the price.
function pricedLine(l) {
  const counted = Number(l.quantity) || 0;
  const min = Number(l.min_quantity) || 0;
  const quantity = counted > 0 ? Math.max(counted, min) : 0;
  const unitPrice = r2(l.unit_price);
  const disconnectUnit = r2(unitPrice * (Number(l.disconnect_share) || 0) / 100);
  const underMin = counted > 0 && counted < min;
  return {
    id: l.id, prebuildId: l.prebuild_id, counted, quantity, unitPrice, unitLabel: l.unit_label || 'each',
    description: underMin ? `${l.description} (${counted} on site, minimum ${min})` : l.description,
    amount: r2(quantity * unitPrice),
    disconnectUnit, reconnectUnit: r2(unitPrice - disconnectUnit),
  };
}
const pricedLines = (lines) => (lines || []).map(pricedLine).filter((l) => l.quantity > 0);

// One list's rows, each at today's price. A row that follows its prebuild takes the prebuild's own price
// (labour, plus materials with our markup), so a price changed there changes the list by itself; a
// prebuild with nothing in it never makes a row free. A row with its own words (label) leaves out the
// prebuild's description, which was written for a quote.
async function listRows(admin, list) {
  const [rows, settings] = await Promise.all([
    admin.from('service_price_items')
      .select('prebuild_id, heading, label, shown, unit_price, unit_label, min_quantity, disconnect_share, fills_from, follows_prebuild, crew_counts, sort_order, prebuilds(name, client_description, subcategory, prebuild_components(item_type, quantity, unit_cost))')
      .eq('list', list.key).order('sort_order').then(must),
    admin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle().then(must),
  ]);
  return (rows || []).map((r) => {
    const prebuild = r.prebuilds || {};
    return {
      ...r, unit_price: (r.follows_prebuild && ownPrice(prebuild, settings)) || Number(r.unit_price) || 0,
      name: r.label || prebuild.name || 'Item', group: r.heading || prebuild.subcategory || '', about: r.label ? '' : prebuild.client_description || '',
    };
  });
}
function ownPrice(prebuild, settings) {
  const unit = prebuildUnitPrice(prebuild, Number(settings && settings.default_markup_percent) || 45);
  return r2(unit.labour + unit.material);
}

// For the price list editor: what each prebuild on the list, or in its category, comes to by itself.
async function prebuildPrices(admin, listKey) {
  const list = serviceListOf(listKey);
  const cols = 'id, prebuild_components(item_type, quantity, unit_cost)';
  const [onList, inCategory, settings] = await Promise.all([
    admin.from('service_price_items').select(`prebuilds(${cols})`).eq('list', list.key).then(must),
    admin.from('prebuilds').select(cols).eq('category', list.name).then(must),
    admin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle().then(must),
  ]);
  const prices = {};
  [...(onList || []).map((r) => r.prebuilds), ...(inCategory || [])].filter(Boolean).forEach((p) => { prices[p.id] = ownPrice(p, settings); });
  return { prices };
}

// A job's line for one price list row, and the same line at another quantity. The price is copied from the
// list once, when the line is made, and stays.
const lineFrom = (projectId, s, quantity, userId) => ({
  project_id: projectId, prebuild_id: s.prebuild_id, description: s.name, unit_label: s.unit_label, quantity, unit_price: s.unit_price,
  min_quantity: s.min_quantity, disconnect_share: s.disconnect_share, sort_order: s.sort_order, created_by: userId, updated_at: new Date().toISOString(),
});
const lineAt = (l, quantity) => ({
  project_id: l.project_id, prebuild_id: l.prebuild_id, description: l.description, unit_label: l.unit_label, quantity, unit_price: l.unit_price,
  min_quantity: l.min_quantity, disconnect_share: l.disconnect_share, sort_order: l.sort_order, created_by: l.created_by, updated_at: new Date().toISOString(),
});
// all of them in one write, so a sheet is never half saved
async function writeLines(admin, lines) {
  if (lines.length) must(await admin.from('job_service_lines').upsert(lines, { onConflict: 'project_id,prebuild_id' }).select('id'));
}

async function jobLines(admin, projectId) {
  return must(await admin.from('job_service_lines').select('*').eq('project_id', projectId).order('sort_order')) || [];
}

// The cost centres a price list job is costed to: one a visit. A job with one visit has the same one
// as both, and carries each line's whole price.
function serviceCentres(centres) {
  const list = Object.values(SERVICE_LISTS).find((l) => (centres || []).some((c) => c.bill_group === l.name));
  const group = list ? centres.filter((c) => c.bill_group === list.name) : [];
  const disconnect = list ? group.find((c) => c.name === list.centres[0]) || group[0] : null;
  const reconnect = list && list.centres.length > 1 ? group.find((c) => c.name === list.centres[1]) || group.find((c) => c !== disconnect) || disconnect : disconnect;
  return { disconnect, reconnect, ids: new Set(group.map((c) => c.id)) };
}

// For the invoice panel and Left to invoice: what each of the job's price list cost centres still has to bill.
// A line is billed for a cost centre once an invoice line on that cost centre carries its prebuild;
// what is left is the quantity charged less the quantity already on invoices.
// invItems: the job's invoice_line_items ({ cost_centre_id, prebuild_id, kind, quantity, invoices }). Every
// invoice counts, the one being edited too: its own lines are already in the panel.
async function serviceActuals(admin, projectId, centres, invItems) {
  const { disconnect, reconnect, ids } = serviceCentres(centres);
  if (!disconnect) return { ids, byCentre: {}, lines: [] };
  const lines = pricedLines(await jobLines(admin, projectId));
  const billedQty = (centreId, prebuildId) => (invItems || [])
    .filter((i) => i.kind === 'prebuild' && i.cost_centre_id === centreId && i.prebuild_id === prebuildId)
    .reduce((s, i) => s + (Number(i.quantity) || 0), 0);
  const invoiceNumber = (centreId, prebuildId) => ((invItems || []).find((i) => i.kind === 'prebuild' && i.cost_centre_id === centreId && i.prebuild_id === prebuildId) || {}).invoices?.invoice_number || null;
  const byCentre = {};
  const add = (centre, l, unit) => {
    if (!(unit > 0)) return;
    const left = r2(l.quantity - billedQty(centre.id, l.prebuildId));
    (byCentre[centre.id] = byCentre[centre.id] || []).push({
      prebuildId: l.prebuildId, name: l.description, quantity: Math.max(0, left), fullQuantity: l.quantity, unitPrice: unit,
      invoiced: left <= 0.004, invoiceNumber: invoiceNumber(centre.id, l.prebuildId),
    });
  };
  lines.forEach((l) => {
    if (disconnect.id === reconnect.id) { add(disconnect, l, l.unitPrice); return; }
    add(disconnect, l, l.disconnectUnit);
    add(reconnect, l, l.reconnectUnit);
  });
  return { ids, byCentre, lines };
}

// An invoice on a price list job never carries another price for a price list line: whatever the
// panel sent, a prebuild on one of those cost centres that is on the job's sheet is priced here.
// Changes the claims in place. Does nothing on any other job.
async function forceServicePrices(admin, projectId, claims) {
  const project = must(await admin.from('projects').select('service_price_job').eq('id', projectId).maybeSingle());
  if (!project || !project.service_price_job) return;
  const centres = must(await admin.from('cost_centres').select('id, name, bill_group, sort_order').eq('project_id', projectId).order('sort_order'));
  const { disconnect, reconnect, ids } = serviceCentres(centres);
  if (!disconnect) return;
  const byPrebuild = new Map(pricedLines(await jobLines(admin, projectId)).map((l) => [l.prebuildId, l]));
  (claims || []).forEach((c) => {
    if (!ids.has(c.costCentreId)) return;
    (c.items || []).forEach((it) => {
      const l = it && it.kind === 'prebuild' ? byPrebuild.get(it.prebuildId) : null;
      if (!l) return;
      it.unitPrice = disconnect.id === reconnect.id ? l.unitPrice : (c.costCentreId === disconnect.id ? l.disconnectUnit : l.reconnectUnit);
      it.description = l.description;
    });
  });
}

// ---------------------------------------------------------------- setting a job up

async function officeIds(admin) {
  return require('./portal-requests').officeIds(admin);
}
async function tell(admin, ids, { title, body, link, dedupe }) {
  for (const uid of ids) await admin.rpc('create_notification', { p_user: uid, p_kind: 'booking_reminder', p_title: title, p_body: body, p_link: link, p_actor: null, p_dedupe: dedupe });
}
const log = (admin, projectId, action, description) => admin.from('activity_log').insert({ entity_type: 'project', entity_id: projectId, action, description });

async function readProject(admin, projectId) {
  const p = must(await admin.from('projects').select('id, name, job_number, quote_number, proposal_template, source_quote_id, client_id, client_name, client_email, client_phone, client_address, client_site_id, address_parts, lat, lng, service_price_job, service_list, service_booking, service_booking_token, service_state').eq('id', projectId).maybeSingle());
  if (!p) throw new Refused('That job was not found.');
  return p;
}

async function readServiceJob(admin, projectId) {
  const p = await readProject(admin, projectId);
  if (!p.service_price_job) throw new Refused('This job is not billed from a price list.');
  return { p, list: serviceListOf(p.service_list) };
}
// The first sheet is finished: the panels are off, or the install is done. The booking answers are closed
// from then on, and the price is the one counted.
const isClosed = (list, state) => !!(state && state[list.sheets[0].key] && state[list.sheets[0].key].finished_at);

// Makes a job a price list job: marked with its list, a cost centre a visit that bill as one, the
// sheets as tasks, and the client's link to the booking questions. A job with one cost centre keeps it
// as the first visit, so hours and materials already on it stay where they are. Safe to call twice.
async function setupServiceJob(admin, projectId, actorId, { list: listKey = 'reconnect', emailQuestions = false } = {}) {
  const list = serviceListOf(listKey);
  if (list.key !== listKey) throw new Refused('That is not one of our price lists.');
  const p = await readProject(admin, projectId);
  if (!p.job_number) throw new Refused(`Only a job can be ${list.what} job.`);
  if (p.source_quote_id) throw new Refused('This job came from a quote, so it is invoiced against the quote.');
  if (p.service_price_job && serviceListOf(p.service_list).key !== list.key) throw new Refused(`This job is already ${serviceListOf(p.service_list).what} job.`);
  if (!p.service_price_job) {
    const { count, error } = await admin.from('invoices').select('id', { count: 'exact', head: true }).eq('project_id', projectId);
    if (error) throw error;
    if (count) throw new Refused('This job already has an invoice, so its type stays as it is. Add the price list prebuilds to its next invoice instead.');
  }
  const centres = must(await admin.from('cost_centres').select('id, name, sort_order, bill_group, variation_entry_id').eq('project_id', projectId).order('sort_order')) || [];
  const own = centres.filter((c) => !c.variation_entry_id);
  const settings = must(await admin.from('company_settings').select('default_markup_percent').eq('id', 1).maybeSingle());
  const markup = Number(settings && settings.default_markup_percent) || 45;
  const lastSort = centres.reduce((m, c) => Math.max(m, Number(c.sort_order) || 0), 0);
  for (const [i, name] of list.centres.entries()) {
    if (centres.some((c) => c.bill_group === list.name && c.name === name)) continue;
    if (i === 0 && own.length === 1 && !own[0].bill_group) must(await admin.from('cost_centres').update({ name, bill_group: list.name }).eq('id', own[0].id).select('id'));
    else must(await admin.from('cost_centres').insert({ project_id: projectId, name, bill_group: list.name, sort_order: lastSort + 1 + i, markup_percent: markup }).select('id'));
  }
  const state = { ...(p.service_state || {}) };
  if (!state.tasks) {
    const rows = must(await admin.from('job_tasks').insert(list.sheets.map((sh) => (
      { project_id: projectId, description: sh.task, task_type: 'onsite', required_before_scheduling: false, created_by: actorId || null }
    ))).select('id'));
    state.tasks = Object.fromEntries(list.sheets.map((sh, i) => [sh.key, rows[i].id]));
  }
  const token = p.service_booking_token || crypto.randomUUID();
  must(await admin.from('projects').update({ service_price_job: true, service_list: list.key, proposal_template: 'direct_job', service_booking_token: token, service_state: state }).eq('id', projectId).select('id'));
  if (!p.service_price_job) await log(admin, projectId, 'job_type', `Job type set to ${list.name} (billed from the ${list.listName})`);

  let questions = null;
  if (emailQuestions && !p.service_booking) {
    try { await sendQuestionsEmail(admin, projectId, actorId); questions = 'sent'; } catch (err) { questions = err.message; }
  }
  return { ok: true, bookingUrl: bookingUrl(token), questions };
}

const bookingUrl = (token) => `${publicBaseUrl()}/booking-questions.html?token=${token}`;

// ---------------------------------------------------------------- the sheet

// The crew's photo list for this price list. One made before there were two lists is the reconnect's.
async function sheetTemplate(admin, list) {
  const templates = must(await admin.from('inspection_checklist_templates').select('id, service_list').eq('checklist_type', 'job_sheet').eq('active', true).order('sort_order'));
  const template = (templates || []).find((t) => serviceListOf(t.service_list).key === list.key);
  if (!template) return [];
  return must(await admin.from('inspection_checklist_items').select('id, item_type, label, description, required, sort_order').eq('template_id', template.id).order('sort_order')) || [];
}

async function sheetData(admin, projectId, { withPrices = false } = {}) {
  const { p, list } = await readServiceJob(admin, projectId);
  const [rows, lines, template, answers, settings] = await Promise.all([
    listRows(admin, list),
    jobLines(admin, projectId),
    sheetTemplate(admin, list),
    admin.from('job_sheet_answers').select('item_id, answer_yes_no, photo_path').eq('project_id', projectId).then(must),
    admin.from('company_settings').select([list.settings.questions, list.settings.autoEmail].filter(Boolean).join(', ')).eq('id', 1).maybeSingle().then(must),
  ]);
  const lineBy = new Map(lines.map((l) => [l.prebuild_id, l]));
  // every shown item, plus anything already counted on this job even if it has since been hidden. What only
  // the office fills in (travel, a wasted trip) is not on the crew's sheet.
  const items = rows.filter((s) => (s.shown || lineBy.has(s.prebuild_id)) && (withPrices || s.crew_counts !== false)).map((s) => {
    const line = lineBy.get(s.prebuild_id);
    const start = serviceStartQuantity(s.fills_from, p.service_booking);
    return {
      prebuildId: s.prebuild_id, name: line ? line.description : s.name, group: s.group,
      unitLabel: s.unit_label, quantity: line ? Number(line.quantity) || 0 : (start || 0), fromBooking: start != null && (!line || (!!list.confirms && Number(line.quantity) === start)),
      ...(s.crew_counts === false ? { office: true } : {}),
      ...(withPrices ? { unitPrice: Number(line ? line.unit_price : s.unit_price) || 0, minQuantity: Number(line ? line.min_quantity : s.min_quantity) || null } : {}),
    };
  });
  const answerBy = new Map((answers || []).map((a) => [a.item_id, a]));
  const checklist = template.map((it) => {
    const a = answerBy.get(it.id);
    return { id: it.id, type: it.item_type, label: it.label, description: it.description || '', needed: !!it.required, photo: (a && a.photo_path) || null, answer: a ? a.answer_yes_no : null };
  });
  const isDone = (c) => (c.type === 'photo' ? !!c.photo : c.answer !== null && c.answer !== undefined);
  const questions = (settings && settings[list.settings.questions]) || [];
  const closed = isClosed(list, p.service_state);
  const out = {
    project: { id: p.id, ref: jobRef(p), name: p.name, clientName: p.client_name, address: p.client_address },
    list: list.key, sheets: list.sheets, closed,
    items, checklist, missing: checklist.filter((c) => c.needed && !isDone(c)).map((c) => c.label),
    state: p.service_state || {},
    booking: questions.map((q) => ({ label: q.label, value: (p.service_booking || {})[q.key] })).filter((b) => b.value !== undefined && b.value !== null && b.value !== ''),
    booked: !!p.service_booking,
  };
  if (withPrices) {
    const totalled = (priced) => ({ lines: priced, total: r2(priced.reduce((s, l) => s + l.amount, 0)) });
    Object.assign(out, totalled(pricedLines(lines)));
    // what it should come to from the booking answers, until the crew have counted
    const expected = list.confirms && !closed ? totalled(pricedLines(items.map((i) => ({
      prebuild_id: i.prebuildId, description: i.name, unit_label: i.unitLabel, quantity: i.quantity, unit_price: i.unitPrice, min_quantity: i.minQuantity,
    })))) : null;
    out.expected = expected && expected.lines.length ? expected : null;
    out.questions = questions;
    out.answers = p.service_booking || {};
    out.bookingUrl = p.service_booking_token ? bookingUrl(p.service_booking_token) : null;
    out.clientEmail = p.client_email || '';
    out.autoEmail = !!(settings && list.settings.autoEmail && settings[list.settings.autoEmail]);
  }
  return out;
}

// input: { kind: one of the list's sheets, quantities: { prebuildId: number }, worthReplacing, finish }
// Quantities only: the price is copied from the price list the first time an item is counted on a
// job and never taken from the caller. What only the office fills in is taken from a pricing role
// alone; when the crew finish without it, it goes on as the booking answers have it. All the lines
// go in as one write, so a sheet is never half saved.
async function saveSheet(admin, projectId, user, input, { pricing = false } = {}) {
  const { p, list } = await readServiceJob(admin, projectId);
  const sheet = list.sheets.find((sh) => sh.key === input.kind) || list.sheets[0];
  const isFirst = sheet === list.sheets[0];
  const quantities = input.quantities && typeof input.quantities === 'object' ? input.quantities : {};
  const [rows, lines] = await Promise.all([listRows(admin, list), jobLines(admin, projectId)]);
  const lineBy = new Map(lines.map((l) => [l.prebuild_id, l]));
  const now = new Date().toISOString();
  const changed = [];
  rows.forEach((s) => {
    const line = lineBy.get(s.prebuild_id);
    const start = serviceStartQuantity(s.fills_from, p.service_booking) || 0;
    const office = s.crew_counts === false;
    let qty;
    if (s.prebuild_id in quantities && (!office || pricing)) qty = Number(quantities[s.prebuild_id]);
    else if (input.finish && office && !line && s.shown) qty = start;
    else return;
    if (!Number.isFinite(qty) || qty < 0 || qty > 100000) throw new Refused('A quantity is not a number.');
    if (line) {
      if (Number(line.quantity) !== qty) changed.push(lineAt(line, qty));
      return;
    }
    if (qty > 0 && !s.shown) throw new Refused('That item is no longer on the price list.');
    // a zero is kept where the booking answers said otherwise, or the next sheet would fill it in again
    if (qty > 0 || (s.shown && start > 0)) changed.push(lineFrom(projectId, s, qty, user.id));
  });
  await writeLines(admin, changed);
  if (!input.finish) return { ok: true, finished: false };

  const state = { ...(p.service_state || {}) };
  const first = !(state[sheet.key] && state[sheet.key].finished_at);
  state[sheet.key] = { finished_at: now, finished_by: user.id, ...(sheet.worth ? { worth_replacing: !!input.worthReplacing } : {}) };
  must(await admin.from('projects').update({ service_state: state }).eq('id', projectId).select('id'));
  const taskId = state.tasks && state.tasks[sheet.key];
  if (taskId) await admin.from('job_tasks').update({ completed: true, completed_by: user.id, completed_at: now }).eq('id', taskId).eq('completed', false);

  const data = await sheetData(admin, projectId, { withPrices: true });
  const ref = jobRef(p);
  await log(admin, projectId, 'job_sheet', `${sheet.name} sheet finished: ${data.lines.map((l) => `${l.counted} x ${l.description}`).join(', ') || 'nothing counted'}${data.missing.length ? `. Photos not taken: ${data.missing.join(', ')}` : ''}`);
  let upgrade = null;
  if (first) {
    let emailed = false;
    if (isFirst && data.autoEmail && p.client_email) {
      try { await sendPriceEmail(admin, projectId, user.id, await priceEmailDraft(admin, projectId)); emailed = true; } catch (err) { console.error('service price email not sent', ref, err.message); }
    }
    await tell(admin, await officeIds(admin), {
      title: `${ref}: ${sheet.name.toLowerCase()} done, ${!isFirst ? 'ready to invoice' : emailed ? 'price sent' : 'check and send the price'}`,
      body: `${p.name || ''}: ${money(data.total)} ex GST from the ${list.listName}.${data.missing.length ? ` Photos not taken: ${data.missing.join(', ')}.` : ''}`.trim(),
      link: `/project.html?id=${projectId}`, dedupe: `service-sheet:${projectId}:${sheet.key}`,
    });
    if (sheet.worth && input.worthReplacing) upgrade = await createUpgradeQuote(admin, p, user.id, data);
  }
  return { ok: true, finished: true, missing: data.missing, upgrade };
}

// input: { itemId, photoPath?, answerYesNo? }. A photo also lands in the job's Photos, named by the item.
async function saveAnswer(admin, projectId, user, input) {
  await readServiceJob(admin, projectId);
  const item = must(await admin.from('inspection_checklist_items').select('id, label, item_type, inspection_checklist_templates!inner(checklist_type)').eq('id', input.itemId || '').eq('inspection_checklist_templates.checklist_type', 'job_sheet').maybeSingle());
  if (!item) throw new Refused('That is not an item on the sheet.');
  const row = { project_id: projectId, item_id: item.id, answered_by: user.id, answered_at: new Date().toISOString() };
  if (item.item_type === 'photo') {
    const path = clean(input.photoPath, 1000);
    // only a file in our own photo storage, never an address typed in from outside
    if (!path.startsWith(`${String(process.env.SUPABASE_URL || '').replace(/\/+$/, '')}/storage/v1/object/public/site-photos/`)) throw new Refused('The photo did not upload. Try again.');
    row.photo_path = path;
    must(await admin.from('project_photos').insert({ project_id: projectId, staff_id: user.id, url: path, caption: item.label }).select('id'));
  } else {
    row.answer_yes_no = !!input.answerYesNo;
  }
  must(await admin.from('job_sheet_answers').upsert(row, { onConflict: 'project_id,item_id' }).select('id'));
  return { ok: true };
}

// ---------------------------------------------------------------- the client's booking questions

async function questionSet(admin, list) {
  const s = must(await admin.from('company_settings').select(`${list.settings.questions}, company_name, phone, logo_url`).eq('id', 1).maybeSingle());
  return { questions: (s && s[list.settings.questions]) || [], company: { name: (s && s.company_name) || 'Thomson Energy', phone: (s && s.phone) || '', logo: (s && s.logo_url) || '' } };
}

async function bookingByToken(admin, token) {
  if (!/^[0-9a-f-]{36}$/i.test(String(token || ''))) return null;
  const p = must(await admin.from('projects').select('id, name, job_number, quote_number, client_name, client_address, service_booking, service_state, service_price_job, service_list').eq('service_booking_token', token).maybeSingle());
  if (!p || !p.service_price_job) return null;
  const list = serviceListOf(p.service_list);
  const { questions, company } = await questionSet(admin, list);
  const closed = isClosed(list, p.service_state);
  return { id: p.id, list: list.key, ref: jobRef(p), name: p.name, clientName: p.client_name, address: p.client_address, questions, answers: p.service_booking || {}, closed, company };
}

// Keeps only answers to the questions we ask, each as its own type. A question that does not apply is
// left out, a blank one takes its default, and one the price needs has to be answered.
function checkAnswers(questions, input) {
  const out = {};
  (questions || []).forEach((q) => {
    if (!serviceQuestionShows(q, out)) return;
    let v = input ? input[q.key] : undefined;
    if (v === undefined || v === null || v === '') v = q.default;
    if (v === undefined || v === null || v === '') {
      if (q.needed) throw new Refused(`Answer "${q.label}"`);
      return;
    }
    if (q.type === 'number') {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n) || n < 0 || n > 5000) throw new Refused(`"${q.label}" needs a number.`);
      out[q.key] = n;
    } else if (q.type === 'date') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw new Refused(`"${q.label}" needs a date.`);
      out[q.key] = String(v);
    } else if (q.type === 'choice') {
      if (!(q.options || []).includes(v)) throw new Refused(`Pick one of the choices for "${q.label}".`);
      out[q.key] = v;
    } else {
      out[q.key] = clean(v, q.type === 'longtext' ? 2000 : 200);
    }
  });
  return out;
}

// who: the words for the activity line ("the client, from the emailed link", a portal email, "the
// office"). quiet: the office filled it in, so the office is not told.
async function saveBooking(admin, projectId, input, who, { quiet = false } = {}) {
  const { p, list } = await readServiceJob(admin, projectId);
  if (isClosed(list, p.service_state)) throw new Refused(list.closed);
  const { questions } = await questionSet(admin, list);
  const answers = checkAnswers(questions, input);
  if (!Object.keys(answers).length) throw new Refused('Answer at least one question.');
  const firstTime = !p.service_booking;
  must(await admin.from('projects').update({ service_booking: answers }).eq('id', projectId).select('id'));
  // lines already on the job (the confirmation went out, or the sheet was opened early) follow the new
  // answers, unless someone counted something else
  if (list.confirms) {
    const [rows, lines] = await Promise.all([listRows(admin, list), jobLines(admin, projectId)]);
    const startBy = new Map(rows.map((s) => [s.prebuild_id, s.fills_from]));
    await writeLines(admin, lines.flatMap((l) => {
      const [was, is] = [p.service_booking, answers].map((b) => serviceStartQuantity(startBy.get(l.prebuild_id), b));
      return was !== null && Number(l.quantity) === was && is !== was ? [lineAt(l, is)] : [];
    }));
  }
  // the homeowner goes on the job as the site contact, once
  if (answers.homeowner_name) {
    const existing = must(await admin.from('job_contacts').select('id').eq('project_id', projectId).eq('side', 'site').eq('role', 'owner').limit(1));
    if (existing && existing.length) await admin.from('job_contacts').update({ name: answers.homeowner_name, phone: answers.homeowner_phone || null }).eq('id', existing[0].id);
    else await admin.from('job_contacts').insert({ project_id: projectId, side: 'site', role: 'owner', name: answers.homeowner_name, phone: answers.homeowner_phone || null, created_by: null });
  }
  const summary = questions.filter((q) => answers[q.key] !== undefined).map((q) => `${q.label} ${answers[q.key]}`).join('; ').slice(0, 900);
  await log(admin, projectId, 'service_booking', `Booking questions answered by ${who}: ${summary}`);
  if (!quiet) await tell(admin, await officeIds(admin), {
    title: `${jobRef(p)}: booking questions answered`, body: `${p.name || ''}: ${summary}`.slice(0, 280),
    link: `/project.html?id=${projectId}`, dedupe: `service-booking:${projectId}:${firstTime ? 'first' : Date.now()}`,
  });
  return { ok: true };
}

const pricesUrl = (token) => `${publicBaseUrl()}/service-prices.html?token=${token}`;
async function priceListLink(admin, listKey) {
  const { token } = serviceListOf(listKey).settings;
  return pricesUrl(must(await admin.from('company_settings').select(token).eq('id', 1).single())[token]);
}

// The price list page: the shown items at their prices, for whoever holds that list's token.
async function priceListByToken(admin, token) {
  if (!/^[0-9a-f-]{36}$/i.test(String(token || ''))) return null;
  const lists = Object.values(SERVICE_LISTS);
  const cols = lists.flatMap((l) => [l.settings.token, l.settings.card]).filter(Boolean).join(', ');
  const s = must(await admin.from('company_settings').select(`${cols}, company_name, abn, phone, website, logo_url`).eq('id', 1).maybeSingle());
  const list = s && lists.find((l) => s[l.settings.token] === token);
  if (!list) return null;
  const rows = await listRows(admin, list);
  return {
    list: list.key, title: list.editorTitle, card: (list.settings.card && s[list.settings.card]) || null,
    company: { name: s.company_name || 'Thomson Energy', abn: s.abn || '', phone: s.phone || '', website: s.website || '', logo: s.logo_url || '' },
    items: rows.filter((r) => r.shown).map((r) => ({
      name: r.name, description: r.about, group: r.group, unitPrice: r2(r.unit_price), unitLabel: r.unit_label, minQuantity: Number(r.min_quantity) || null,
    })),
  };
}

// ---------------------------------------------------------------- emails

async function sendQuestionsEmail(admin, projectId, userId) {
  const { p, list } = await readServiceJob(admin, projectId);
  if (!p.client_email) throw new Refused('The client has no email on the job, so the booking questions were not sent. Copy the link from the job instead.');
  const { sendAsUser } = require('./send-recorded-email');
  const { questions } = await questionSet(admin, list);
  const bodyText = [
    `Hi ${firstName(p.client_name)},`,
    '',
    list.confirms
      ? `Thanks for the job at ${p.client_address || 'your site'} (${jobRef(p)}). So we can confirm it and send you the expected price, could you fill in these questions from your job pack:`
      : `Thanks for the job at ${p.client_address || 'your site'} (${jobRef(p)}). So we turn up with the right gear, could you answer ${questions.length} quick questions:`,
    '',
    `[[button: Answer the booking questions | ${bookingUrl(p.service_booking_token)}]]`,
    '',
    `It takes ${list.confirms ? 'a few minutes' : 'about a minute'}, and you can change your answers ${list.changeUntil}.`,
  ].join('\n');
  await sendAsUser(admin, { userId, to: p.client_email, subject: `${jobRef(p)}: a few questions before we book ${p.client_address || 'your job'}`, bodyText, tagProjectId: projectId, tagKind: 'client' });
  await log(admin, projectId, 'service_booking', `Booking questions emailed to ${p.client_email}`);
  return { ok: true };
}

const firstName = (name) => String(name || '').split(' ')[0] || 'there';
const priceRows = (lines) => lines.map((l) => `${l.description}: ${l.quantity} x ${money(l.unitPrice)} = ${money(l.amount)}`);

// The emails the office checks and sends. kind: 'confirm' is the booking confirmation with the expected
// price and the terms, before the install; anything else is the price once the first sheet is finished.
async function priceEmailDraft(admin, projectId, kind) {
  const data = await sheetData(admin, projectId, { withPrices: true });
  const p = data.project;
  const list = serviceListOf(data.list);
  const site = p.address || 'the site';
  if (list.confirms && kind === 'confirm') {
    if (!data.expected || !data.booked) throw new Refused('Fill in the job details first.');
    const s = must(await admin.from('company_settings').select(list.settings.card).eq('id', 1).maybeSingle());
    const terms = ((s && s[list.settings.card]) || {}).terms || [];
    return {
      to: data.clientEmail, subject: `${p.ref}: booking confirmation for ${site}`,
      bodyText: [
        `Hi ${firstName(p.clientName)},`,
        '',
        `Thanks for the install at ${site} (${p.ref}). This is what we have for it, so tell us if any of it is wrong:`,
        '',
        ...data.booking.map((b) => `${b.label} ${b.value}`),
        '',
        'From those answers and our rate card, we expect it to come to:',
        '',
        ...priceRows(data.expected.lines),
        '',
        `Expected total: ${money(data.expected.total)} plus GST`,
        '',
        'The final price is what goes in on the day, counted on our sheet with photos.',
        '',
        `[[button: Open the rate card | ${await priceListLink(admin, list.key)}]]`,
        ...(terms.length ? ['', 'Terms', ...terms.map((t) => `- ${t}`)] : []),
      ].join('\n'),
    };
  }
  if (list.confirms) {
    if (!data.closed) throw new Refused('The install sheet is not finished yet, so there is no final price to send.');
    return {
      to: data.clientEmail, subject: `${p.ref}: price for the install at ${site}`,
      bodyText: [
        `Hi ${firstName(p.clientName)},`,
        '',
        `The install at ${site} (${p.ref}) is finished. This is what it comes to from the rate card, counted on the day:`,
        '',
        ...priceRows(data.lines),
        '',
        `Total: ${money(data.total)} plus GST`,
        '',
        'Your invoice follows. Call us if any of it is not what you expected.',
      ].join('\n'),
    };
  }
  const bodyText = [
    `Hi ${firstName(p.clientName)},`,
    '',
    `The panels are off at ${site} (${p.ref}). This is what the job comes to from the price list, so you can let your customer know about anything extra:`,
    '',
    ...priceRows(data.lines),
    '',
    `Total: ${money(data.total)} plus GST`,
    '',
    'One invoice follows once the panels are back on. Call us if any of it is not what you expected.',
  ].join('\n');
  return { to: data.clientEmail, subject: `${p.ref}: price after the disconnect at ${site}`, bodyText };
}

async function sendPriceEmail(admin, projectId, userId, input) {
  const to = clean(input.to, 300);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+/.test(to)) throw new Refused('The client has no email. Add one, then send.');
  const subject = clean(input.subject, 200);
  const bodyText = clean(input.bodyText, 12000);
  if (!subject || !bodyText) throw new Refused('The email needs a subject and some words.');
  const { list } = await readServiceJob(admin, projectId);
  const confirm = !!list.confirms && input.kind === 'confirm';
  // a confirmed job carries its expected lines from here on: the prices stay as confirmed, and a company
  // that pays before the install day can be invoiced from them
  if (confirm) {
    const [data, rows] = await Promise.all([sheetData(admin, projectId, { withPrices: true }), listRows(admin, list)]);
    const made = new Set((await jobLines(admin, projectId)).map((l) => l.prebuild_id));
    const quantityBy = new Map(data.items.map((i) => [i.prebuildId, i.quantity]));
    if (!data.closed) await writeLines(admin, rows.filter((s) => !made.has(s.prebuild_id) && quantityBy.get(s.prebuild_id) > 0).map((s) => lineFrom(projectId, s, quantityBy.get(s.prebuild_id), userId)));
  }
  const { sendAsUser } = require('./send-recorded-email');
  await sendAsUser(admin, { userId, to, subject, bodyText, tagProjectId: projectId, tagKind: 'client' });
  const p = await readProject(admin, projectId);
  must(await admin.from('projects').update({ service_state: { ...(p.service_state || {}), [confirm ? 'confirmed_at' : 'price_sent_at']: new Date().toISOString() } }).eq('id', projectId).select('id'));
  await log(admin, projectId, 'service_price', `${confirm ? 'Booking confirmation with the expected price' : `Price after the ${list.sheets[0].name.toLowerCase()}`} emailed to ${to}`);
  return { ok: true };
}

// ---------------------------------------------------------------- the upgrade quote

// The crew said the old system is worth replacing: a draft quote for the homeowner (their own
// client record, the roofer as the referrer), with the sheet's photos copied across and a note for
// Sales with the refit share to allow for. Nothing is sent to anyone.
async function createUpgradeQuote(admin, p, userId, data) {
  const state = p.service_state || {};
  if (state.upgrade_quote_id) return { id: state.upgrade_quote_id };
  const b = p.service_booking || {};
  const homeowner = clean(b.homeowner_name, 120);
  let clientId = null;
  if (homeowner) {
    const made = must(await admin.from('clients').insert({ name: homeowner, phone: clean(b.homeowner_phone, 40) || null, address: p.client_address || null }).select('id').single());
    clientId = made.id;
  }
  const number = must(await admin.rpc('get_next_number_serverside', { counter_name: 'quote' }));
  const settings = must(await admin.from('company_settings').select('default_terms').eq('id', 1).maybeSingle());
  const refit = r2(data.lines.reduce((s, l) => s + l.quantity * l.reconnectUnit, 0));
  const brief = [
    `New solar system to replace the one taken off for the roof work on ${jobRef(p)} (${p.client_name || 'the roofer'}).`,
    `Staff only: the refit is already paid for through ${p.client_name || 'the roofer'}, so take ${money(refit)} ex GST off the install price. Do not show that figure. Put this line on the quote instead: "${UPGRADE_NOTE}"`,
    'The nameplate, cabling, rail and switchboard photos from the disconnect are in Photos.',
  ].join('\n\n');
  const quote = must(await admin.from('projects').insert({
    name: `New solar system: ${p.client_address || p.name || ''}`.slice(0, 120), quote_number: number,
    client_id: clientId, client_name: homeowner || 'Homeowner', client_phone: clean(b.homeowner_phone, 40) || null,
    client_address: p.client_address, client_site_id: null, ...(p.address_parts ? { address_parts: p.address_parts, lat: p.lat, lng: p.lng } : {}),
    proposal_template: 'solar', pipeline_stage: 'draft_quote', status: 'draft', sow_brief: brief, terms_text: (settings && settings.default_terms) || '',
    referrer_client_id: p.client_id || null, created_by: userId,
    service_state: { upgrade_of: p.id, refit_credit: refit },
  }).select('id, quote_number').single());
  const photos = must(await admin.from('project_photos').select('url, caption, staff_id').eq('project_id', p.id));
  if (photos && photos.length) await admin.from('project_photos').insert(photos.map((ph) => ({ project_id: quote.id, url: ph.url, caption: ph.caption, staff_id: ph.staff_id })));
  must(await admin.from('projects').update({ service_state: { ...(must(await admin.from('projects').select('service_state').eq('id', p.id).single()).service_state || {}), upgrade_quote_id: quote.id } }).eq('id', p.id).select('id'));
  await log(admin, p.id, 'service_upgrade', `Old system marked worth replacing: draft quote Q${quote.quote_number} made for ${homeowner || 'the homeowner'}`);
  await log(admin, quote.id, 'service_upgrade', `Made from ${jobRef(p)}'s disconnect sheet. Refit share to allow for: ${money(refit)} ex GST (staff only).`);
  await tell(admin, await officeIds(admin), {
    title: `Q${quote.quote_number}: quote a new system (from ${jobRef(p)})`, body: `The crew says the old system at ${p.client_address || 'the site'} is worth replacing. Draft quote made for ${homeowner || 'the homeowner'}.`,
    link: `/project.html?id=${quote.id}&tab=quote`, dedupe: `service-upgrade:${p.id}`,
  });
  return { id: quote.id, number: quote.quote_number };
}

module.exports = {
  Refused, serviceActuals, forceServicePrices,
  setupServiceJob, sheetData, saveSheet, saveAnswer,
  bookingByToken, saveBooking, priceListByToken, priceListLink, prebuildPrices, sendQuestionsEmail, priceEmailDraft, sendPriceEmail,
};
