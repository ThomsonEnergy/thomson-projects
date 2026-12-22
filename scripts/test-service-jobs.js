// Lasting check for the price list engine (netlify/functions/_shared/service-jobs.js, specs A46 and
// item 109): both lists from setting the job up to the invoice, against a small in-memory stand-in for
// the database. No network, no keys, under a second. Run it whenever the engine changes:
//   node scripts/test-service-jobs.js
//   node scripts/test-service-jobs.js <folder of an older checkout>   also proves a disconnect and
//       reconnect job gives the same results there and here
const path = require('path');
const Module = require('module');
const assert = require('assert');
const REPO = path.join(__dirname, '..');
const OLD = process.argv[2];
process.env.SUPABASE_URL = 'https://x.supabase.co';

// the email sender and the office list are outside this test
const sent = [];
const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/send-recorded-email$/.test(request)) return { sendAsUser: async (_a, m) => { sent.push(m); } };
  if (/\/portal-requests$/.test(request)) return { officeIds: async () => ['office'] };
  if (/^@|^web-push|^nodemailer/.test(request)) return {};
  return realLoad.apply(this, arguments);
};

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const clone = (x) => JSON.parse(JSON.stringify(x));

function fake(db) {
  const embed = (table, row) => {
    const r = clone(row);
    if (table === 'service_price_items') r.prebuilds = clone(db.prebuilds.find((p) => p.id === row.prebuild_id) || null);
    if (table === 'inspection_checklist_items') r.inspection_checklist_templates = clone(db.inspection_checklist_templates.find((t) => t.id === row.template_id));
    return r;
  };
  const from = (table) => {
    if (!db[table]) db[table] = [];
    const q = { f: [], op: 'select' };
    const run = () => {
      const hit = (r) => q.f.every((fn) => fn(r));
      let rows;
      if (q.op === 'insert') { rows = [].concat(q.body).map((b) => ({ id: uuid(), ...(table === 'job_tasks' ? { completed: false } : {}), ...clone(b) })); db[table].push(...rows); }
      else if (q.op === 'upsert') {
        const keys = q.conflict.split(',');
        rows = [].concat(q.body).map((b) => {
          const old = db[table].find((r) => keys.every((k) => r[k] === b[k]));
          if (old) return Object.assign(old, clone(b));
          const made = { id: uuid(), ...clone(b) }; db[table].push(made); return made;
        });
      } else if (q.op === 'update') { rows = db[table].filter(hit); rows.forEach((r) => Object.assign(r, clone(q.body))); }
      else if (q.op === 'delete') { rows = db[table].filter(hit); db[table] = db[table].filter((r) => !hit(r)); }
      else rows = db[table].filter((r) => hit(embed(table, r)));
      if (q.sort) rows = [...rows].sort((a, b) => (a[q.sort] || 0) - (b[q.sort] || 0));
      if (q.lim) rows = rows.slice(0, q.lim);
      const out = rows.map((r) => embed(table, r));
      if (q.one) return { data: out[0] || null, error: null };
      return { data: out, count: out.length, error: null };
    };
    const api = {
      select: () => api, order: (c) => { q.sort = c; return api; }, limit: (l) => { q.lim = l; return api; },
      insert: (b) => { q.op = 'insert'; q.body = b; return api; }, update: (b) => { q.op = 'update'; q.body = b; return api; },
      upsert: (b, o) => { q.op = 'upsert'; q.body = b; q.conflict = o.onConflict; return api; }, delete: () => { q.op = 'delete'; return api; },
      eq: (c, v) => { q.f.push((r) => c.split('.').reduce((x, k) => (x == null ? x : x[k]), r) === v); return api; },
      single: () => { q.one = true; return api; }, maybeSingle: () => { q.one = true; return api; },
      then: (ok, bad) => Promise.resolve().then(run).then(ok, bad),
    };
    return api;
  };
  return { from, rpc: async (name, a) => { db.rpc.push([name, a]); return { data: name === 'get_next_number_serverside' ? 900 : null, error: null }; } };
}

