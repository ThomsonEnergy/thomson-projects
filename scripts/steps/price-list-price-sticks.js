// Done means for item 213 (a price typed on a price list job's invoice sticks), as clicks. Runs on the
// desktop view as admin@staging.test, with a second window signed in as sales@staging.test for check 3.
// Makes its own job ("item213 ...") through the app's own calls and takes it out at the end. No email is sent.
module.exports = async (page, { base, shot }) => {
  const check = (ok, what) => { if (!ok) throw new Error(what); };
  const PANELS = 'Remove and refit solar panels';
  const lines = (job) => page.evaluate(async (j) => (await supabaseClient.from('invoice_line_items').select('description, quantity, unit_price, cost_centres(name), invoices!inner(project_id)').eq('invoices.project_id', j)).data, job);
  const priceOn = async (job, stage) => { const l = (await lines(job)).find(x => x.description === PANELS && x.cost_centres.name === stage); return l ? Number(l.unit_price) : null; };
  const history = (job) => page.evaluate(async (j) => ((await supabaseClient.from('invoice_events').select('kind, detail, invoices!inner(project_id)').eq('invoices.project_id', j).order('created_at')).data || []).map(e => `${e.kind}: ${e.detail}`), job);
  const clean = () => page.evaluate(async () => {
    const { data: jobs } = await supabaseClient.from('projects').select('id').like('name', 'item213 %');
    const ids = (jobs || []).map(j => j.id);
    for (const t of ['invoices', 'cost_centres']) if (ids.length) await supabaseClient.from(t).delete().in('project_id', ids);
    if (ids.length) await supabaseClient.from('projects').delete().in('id', ids);
  });
  // the Price each box of the panels line under a stage's card, in whichever window
  const priceBox = (p, stage) => p.locator(`#ia-centres [data-ci]:has-text("${stage}") tr:has-text("${PANELS}") .ia-item-price`).first();
  const openEdit = async (p, job) => {
    await p.goto(`${base}/project.html?id=${job}&tab=invoices`, { waitUntil: 'networkidle' });
    await p.locator('.open-invoice-btn:visible').first().click();
    await p.waitForSelector('#ip-card #ip-edit');
    await p.click('#ip-edit');
    await p.waitForSelector('.ia-item-price');
  };

  let refused = '';
  const watch = (p) => p.on('response', async (r) => { if (r.status() >= 400 && /netlify\/functions/.test(r.url())) refused = `${r.url().split('/').pop()}: ${await r.text().catch(() => '')}`; });
  watch(page);

  await clean();
  let sales = null, salesPage = null;
  try {
    // A no-quote job made a Disconnect and reconnect job, 24 panels counted on its sheet
    const job = await page.evaluate(async (panels) => {
      const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
      const { data: { session } } = await supabaseClient.auth.getSession();
      const call = async (body) => {
        const res = await fetch('/.netlify/functions/service-job', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) });
        const d = await res.json();
        if (!res.ok || d.ok === false) throw new Error(d.error || 'service-job failed');
        return d;
      };
      const id = must(await supabaseClient.from('projects').insert({ name: 'item213 panels off and on', client_name: 'Item 213 (TEST)', client_email: 'item213@example.test', proposal_template: 'direct_job', pipeline_stage: 'job_booked', status: 'accepted' }).select('id').single()).id;
      must(await supabaseClient.from('cost_centres').insert({ project_id: id, name: 'Work', sort_order: 0, quoted_amount: 0 }).select('id').single());
      await call({ action: 'setup', projectId: id });
      const sheet = await call({ action: 'sheet', projectId: id });
      const item = (sheet.items || []).find(i => i.name === panels);
      if (!item) throw new Error(`"${panels}" is not on the staging price list`);
      await call({ action: 'save-sheet', projectId: id, kind: 'disconnect', quantities: { [item.prebuildId]: 24 } });
      return id;
    }, PANELS);

    // 4. A new invoice with nothing changed goes on at the price list price ($16 off, $64 back on)
    await page.goto(`${base}/project.html?id=${job}&tab=invoices`, { waitUntil: 'networkidle' });
    await page.click('#invoice-actual-btn');
    await page.waitForSelector('.ia-item-price');
    if (!process.env.SMOKE_BEFORE) check(!(await priceBox(page, 'Reconnection').isDisabled()), 'Admin: the Price each box on a price list line is open before the invoice is made');
    await shot('new-invoice-admin');
    await page.click('#ia-confirm-btn');
    await page.waitForSelector('.ia-foot .success-box:has-text("Created")', { timeout: 30000 });
    check(await priceOn(job, 'Disconnection') === 16 && await priceOn(job, 'Reconnection') === 64, `made at the price list price: ${JSON.stringify(await lines(job))}`);

    // 1. Admin types a new Price each on the Reconnection line and saves: it is still there when opened again
    await priceBox(page, 'Reconnection').fill('70');
    if (!process.env.SMOKE_BEFORE) check(/price list \$64\.00/.test(await page.locator('#ia-centres [data-ci]:has-text("Reconnection")').innerText()), 'the line says what the price list price is');
    await shot('price-typed');
    await page.click('#ia-confirm-btn');
    await page.waitForSelector('.ia-foot .success-box:has-text("updated")', { timeout: 30000 });
    check(await priceOn(job, 'Reconnection') === 70, `the typed price is saved (saved as ${await priceOn(job, 'Reconnection')})`);
    check(await priceOn(job, 'Disconnection') === 16, 'the other visit keeps its price');
    await openEdit(page, job);
    check(await priceBox(page, 'Reconnection').inputValue() === '70', 'opened again: the new price is there');
    await shot('opened-again');

    // 2. The history names the old and new price
    const said = (await history(job)).join(' | ');
    check(/Remove and refit solar panels on Reconnection: \$64\.00 to \$70\.00 each/.test(said), `the history says the old and new price: ${said}`);

    // 3. Sales: the box is locked, and saving another change keeps the price
    sales = await page.context().browser().newContext({ viewport: { width: 1280, height: 800 } });
    const sp = await sales.newPage();
    watch(sp);
    salesPage = sp;
    await sp.goto(`${base}/login.html`, { waitUntil: 'load' });
    await sp.fill('#email', 'sales@staging.test');
    await sp.fill('#password', process.env.SMOKE_PASSWORD || 'StagingOnly-TEops-2026');
    await Promise.all([sp.waitForURL((u) => !u.pathname.endsWith('/login.html'), { timeout: 30000 }), sp.click('#login-form button[type="submit"]')]);
    for (const later of ['#pu-later-btn', '#ob-later-btn']) { await sp.waitForLoadState('networkidle').catch(() => {}); if (await sp.locator(later).count()) await sp.click(later); }
    await openEdit(sp, job);
    check(await priceBox(sp, 'Reconnection').isDisabled(), 'Sales: the Price each box on a price list line is locked');
    check(await priceBox(sp, 'Reconnection').inputValue() === '70', 'Sales sees the price Finance set');
    await sp.locator(`#ia-centres [data-ci]:has-text("Reconnection") tr:has-text("${PANELS}") .ia-item-qty`).first().fill('20');
    await sp.click('#ia-confirm-btn');
    // Edit amounts goes back to the invoice once saved, so wait for the saved line itself
    const reconnection = async () => (await lines(job)).find(x => x.description === PANELS && x.cost_centres.name === 'Reconnection');
    for (let i = 0; i < 30 && Number((await reconnection()).quantity) !== 20; i++) await page.waitForTimeout(1000);
    const after = await reconnection();
    check(Number(after.unit_price) === 70 && Number(after.quantity) === 20, `Sales saved a quantity and the price stayed: ${JSON.stringify(after)}`);
    await shot('done');
  } catch (err) { const seen = salesPage ? ` [Sales window: ${salesPage.url().replace(base, '')} ${(await salesPage.locator('#ip-card, .ia-foot, main').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 600)}]` : ''; throw new Error((refused ? `${refused} (${err.message.split('\n')[0]})` : err.message.split('\n')[0]) + seen); } finally { if (sales) await sales.close().catch(() => {}); await clean(); }
};
