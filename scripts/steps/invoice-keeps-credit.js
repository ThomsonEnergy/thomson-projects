// Done means for item 176 (Edit amounts keeps a credit variation), as clicks. Runs on the desktop view
// as admin@staging.test. Makes its own jobs ("item176 ...") and takes them out at the end.
module.exports = async (page, { base, shot }) => {
  const check = (ok, what) => { if (!ok) throw new Error(what); };
  const read = (job) => page.evaluate(async (i) => {
    const { data: inv } = await supabaseClient.from('invoices').select('id, invoice_number, invoice_token, description, notes, labour_amount, material_amount, invoice_claims(cost_centre_id, labour_amount, material_amount), invoice_events(detail, created_at)').eq('project_id', i).order('created_at');
    const { data: v } = await supabaseClient.from('job_variation_entries').select('status, invoice_id').eq('project_id', i);
    const { data: cc } = await supabaseClient.from('cost_centres').select('name, quoted_amount, invoiced_amount').eq('project_id', i).order('sort_order');
    return { inv, v, cc };
  }, job);
  const total = (i) => Math.round((Number(i.labour_amount) + Number(i.material_amount)) * 100) / 100;
  const clean = () => page.evaluate(async () => {
    const { data: jobs } = await supabaseClient.from('projects').select('id').like('name', 'item176 %');
    const ids = (jobs || []).map(j => j.id);
    if (!ids.length) return;
    for (const t of ['invoices', 'time_entries', 'cost_centres', 'job_variation_entries']) await supabaseClient.from(t).delete().in('project_id', ids);
    await supabaseClient.from('projects').delete().in('id', ids);
  });
  let refused = '';
  page.on('response', async (r) => { if (r.status() >= 400 && /netlify\/functions/.test(r.url()) && !/polish-text/.test(r.url())) refused = `${r.url().split('/').pop()}: ${await r.text().catch(() => '')}`; });
  const save = page.locator('#ia-confirm-btn');
  const saved = async () => { await save.click(); await page.waitForSelector('.ia-foot .success-box:has-text("updated")', { timeout: 30000 }); };

  await clean();
  try {
    const d = await page.evaluate(async () => {
      const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
      const { data: { user } } = await supabaseClient.auth.getUser();
      const job = async (name, quoted, extra) => {
        const id = must(await supabaseClient.from('projects').insert({ name, client_name: 'Item 176 (TEST)', status: 'accepted', pipeline_stage: 'job_booked', ...extra }).select('id').single()).id;
        const cc = must(await supabaseClient.from('cost_centres').insert({ project_id: id, name: 'Main work', sort_order: 0, quoted_amount: quoted, estimated_labour_cost: quoted, estimated_material_cost: 0, markup_percent: 45 }).select('id').single()).id;
        const v = must(await supabaseClient.from('job_variation_entries').insert({ project_id: id, description: 'item176 credit', status: 'to_bill', created_by: user.id }).select('id').single()).id;
        must(await supabaseClient.from('cost_centres').insert({ project_id: id, name: 'Light not fitted', sort_order: 1, quoted_amount: -200, estimated_labour_cost: 0, estimated_material_cost: -200, markup_percent: 45, variation_entry_id: v }).select('id').single());
        return { id, cc };
      };
      const a = await job('item176 actuals', 0, { proposal_template: 'direct_job' });
      must(await supabaseClient.from('time_entries').insert({ staff_id: user.id, project_id: a.id, cost_centre_id: a.cc, clock_in: '2026-12-15T07:00:00+11:00', clock_out: '2026-12-15T17:00:00+11:00', time_category: 'job', billable: true }).select('id').single());
      const q = await job('item176 quoted', 1000, {});
      return { a: a.id, q: q.id };
    });

    // 1. Create: the credit is on the form and off the total
    await page.goto(`${base}/project.html?id=${d.a}&tab=invoices`, { waitUntil: 'networkidle' });
    await page.click('#invoice-actual-btn');
    await page.waitForSelector('.ia-row-rate');
    for (const el of await page.locator('.ia-row-rate').all()) await el.fill('100');
    await save.click();
    await page.waitForSelector('.ia-foot .success-box:has-text("Created")', { timeout: 30000 });
    let r = await read(d.a); const made = total(r.inv[0]);
    check(/Light not fitted/.test(await page.locator('.ia-credit').innerText()) && /200\.00/.test(await page.locator('.ia-credit').innerText()), 'Less credit shows');
    check(Math.abs(parseFloat((await page.locator('#ia-total').innerText()).replace(/[^0-9.].*$|\$|,/g, '') || (await page.locator('#ia-total').innerText()).replace(/[$,]/g, '')) - made) < 0.01, `the form's total is the invoice's: ${await page.locator('#ia-total').innerText()} and ${made}`);
    await shot('credit-shown');

    // 2. Notes changed and saved: the total does not move, the client still sees the credit
    await page.fill('#ia-notes', 'item176 note');
    await saved();
    r = await read(d.a);
    check(total(r.inv[0]) === made && r.inv[0].notes === 'item176 note', `total stays ${made}, is ${total(r.inv[0])}`);
    check(r.inv[0].invoice_claims.length === 2 && Number(r.cc[1].invoiced_amount) === -200, 'the credit is still on the invoice and on its stage');
    const client = await page.context().newPage();
    await client.goto(`${base}/invoice.html?token=${r.inv[0].invoice_token}`, { waitUntil: 'networkidle' });
    check(/Light not fitted/.test(await client.locator('body').innerText()), 'the client sees the credit');
    await client.close();

    // 3. From the Invoices page: a price changed moves the total by that only, and the variation stays billed here
    await page.goto(`${base}/invoices.html?id=${r.inv[0].id}`, { waitUntil: 'networkidle' });
    await page.click('#ip-card #ip-edit');
    await page.waitForSelector('.ia-row-rate');
    const hours = Number(await page.locator('.ia-row-hours').first().inputValue());
    await page.locator('.ia-row-rate').first().fill('110');
    await save.click();
    await page.waitForFunction(() => !document.querySelector('#ia-confirm-btn'), null, { timeout: 30000 });
    r = await read(d.a);
    check(Math.abs(total(r.inv[0]) - made - hours * 10) < 0.01, `total moves by ${hours * 10}: ${made} to ${total(r.inv[0])}`);
    check(r.v[0].status === 'billed' && r.v[0].invoice_id === r.inv[0].id, 'the variation is billed on this invoice');
    const said = r.inv[0].invoice_events.map(e => e.detail || '').sort().join(' | ');
    check(said.includes(total(r.inv[0]).toLocaleString('en-AU', { minimumFractionDigits: 2 })), `the history has the right total: ${said}`);
    check(/Light not fitted/.test(r.inv[0].description), `the invoice name keeps the credit: ${r.inv[0].description}`);

    // 4. Work cut under the credit: refused on the page and by the server, nothing changes
    await page.waitForSelector('#ip-card #ip-edit');
    await page.click('#ip-card #ip-edit');
    await page.waitForSelector('.ia-row-rate');
    for (const el of await page.locator('.ia-row-rate').all()) await el.fill('1');
    await save.click();
    await page.waitForSelector('#ia-msg .error-box:has-text("carries a $200.00 credit")');
    await shot('too-small-refused');
    const answer = await page.evaluate(async ({ id, job }) => {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const { data: cc } = await supabaseClient.from('cost_centres').select('id').eq('project_id', job).order('sort_order');
      const send = async (centre, price) => (await fetch('/.netlify/functions/update-invoice-lines', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ invoiceId: id, claims: [{ costCentreId: centre, items: [{ kind: 'custom', description: 'x', quantity: 1, unitPrice: price }] }] }) })).json();
      return [await send(cc[0].id, 150), await send(cc[1].id, 900)];
    }, { id: r.inv[0].id, job: d.a });
    check(answer.every(x => x.ok === false) && /more than \$200\.00/.test(answer[0].error), `the server refuses too: ${JSON.stringify(answer)}`);
    const after = await read(d.a);
    check(JSON.stringify(after) === JSON.stringify(r), 'nothing changed');
    refused = '';

    // 6. Quoted invoice with a credit: the credit row is locked and the other stage saves
    await page.goto(`${base}/project.html?id=${d.q}&tab=invoices`, { waitUntil: 'networkidle' });
    await page.click('#invoice-project-btn');
    await page.waitForSelector('#inv-confirm-btn');
    await page.waitForTimeout(1500);
    await page.click('#inv-confirm-btn');
    await page.waitForSelector('#ip-card #ip-edit', { timeout: 30000 });
    r = await read(d.q);
    check(r.inv[0].invoice_claims.length === 2, 'the quoted invoice took the credit');
    const was = total(r.inv[0]);
    await page.click('#ip-card #ip-edit');
    const main = page.locator('tr:has-text("Main work") .ei-labour');
    await page.waitForSelector('.ei-labour');
    check(await page.locator('tr:has-text("Light not fitted") input:disabled').count() === 4, 'the credit row is locked');
    await main.fill(String(Number(await main.inputValue()) - 10));
    await shot('quoted-credit-locked');
    await page.click('#ei-save-btn');
    await page.waitForSelector('#ei-save-btn', { state: 'detached', timeout: 30000 });
    r = await read(d.q);
    check(Math.abs(total(r.inv[0]) - was + 10) < 0.01 && Number(r.cc[1].invoiced_amount) === -200, `quoted total ${was} to ${total(r.inv[0])}`);
  } catch (err) { throw new Error(refused ? `${refused} (${err.message.split('\n')[0]})` : err.message); } finally { await clean(); }
};