const QUESTIONS_R = [
  { key: 'panel_count', label: 'How many panels?', type: 'number' }, { key: 'old_roof', label: 'Old roof', type: 'choice', options: ['Tin', 'Tile'] },
  { key: 'new_roof', label: 'New roof', type: 'choice', options: ['Tin', 'Tile'] }, { key: 'roof_off_date', label: 'Panels off', type: 'date' },
  { key: 'homeowner_name', label: 'Homeowner', type: 'text' }, { key: 'homeowner_phone', label: 'Phone', type: 'text' },
];
const QUESTIONS_I = [
  { key: 'panel_count', label: 'How many solar panels?', type: 'number', needed: true },
  { key: 'roof', label: 'What is the roof?', type: 'choice', options: ['Tin (corrugated or Trimdek)', 'Klip-Lok or standing seam', 'Tile'], needed: true },
  { key: 'tile_feet', label: 'How many tile feet?', type: 'number', needed: true, only: { key: 'roof', is: 'Tile' } },
  { key: 'pitch', label: 'How steep?', type: 'choice', options: ['28 degrees or less', 'Over 28 degrees'], default: '28 degrees or less' },
  { key: 'inverter_count', label: 'How many inverters?', type: 'number', needed: true }, { key: 'dc_metres', label: 'DC metres', type: 'number', needed: true },
  { key: 'battery_count', label: 'How many batteries?', type: 'number' }, { key: 'battery_metres', label: 'Battery metres', type: 'number', only: { key: 'battery_count', over: 0 } },
  { key: 'distance', label: 'How far?', type: 'choice', options: ['Within 50 km', '50 to 100 km'], needed: true },
];

function seed(withInstall) {
  const db = { rpc: [], prebuilds: [], prebuild_components: [], service_price_items: [], activity_log: [], job_service_lines: [], invoices: [], clients: [],
    company_settings: [{ id: 1, default_markup_percent: 45, service_booking_questions: QUESTIONS_R, install_booking_questions: QUESTIONS_I, service_price_email_auto: false, service_prices_token: '11111111-1111-4111-8111-111111111111',
      install_card_token: '22222222-2222-4222-8222-222222222222', install_card: { terms: ['Due in 7 days.'], notes: {} }, company_name: 'Thomson Energy', default_terms: 'T' }],
    inspection_checklist_templates: [{ id: 'tr', name: 'R', checklist_type: 'job_sheet', active: true, sort_order: 1 }],
    inspection_checklist_items: [{ id: 'ir', template_id: 'tr', item_type: 'photo', label: 'Nameplate', required: true, sort_order: 1 }],
    projects: [{ id: 'job', name: 'Test', job_number: 77, client_name: 'Ray Roofer', client_email: 'r@x.test', client_address: '1 A St', client_id: 'c', proposal_template: 'direct_job' }],
    cost_centres: [{ id: 'cc', project_id: 'job', name: 'Labour & Materials', sort_order: 0, markup_percent: 45 }] };
  let sort = 0;
  const add = (id, name, price, o = {}) => {
    db.prebuilds.push({ id, name, category: o.cat || 'x', subcategory: o.sub || 'Solar', client_description: 'A LONG SCOPE FOR A QUOTE', prebuild_components: o.parts || [{ item_type: 'labour', quantity: 1, unit_cost: price }] });
    db.service_price_items.push({ prebuild_id: id, shown: true, unit_price: price, unit_label: 'each', min_quantity: null, disconnect_share: 0, fills_from: null, sort_order: ++sort, list: 'reconnect', heading: null, label: null, follows_prebuild: false, crew_counts: true, ...o.row });
  };
  add('r1', 'Panel off and on', 78.35, { row: { disconnect_share: 40, fills_from: 'panel_count', min_quantity: 10 } });
  add('r2', 'Roof type change', 20.05, { row: { disconnect_share: 0, fills_from: 'roof_change' } });
  add('r3', 'New isolator', 95, { row: { disconnect_share: 100 } });
  if (withInstall) {
    const I = (o) => ({ list: 'install', ...o });
    add('i1', 'Panel install', 99.98, { row: I({ fills_from: 'panel_count', min_quantity: 16 }) });
    add('i2', 'Solar DC Circuit (Per Metre)', 1, { cat: 'Electrical', row: I({ fills_from: 'dc_metres', follows_prebuild: true, label: 'Solar DC circuit, our cable in conduit', unit_price: 24.31 }), parts: [{ item_type: 'material', quantity: 1, unit_cost: 4.9148 }, { item_type: 'labour', quantity: 0.14, unit_cost: 122.73 }] });
    add('i3', 'Inverter install', 712.73, { row: I({ fills_from: 'inverter_count' }) });
    add('i4', 'Battery install', 1500, { row: I({ fills_from: 'battery_count' }) });
    add('i5', 'Mid clamp', 6, { row: I({}) });
    add('i6', 'Rail', 20, { row: I({}) });
    add('i7', '50 to 100 km', 180, { row: I({ fills_from: 'travel_100', crew_counts: false }) });
    add('i8', 'Wasted trip', 450, { row: I({ crew_counts: false }) });
    db.inspection_checklist_templates.push({ id: 'ti', name: 'I', checklist_type: 'job_sheet', active: true, sort_order: 0, service_list: 'install' });
    db.inspection_checklist_items.push({ id: 'ii', template_id: 'ti', item_type: 'photo', label: 'Finished array', required: true, sort_order: 1 });
    db.inspection_checklist_templates[0].service_list = 'reconnect';
  }
  return db;
}
const bill = async (E, db, admin) => {
  const centres = clone(db.cost_centres);
  const act = await E.serviceActuals(admin, 'job', centres, []);
  const claims = centres.map((c) => ({ costCentreId: c.id, items: (act.byCentre[c.id] || []).map((l) => ({ kind: 'prebuild', prebuildId: l.prebuildId, quantity: l.quantity, unitPrice: 0.01, description: 'typed over' })) }));
  await E.forceServicePrices(admin, 'job', claims);
  const total = claims.reduce((s, c) => s + c.items.reduce((t, i) => t + Math.round(i.quantity * i.unitPrice * 100) / 100, 0), 0);
  return { act: { byCentre: act.byCentre, lines: act.lines }, claims, total: Math.round(total * 100) / 100, centres: centres.map((c) => [c.name, c.bill_group, c.sort_order]) };
};

