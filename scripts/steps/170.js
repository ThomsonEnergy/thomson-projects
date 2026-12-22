// Done means for item 170, against staging data. Makes its own leads through the public insert.
const must = (ok, m) => { if (!ok) throw new Error(m); console.log('  ok:', m); };
module.exports = async (page, { base, shot }) => {
  page.on('dialog', d => { console.log('  dialog:', d.message()); d.accept(); });
  const tag = 'T170 ' + Date.now();
  const email = `t170.${Date.now()}@example.com`;
  const phone = '04' + String(Date.now()).slice(-8);
  const db = (fn, arg) => page.evaluate(fn, arg);
  const mkLead = async (name, extra = {}) => {
    const r = await db(async (l) => { const anon = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'anon170' } }); const { error } = await anon.from('leads').insert(l); return error && error.message; },
      { source: 'enquiry_modal', name, email, phone, address_formatted: '1 Test St, Sydney NSW 2000', ai_summary: 'Battery add-on', ai_title: 'Battery', ...extra });
    if (r) throw new Error('lead insert: ' + r);
    return db(async (n) => (await supabaseClient.from('leads').select('id').eq('name', n).single()).data.id, name);
  };
  const button = '#job-to-quote button';
  await page.goto(base + '/leads.html'); await page.waitForTimeout(2500);
  const leadId = await mkLead(tag);
  await page.reload(); await page.getByText(tag).first().click();
  await page.click('#ld-create-job-btn');
  await page.waitForURL(/project\.html\?id=/);
  const jobId = new URL(page.url()).searchParams.get('id');
  await page.waitForSelector(button, { timeout: 20000 });
  must(true, 'button shows on an untouched job from a lead');
  await page.locator(button).scrollIntoViewIfNeeded();
  await shot('job-button');
  // hidden with an hour logged / a task, then back
  const t = await db(async (id) => { const r = await supabaseClient.from('job_tasks').insert({ project_id: id, description: 'x' }).select('id').single(); return r.error ? 'ERR ' + r.error.message : r.data.id; }, jobId);
  must(!t.startsWith('ERR'), 'task added ' + t);
  must(await db(async (id) => (await isUntouchedLeadJob((await supabaseClient.from('projects').select('*').eq('id', id).single()).data)) === false, jobId), 'not offered with a task on it');
  await db(async (id) => { await supabaseClient.from('job_tasks').delete().eq('id', id); }, t);
  for (const [col, v] of [['notes', 'gate code 1234'], ['client_address', '2 Other St'], ['ccew_not_required_reason', 'x']]) {
    const r = await db(async ({ id, col, v }) => { const q = () => supabaseClient.from('projects').select('*').eq('id', id).single(); const old = (await q()).data;
      await supabaseClient.from('projects').update({ [col]: v }).eq('id', id); const hidden = !(await isUntouchedLeadJob(old)); await supabaseClient.from('projects').update({ [col]: old[col] }).eq('id', id); return hidden; }, { id: jobId, col, v });
    must(r, 'not offered once ' + col + ' was typed on');
  }
  const te = await db(async (id) => { const { data: { user } } = await supabaseClient.auth.getUser(); const cc = (await supabaseClient.from('cost_centres').select('id').eq('project_id', id).single()).data; const now = Date.now();
    const r = await supabaseClient.from('time_entries').insert({ project_id: id, cost_centre_id: cc.id, staff_id: user.id, clock_in: new Date(now - 3600e3).toISOString(), clock_out: new Date(now).toISOString() }).select('id').single(); return r.error ? 'ERR ' + r.error.message : r.data.id; }, jobId);
  must(!te.startsWith('ERR'), 'hour logged ' + te);
  await page.reload(); await page.waitForSelector('#job-type-select'); await page.waitForTimeout(3000);
  must(await page.locator(button).count() === 0, 'button hidden with an hour logged');
  await db(async (id) => { await supabaseClient.from('time_entries').delete().eq('id', id); }, te);
  await page.reload(); await page.waitForSelector(button, { timeout: 20000 });
  await page.locator(button).scrollIntoViewIfNeeded();
  // let go halfway, then the full hold; the page settles first and the press is checked to be on the button
  await page.waitForTimeout(2500);
  const press = async () => { await page.locator(button).scrollIntoViewIfNeeded(); const box = await page.locator(button).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 8); await page.mouse.down(); await page.waitForTimeout(100);
    must(await page.locator(button).evaluate(b => b.classList.contains('holding')), 'the button is being held'); };
  await press(); await page.waitForTimeout(400); await shot('job-holding'); await page.mouse.up(); await page.waitForTimeout(1500);
  must(page.url().includes(jobId) && await db(async (id) => !!(await supabaseClient.from('projects').select('id').eq('id', id).maybeSingle()).data, jobId), 'let go early: nothing changed');
  await press(); await page.waitForTimeout(1200); await page.mouse.up();
  await page.waitForURL(/new-project\.html/, { timeout: 20000 });
  await page.waitForFunction(() => /Using existing client/.test(document.getElementById('selected-client-note').textContent), null, { timeout: 20000 });
  must((await page.textContent('#selected-client-note')).includes(tag), 'quote form uses the existing client');
  must(await page.inputValue('#p-email') === email && (await page.inputValue('#p-address')).startsWith('1 Test St'), 'form filled from the lead');
  must(await db(async (id) => (await supabaseClient.from('leads').select('status').eq('id', id).single()).data.status, leadId) === 'new', 'lead back to New');
  await shot('quote-form');
  await page.click('#save-btn'); await page.waitForURL(/project\.html\?id=.*tab=quote/, { timeout: 30000 });
  const end = await db(async ({ jobId, leadId, email }) => ({
    job: (await supabaseClient.from('projects').select('id').eq('id', jobId)).data.length,
    lead: (await supabaseClient.from('leads').select('status').eq('id', leadId).single()).data.status,
    work: (await supabaseClient.from('projects').select('id, quote_number, job_number').eq('lead_id', leadId)).data,
    clients: (await supabaseClient.from('clients').select('id').eq('email', email)).data.length }), { jobId, leadId, email });
  console.log('  ', JSON.stringify(end));
  must(end.job === 0 && end.lead === 'converted' && end.work.length === 1 && end.work[0].quote_number && !end.work[0].job_number && end.clients === 1, 'job gone, lead Converted to the quote, one client');
  // 4: another enquiry, phone only: picks the same client, keeps its email
  const lead2 = await mkLead(tag + ' again', { email: null });
  await page.goto(`${base}/new-project.html?lead_id=${lead2}&template=new_build`);
  await page.waitForFunction(() => /Using existing client/.test(document.getElementById('selected-client-note').textContent), null, { timeout: 20000 });
  must(await page.inputValue('#p-email') === email && await page.inputValue('#p-client') === tag + ' again', 'returning customer picked, blank email kept from the client');
  await page.waitForTimeout(800);
  must(await db(async (e) => (await findClientForLead({ email: e.toUpperCase() }))?.email, email) === email && await db(async () => await findClientForLead({ email: 't170%@example.com' })) === null, 'email match ignores capitals, no wildcards');
  await page.fill('#client-search-input', 'a'); await page.fill('#client-search-input', 'an'); await page.waitForSelector('.client-result'); await page.locator('.client-result').last().click(); await page.waitForTimeout(1000);
  must((await page.inputValue('#p-address')).startsWith('1 Test St'), 'picking another client keeps the lead site');
  await page.click('#clear-client-btn');
  must(await page.inputValue('#p-email') === '' && await page.inputValue('#p-phone') === phone && await page.inputValue('#p-client') === tag + ' again', 'Clear goes back to the lead alone');
  // a job made from a quote never shows it
  const fromQuote = await db(async () => { const { data } = await supabaseClient.from('projects').select('id').not('source_quote_id', 'is', null).not('job_number', 'is', null).limit(1); return data[0] && data[0].id; });
  if (fromQuote) { await page.goto(`${base}/project.html?id=${fromQuote}`); await page.waitForSelector('#job-type-area', { state: 'attached' }); await page.waitForTimeout(3000); must(await page.locator('#job-to-quote').count() === 0, 'not on a job made from a quote'); }
  else console.log('  no job from a quote on staging to check');
};
