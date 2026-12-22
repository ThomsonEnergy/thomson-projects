// Done means for item 175 (changes made after Create are saved), as clicks. Runs on the desktop view
// as admin@staging.test. Makes its own jobs ("item175 ...") and Stock item and takes them out at the end.
// No email is sent: the email window is opened and closed.
module.exports = async (page, { base, shot }) => {
  const check = (ok, what) => { if (!ok) throw new Error(what); };
  const inv = (id) => page.evaluate(async (i) => (await supabaseClient.from('invoices').select('id, invoice_number, invoice_token, show_quote_lines, notes, pdf_path, labour_amount, material_amount, invoice_line_items(id)').eq('project_id', i).order('created_at')).data, id);
  const stock = (id) => page.evaluate(async (i) => Number((await supabaseClient.from('material_stock_by_location').select('quantity').eq('material_id', i).eq('location_type', 'warehouse').single()).data.quantity), id);
  const clean = () => page.evaluate(async () => {
    const { data: jobs } = await supabaseClient.from('projects').select('id').like('name', 'item175 %');
    const ids = (jobs || []).map(j => j.id);
    for (const t of ['invoices', 'job_material_usage', 'time_entries', 'cost_centres']) if (ids.length) await supabaseClient.from(t).delete().in('project_id', ids);
    if (ids.length) await supabaseClient.from('projects').delete().in('id', ids);
    await supabaseClient.from('materials').delete().like('name', 'item175 %');
  });
  const linePage = async (token) => {
    const p = await page.context().newPage();
    await p.goto(`${base}/invoice.html?token=${token}`, { waitUntil: 'networkidle' });
    const t = await p.locator('body').innerText();
    await p.close();
    return t;
  };
  const save = page.locator('#ia-confirm-btn');
  const openForm = async (job, btn) => {
    await page.goto(`${base}/project.html?id=${job}&tab=invoices`, { waitUntil: 'networkidle' });
    await page.click(btn);
  };

  let refused = '';
  page.on('response', async (r) => { if (r.status() >= 400 && !/polish-text/.test(r.url()) && /netlify\/functions/.test(r.url())) refused = `${r.url().split('/').pop()}: ${await r.text().catch(() => '')}`; });

  await clean();
  try {
    const d = await page.evaluate(async () => {
      const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
      const { data: { user } } = await supabaseClient.auth.getUser();
      const job = async (name, extra) => must(await supabaseClient.from('projects').insert({ name, client_name: 'Item 175 (TEST)', client_email: 'item175@example.test', ...extra }).select('id').single()).id;
      const centre = async (project_id, name, sort_order, quoted_amount) => must(await supabaseClient.from('cost_centres').insert({ project_id, name, sort_order, quoted_amount, estimated_labour_cost: quoted_amount / 2, estimated_material_cost: quoted_amount / 2, markup_percent: 45 }).select('id').single()).id;
      const shift = async (project_id, cost_centre_id, day) => must(await supabaseClient.from('time_entries').insert({ staff_id: user.id, project_id, cost_centre_id, clock_in: `2026-12-${day}T07:00:00+11:00`, clock_out: `2026-12-${day}T10:00:00+11:00`, time_category: 'job', billable: true }).select('id').single()).id;
      const direct = { proposal_template: 'direct_job', pipeline_stage: 'job_booked', status: 'accepted' };
      const a = await job('item175 one', direct), ac = await centre(a, 'Fault find', 0, 0);
      await shift(a, ac, 15); await shift(a, ac, 16);
      const b = await job('item175 two', direct);
      await shift(b, await centre(b, 'Shed', 0, 0), 15); await shift(b, await centre(b, 'House', 1, 0), 16);
      const q = await job('item175 quoted', { status: 'accepted', pipeline_stage: 'job_booked' });
      await centre(q, 'Switchboard', 0, 1000);
      const mat = must(await supabaseClient.from('materials').insert({ name: 'item175 powerpoint', cost_price: 10, quantity_on_hand: 20, kind: 'part' }).select('id').single()).id;
      must(await supabaseClient.rpc('stock_set_count', { p_material_id: mat, p_loc: 'warehouse', p_vehicle_id: null, p_new: 20, p_reason: 'item175' }));
      return { a, b, q, mat };
    });

    // 1 and 4. Create with the tick off, one shift left off and a Stock item added
    await openForm(d.a, '#invoice-actual-btn');
    await page.waitForSelector('.ia-row-hours');
    check(await save.innerText() === 'Create invoice', 'Create shows');
    await page.locator('.ia-add-item').click();
    await page.fill('#vsp-qty', '2'); await page.fill('#vsp-search', 'item175');
    await page.locator('.vsp-row').first().click();
    await page.waitForSelector('.ia-item-qty');
    await page.locator('[class*="ia-"][title="Bill this line"]').first().click(); // click, not uncheck: the row moves down and uncheck would press the next one too
    await save.click();
    await page.waitForSelector('.ia-foot .success-box:has-text("Created")', { timeout: 30000 });
    check(!(await save.isVisible()), 'no Save while nothing is changed');
    { const n = await stock(d.mat); check(n === 18, `Stock went out once on create (${n})`); }
    await shot('created');
    { const rows = await page.locator('.ia-row-hours').evaluateAll(els => els.map(e => `${e.value}${e.disabled ? ' off' : ''}`)); check(rows.length === 2 && rows.filter(r => / off/.test(r)).length === 1, `the shift left off stays off: ${rows}`); }

    // 3. Save shows on a change and goes when it is undone; Close asks
    await page.check('#ia-show-lines'); check(await save.isVisible(), 'Save shows');
    await shot('save-shows');
    await page.uncheck('#ia-show-lines'); check(!(await save.isVisible()), 'Save goes when undone');
    await page.check('#ia-show-lines');
    await page.click('#ia-cancel-btn'); await page.waitForSelector('#ia-discard-btn');
    await shot('close-asks');

    // 1. Save, and the client's page has every line
    let [i] = await inv(d.a);
    check(!/item175 powerpoint/.test(await linePage(i.invoice_token)), 'lines hidden before');
    await save.click();
    await page.waitForSelector('.ia-foot .success-box:has-text("updated")', { timeout: 30000 });
    [i] = await inv(d.a);
    check(i.show_quote_lines === true, 'the tick is saved');
    check(/item175 powerpoint/.test(await linePage(i.invoice_token)), 'the client sees every line');
    await shot('updated');

    // 2. Notes and a price changed, Email without Save: both are on the invoice and the PDF is new
    await page.fill('#ia-notes', 'Replaced the item175 powerpoint.');
    await page.locator('.ia-mat-price').first().fill('33');
    await page.click('#ia-email-btn');
    await page.waitForSelector('text=/Email invoice SI/', { timeout: 120000 });
    [i] = await inv(d.a);
    check(i.notes === 'Replaced the item175 powerpoint.' && Number(i.material_amount) === 66 && !!i.pdf_path, `saved before the email: ${JSON.stringify(i)}`);
    check(await stock(d.mat) === 18, 'Stock went out once only');
    check((await inv(d.a)).length === 1, 'still one invoice');
    await shot('email-after-save');

    // 5. Two cost centres, separate invoices
    await openForm(d.b, '#invoice-actual-btn');
    for (const n of [0, 1]) await page.locator('.ia-row-rate').nth(n).fill('100');
    await page.check('input[name="ia-mode"][value="separate"]');
    await save.click();
    await page.waitForFunction(() => document.querySelectorAll('.ia-made').length === 2, null, { timeout: 30000 });
    await shot('separate-list');
    await page.locator('.ia-open-btn').first().click();
    await page.waitForSelector('#ip-card #ip-quote-lines');
    await page.click('#ip-close');

    // 6. Quoted job: the invoice's own panel opens and its tick saves itself
    await openForm(d.q, '#invoice-project-btn');
    await page.waitForSelector('#inv-confirm-btn');
    await page.waitForTimeout(1500);
    await page.click('#inv-confirm-btn');
    await page.waitForSelector('#ip-card #ip-quote-lines', { timeout: 30000 });
    check(await page.locator('#inv-confirm-btn').count() === 0, 'the form has gone');
    await page.check('#ip-quote-lines');
    await page.waitForSelector('#ip-card ol li:has-text("line")');
    check((await inv(d.q))[0].show_quote_lines === true, 'the tick saved itself');
    await shot('quoted-panel');
  } catch (err) { throw new Error(refused ? `${refused} (${err.message.split('\n')[0]})` : err.message); } finally { await clean(); }
};