async function reconnect(E, withInstall) {
  n = 0; sent.length = 0;
  const db = seed(withInstall); const admin = fake(db); const out = {};
  const user = { id: 'u' };
  out.setup = await E.setupServiceJob(admin, 'job', 'u', { emailQuestions: true });
  await E.setupServiceJob(admin, 'job', 'u');
  await E.saveBooking(admin, 'job', { panel_count: '8', old_roof: 'Tin', new_roof: 'Tile', homeowner_name: 'Hal' }, 'the client');
  out.crew = await E.sheetData(admin, 'job'); out.office = await E.sheetData(admin, 'job', { withPrices: true });
  out.saved = await E.saveSheet(admin, 'job', user, { kind: 'disconnect', quantities: { r1: 8, r2: 8, r3: 1 }, worthReplacing: true, finish: true });
  out.email = await E.priceEmailDraft(admin, 'job');
  await E.sendPriceEmail(admin, 'job', 'u', out.email);
  out.late = await E.saveBooking(admin, 'job', { panel_count: 9 }, 'x').catch((e) => e.message);
  out.saved2 = await E.saveSheet(admin, 'job', user, { kind: 'reconnect', quantities: { r1: 12, r2: 8, r3: 1 }, finish: true });
  out.after = await E.sheetData(admin, 'job', { withPrices: true });
  out.bill = await bill(E, db, admin);
  out.page = await E.priceListByToken(admin, '11111111-1111-4111-8111-111111111111');
  out.log = db.activity_log.map((l) => l.description); out.tasks = db.job_tasks.map((t) => [t.description, t.completed]); out.sent = clone(sent);
  out.told = db.rpc.filter((r) => r[0] === 'create_notification').map((r) => [r[1].p_title, r[1].p_body]);
  const p = db.projects[0]; out.project = { a: p.service_price_job, t: p.proposal_template, s: Object.keys(p.service_state) }; out.quote = db.projects[1];
  return JSON.parse(JSON.stringify(out).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'NOW'));
}
// what the sheet and the page carry since there are two lists: left out when comparing with an older checkout
const added = (x) => { ['list', 'sheets', 'closed', 'expected', 'questions', 'answers'].forEach((k) => ['crew', 'office', 'after'].forEach((s) => delete x[s][k])); ['list', 'title', 'card'].forEach((k) => delete x.page[k]); return x; };

