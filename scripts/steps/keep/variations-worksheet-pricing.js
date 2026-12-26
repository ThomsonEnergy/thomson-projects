// Done means 3 and 4 for item 192 PR 2 (the worksheet keeps its prices), as clicks. Runs on the desktop
// view of project.html?id=<J9003> as admin@staging.test. It makes one schedule of rates variation on J9003,
// puts a Stock item on it and deletes it at the end (which puts the Stock back).
module.exports = async (page, { shot }) => {
  const saved = () => page.waitForFunction(() => /^Saved/.test((document.querySelector('.vt-status') || {}).textContent || ''), null, { timeout: 30000 });
  const dollars = (text) => (/-?\$[\d,]+\.\d\d/.exec(String(text).replace(/\s+/g, '')) || [''])[0];
  const total = async () => dollars(await page.locator('.vt-figures .vt-total').first().textContent());
  const materials = page.locator('section.vs-sec', { has: page.locator('h3', { hasText: 'Materials' }) });
  // the spelling helper (js/writing-help.js) needs an AI key, which a deploy preview does not have
  await page.route('**/.netlify/functions/polish-text', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"error":"No AI key on this site"}' }));
  let made = null;
  const cleanUp = () => page.evaluate(async (id) => {
    if (!id) return;
    const { data: { session } } = await supabaseClient.auth.getSession();
    await fetch('/.netlify/functions/delete-variation', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ id }) });
  }, made);

  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click('#job-tabs .settings-tab[data-panel="variations"]');
    await page.waitForSelector('.var-panes #variations-list.te-reveal', { state: 'attached', timeout: 30000 });
    const title = `Smoke: pricing kept ${Date.now() % 100000}`;
    await page.fill('#var-new-title', title);
    await page.press('#var-new-title', 'Enter');
    await page.waitForFunction((t) => (document.querySelector('[data-w="title"]') || {}).value === t, title, { timeout: 30000 });
    made = await page.locator('.var-card.active').getAttribute('data-id');

    // 3. a Stock item: 2 of it, then 5 in place, and the Warehouse count follows each time
    const item = await page.evaluate(async () => (await supabaseClient.from('materials').select('id, name, quantity_on_hand').gte('quantity_on_hand', 10).gt('cost_price', 0).order('name').limit(1)).data[0]);
    if (!item) throw new Error('no Stock item with 10 or more in the Warehouse on this database');
    const onHand = () => page.evaluate(async (id) => Number((await supabaseClient.from('materials').select('quantity_on_hand').eq('id', id).single()).data.quantity_on_hand), item.id);
    const before = Number(item.quantity_on_hand);
    await materials.locator('[data-add="stock"]').click();
    await page.fill('#vsp-qty', '2');
    await page.fill('#vsp-search', item.name);
    await page.click(`.vsp-row[data-kind="material"][data-id="${item.id}"]`);
    const row = materials.locator('.vs-mats tr[data-id]').first();
    await row.locator('[data-f="quantity"]').waitFor({ timeout: 30000 });
    if (await onHand() !== before - 2) throw new Error(`adding 2 took ${before - await onHand()} from the Warehouse`);
    await row.locator('[data-f="quantity"]').fill('5');
    await row.locator('[data-f="quantity"]').blur();
    await saved();
    if (await onHand() !== before - 5) throw new Error(`the Warehouse count is ${await onHand()} after changing 2 to 5, expected ${before - 5}`);

    // the markup: every material's sell price and the total change, and it is still 30 after a reload
    await page.waitForFunction(() => /\$/.test((document.querySelector('.vs-mats tr[data-id] .vc-sell') || {}).textContent || ''), null, { timeout: 30000 });
    const sellWas = await row.locator('.vc-sell').textContent(), totalWas = await total();
    await page.fill('.var-totals .vs-markup input', '30');
    await page.locator('.var-totals .vs-markup input').blur();
    await page.waitForFunction((was) => { const c = document.querySelector('.vs-mats tr[data-id] .vc-sell'), m = document.querySelector('.vs-mats tr[data-id] .vc-markup'); return c && c.textContent !== was && /^30%/.test(m.textContent); }, sellWas, { timeout: 30000 });
    await saved();
    if (await total() === totalWas) throw new Error('the total did not change with the markup');
    await shot('quantity-and-markup');

    // 4. a 10% discount and a note on a line; the invoice panel shows the same total and has no markup box
    await materials.locator('[data-add="discount"]').click();
    await page.selectOption('#vd-mode', 'percent');
    await page.fill('#vd-val', '10');
    await page.click('#vd-ok');
    await page.waitForFunction(() => /\$/.test((document.querySelector('.vs-mats tr.vs-red .vc-amt') || {}).textContent || ''), null, { timeout: 30000 });
    await row.locator('[data-f="note"]').fill('Client asked for the better one');
    await row.locator('[data-f="note"]').blur();
    await saved();
    // a cost typed for this variation saves by itself: it never takes the markup back to the company's
    await row.locator('.vc-cost input').fill('12.5');
    await row.locator('.vc-cost input').blur();
    await page.waitForFunction(() => (document.querySelector('.vs-mats tr[data-id] .vc-cost input') || {}).classList?.contains('vs-own'), null, { timeout: 30000 });
    const kept = await page.evaluate(async (id) => (await supabaseClient.from('job_variation_pricing').select('markup_percent, overrides').eq('variation_id', id).single()).data, made);
    if (Number(kept.markup_percent) !== 30 || !Object.values(kept.overrides).includes(12.5)) throw new Error(`a typed cost did not save beside the markup: ${JSON.stringify(kept)}`);
    await page.reload({ waitUntil: 'load' });
    await page.click('#job-tabs .settings-tab[data-panel="variations"]');
    await page.waitForFunction(() => (document.querySelector('.var-totals .vs-markup input') || {}).value === '30', null, { timeout: 30000 });
    if (await row.locator('[data-f="note"]').inputValue() !== 'Client asked for the better one') throw new Error('the note on the material was not kept');
    await page.waitForFunction(() => /\$/.test((document.querySelector('.vt-figures .vt-total') || {}).textContent || ''), null, { timeout: 30000 });
    const worth = await total();
    await page.click('.var-invoice');
    const inPanel = page.locator(`.inv-var[data-id="${made}"]`);
    await inPanel.locator('.inv-var-total').waitFor({ timeout: 30000 });
    await page.waitForFunction((id) => /\$/.test((document.querySelector(`.inv-var[data-id="${id}"] .inv-var-total`) || {}).textContent || ''), made, { timeout: 30000 });
    const billed = dollars(await inPanel.locator('.inv-var-total').textContent());
    if (billed !== worth) throw new Error(`the invoice panel says ${billed}, the worksheet says ${worth}`);
    if (await page.locator('.inv-var input[type="number"]').count()) throw new Error('the invoice panel still has a price or markup box');
    if (!(await inPanel.locator('a', { hasText: 'Change on the Variations tab' }).count())) throw new Error('no link back to the Variations tab');
    await shot('invoice-panel-same-total');
    await page.click('#inv-cancel-btn');
  } finally {
    await cleanUp().catch(() => {});
  }
};