(async () => {
  const E = require(path.join(REPO, 'netlify/functions/_shared/service-jobs.js'));
  const now = added(await reconnect(E, true));
  assert.strictEqual(now.bill.total, 1195.6);
  assert.deepStrictEqual(now.bill.centres.map((c) => c[0]), ['Disconnection', 'Reconnection']);
  if (OLD) assert.deepStrictEqual(now, await reconnect(require(path.resolve(OLD, 'netlify/functions/_shared/service-jobs.js')), false));
  console.log(`ok  reconnect job, start to invoice: 1195.60${OLD ? ', the same as the older checkout' : ''}`);

  // a zero the crew typed stays a zero on the reconnect sheet
  { const db = seed(true); const admin = fake(db);
    await E.setupServiceJob(admin, 'job', 'u'); await E.saveBooking(admin, 'job', { panel_count: 12, old_roof: 'Tin', new_roof: 'Tile' }, 'x');
    await E.saveSheet(admin, 'job', { id: 'u' }, { kind: 'disconnect', quantities: { r1: 12, r2: 0, r3: 0 }, finish: true });
    const s = await E.sheetData(admin, 'job'); assert.strictEqual(s.items.find((i) => i.prebuildId === 'r2').quantity, 0);
    assert.strictEqual((await bill(E, db, admin)).total, 940.2); console.log('ok  a quantity set to 0 stays 0'); }

  const answers = { panel_count: 20, roof: 'Tin (corrugated or Trimdek)', inverter_count: 1, dc_metres: 15, battery_count: 1, battery_metres: 2, distance: 'Within 50 km' };
  const start = async (a = answers) => { const db = seed(true); const admin = fake(db); await E.setupServiceJob(admin, 'job', 'u', { list: 'install' }); await E.saveBooking(admin, 'job', a, 'the office', { quiet: true }); return { db, admin }; };
  { const { db, admin } = await start(); sent.length = 0;
    assert.strictEqual(db.rpc.length, 0, 'the office is not told about its own answers');
    assert.deepStrictEqual(db.cost_centres.map((c) => [c.id, c.name, c.bill_group]), [['cc', 'Installation', 'Subcontract solar install']]);
    const crew = await E.sheetData(admin, 'job'); const text = JSON.stringify(crew);
    assert(!/price|total|99\.98|expected|50 to 100|Wasted|"questions"/i.test(text), 'no prices and no office items for the crew');
    assert.deepStrictEqual(crew.checklist.map((c) => c.label), ['Finished array']); assert(!crew.items.some((i) => i.prebuildId.startsWith('r')));
    const office = await E.sheetData(admin, 'job', { withPrices: true }); assert.strictEqual(office.expected.total, 4576.98); assert.strictEqual(office.total, 0);
    await assert.rejects(E.priceEmailDraft(admin, 'job', 'final'), /not finished/);
    const mail = await E.priceEmailDraft(admin, 'job', 'confirm'); assert(/\$4,576\.98/.test(mail.bodyText) && /Due in 7 days/.test(mail.bodyText));
    await E.sendPriceEmail(admin, 'job', 'u', { ...mail, kind: 'confirm' }); assert(db.projects[0].service_state.confirmed_at && !db.projects[0].service_state.price_sent_at);
    console.log('ok  install: expected 4576.98, confirmation sent, crew see no prices');
    await E.saveSheet(admin, 'job', { id: 'crew' }, { kind: 'install', quantities: { i1: 18, i2: 15, i3: 1, i4: 1, i5: 2, i6: 4, i8: 3 }, finish: true });
    const done = await E.sheetData(admin, 'job', { withPrices: true }); assert.strictEqual(done.total, 4469.02); assert.strictEqual(done.expected, null); assert(!done.lines.some((l) => l.prebuildId === 'i8'), 'the crew cannot add an office item');
    const b = await bill(E, db, admin); assert.strictEqual(b.total, 4469.02); assert(b.claims[0].items.every((i) => i.description !== 'typed over'));
    assert(/\$4,469\.02/.test((await E.priceEmailDraft(admin, 'job', 'final')).bodyText)); assert(db.job_tasks.every((t) => t.completed));
    await assert.rejects(E.saveBooking(admin, 'job', answers, 'x'), /already done/);
    console.log('ok  install finished: 4469.02 on the job, the invoice and the email, whatever price is sent in'); }
  { const { db, admin } = await start({ ...answers, panel_count: 8, battery_count: 0, dc_metres: 0, inverter_count: 0, distance: '50 to 100 km' });
    assert.strictEqual(db.projects[0].service_booking.battery_metres, undefined);
    await E.saveSheet(admin, 'job', { id: 'crew' }, { kind: 'install', quantities: { i1: 8 }, finish: true });
    const d = await E.sheetData(admin, 'job', { withPrices: true }); assert.strictEqual(d.total, 1779.68); assert(/8 on site, minimum 16/.test(d.lines[0].description));
    assert.strictEqual((await bill(E, db, admin)).total, 1779.68); console.log('ok  8 panels charged as 16, and the travel the office booked goes on by itself'); }
  { const { admin } = await start().then(async (x) => { await E.saveSheet(x.admin, 'job', { id: 'office' }, { kind: 'install', quantities: { i7: 1, i8: 1 } }, { pricing: true }); return x; });
    assert.strictEqual((await E.sheetData(admin, 'job', { withPrices: true })).expected.total, 5206.98); console.log('ok  the office can add its own items'); }
  { const { db, admin } = await start(); db.prebuilds.find((p) => p.id === 'i2').prebuild_components[1].unit_cost = 200;
    const T = '22222222-2222-4222-8222-222222222222'; const page = await E.priceListByToken(admin, T);
    const dc = page.items.find((i) => /DC circuit/.test(i.name)); assert.strictEqual(dc.unitPrice, 35.13); assert.strictEqual(dc.description, ''); assert(page.items.every((i) => !/Panel off/.test(i.name))); assert(page.card);
    const other = await E.priceListByToken(admin, '11111111-1111-4111-8111-111111111111'); assert.strictEqual(other.items.length, 3); assert.strictEqual(other.card, null);
    assert.strictEqual(await E.priceListByToken(admin, '33333333-3333-4333-8333-333333333333'), null);
    db.prebuilds.find((p) => p.id === 'i2').prebuild_components = []; assert.strictEqual((await E.priceListByToken(admin, T)).items[1].unitPrice, 24.31);
    assert.strictEqual((await E.prebuildPrices(admin, 'install')).prices.i1, 99.98); console.log('ok  the DC circuit follows its prebuild, each link shows its own list'); }
  { const { db, admin } = await start(); const user = { id: 'office' };
    await E.saveSheet(admin, 'job', user, { kind: 'install', quantities: { i1: 20, i2: 15, i3: 1, i4: 1, i5: 2 } }, { pricing: true });
    await E.saveBooking(admin, 'job', { ...answers, panel_count: 24 }, 'the client');
    let d = await E.sheetData(admin, 'job', { withPrices: true }); assert.strictEqual(d.expected.total, 4988.9); assert.strictEqual(d.items.find((i) => i.prebuildId === 'i5').quantity, 2);
    await E.saveSheet(admin, 'job', user, { kind: 'install', quantities: { i1: 22 } }); await E.saveBooking(admin, 'job', { ...answers, panel_count: 30 }, 'the client');
    d = await E.sheetData(admin, 'job'); assert.strictEqual(d.items.find((i) => i.prebuildId === 'i1').quantity, 22); assert.strictEqual(db.projects[0].service_booking.panel_count, 30);
    console.log('ok  new answers move what came from the old ones, never what someone counted'); }
  { const { db, admin } = await start(); assert.strictEqual((await bill(E, db, admin)).total, 0);
    await E.sendPriceEmail(admin, 'job', 'u', { ...(await E.priceEmailDraft(admin, 'job', 'confirm')), kind: 'confirm' });
    db.service_price_items.find((s) => s.prebuild_id === 'i1').unit_price = 200;
    assert.strictEqual((await bill(E, db, admin)).total, 4576.98); assert.strictEqual((await E.sheetData(admin, 'job', { withPrices: true })).expected.total, 4576.98);
    console.log('ok  once confirmed, the job can be invoiced up front and keeps the confirmed prices'); }
  for (const [a, re] of [[{ ...answers, dc_metres: '' }, /DC metres/], [{ ...answers, roof: 'Tile' }, /tile feet/], [{ ...answers, roof: 'Thatch' }, /Pick one/], [{ ...answers, panel_count: -4 }, /needs a number/]]) await assert.rejects(start(a), re);
  await assert.rejects((async () => { const { admin } = await start(); await E.setupServiceJob(admin, 'job', 'u'); })(), /already a subcontract solar install/);
  await assert.rejects(E.setupServiceJob(fake(seed(true)), 'job', 'u', { list: 'constructor' }), /not one of our price lists/);
  console.log('ok  bad answers, a second list and an unknown list are refused');
})().catch((e) => { console.error('FAILED', e.message); if (e.actual) console.error(JSON.stringify(e.actual).slice(0, 1500), '\n---\n', JSON.stringify(e.expected).slice(0, 1500)); else console.error(e.stack); process.exit(1); });
