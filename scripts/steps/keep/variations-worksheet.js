// Done means for item 192 PR 1 (the Variations tab as a full page worksheet), as clicks. Runs on the
// desktop view of project.html?id=<J9003> as admin@staging.test. It makes two test variations on J9003
// (one schedule of rates, one quoted price) and deletes them at the end.
// Run as staff (SMOKE_ROLE=staff) it checks the other side: time and notes can be added and no dollar
// figure shows anywhere on the tab.
module.exports = async (page, { base, shot }) => {
  const staff = process.env.SMOKE_ROLE === 'staff';
  const settle = () => page.waitForLoadState('networkidle').catch(() => {});
  const saved = () => page.waitForFunction(() => /^Saved/.test((document.querySelector('.vt-status') || {}).textContent || ''), null, { timeout: 30000 });
  const openTab = async () => {
    await page.waitForSelector('#job-tabs .settings-tab[data-panel="variations"]', { timeout: 30000 });
    await page.click('#job-tabs .settings-tab[data-panel="variations"]');
    await page.waitForSelector('.var-panes #variations-list.te-reveal', { state: 'attached', timeout: 30000 }); // on a phone the open worksheet hides the list
  };
  // the spelling helper (js/writing-help.js) needs an AI key, which a deploy preview does not have
  await page.route('**/.netlify/functions/polish-text', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"error":"No AI key on this site"}' }));
  const made = [];
  const create = async (title, kind) => {
    if (kind) await page.selectOption('#var-new-kind', kind);
    await page.fill('#var-new-title', title);
    await page.press('#var-new-title', 'Enter');
    await page.waitForFunction((t) => (document.querySelector('[data-w="title"]') || {}).value === t, title, { timeout: 30000 });
    made.push(await page.locator('.var-card.active').getAttribute('data-id'));
  };
  const total = async () => (await page.locator('.vt-figures .vt-total').first().textContent()).replace(/\s+/g, ' ');
  const cleanUp = () => page.evaluate(async (ids) => {
    const { data: { session } } = await supabaseClient.auth.getSession();
    for (const id of ids) await fetch('/.netlify/functions/delete-variation', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ id }) });
  }, made.filter(Boolean));

  try {
    // 1. the tab fills the window: list left, the open variation right, no Activity column
    await page.setViewportSize({ width: 1440, height: 900 });
    await openTab();
    const left = await page.locator('.var-left').boundingBox(), right = await page.locator('.var-right').boundingBox();
    if (!(left.width < 420 && right.width > 900 && right.x + right.width > 1400)) throw new Error(`the panes do not fill the window: list ${Math.round(left.width)}px, worksheet ${Math.round(right.width)}px ending at ${Math.round(right.x + right.width)}`);
    if (await page.locator('.job-activity-sidebar').isVisible()) throw new Error('the Activity column is showing on the Variations tab');
    await shot('two-panes');

    // 2. + New variation is one box; add time, change the hours, it saves and is there after a reload
    await create(`Smoke: extra GPO in the shed ${Date.now() % 100000}`);
    await page.click('[data-add="time"]');
    // Test Sparky has a rate tier on staging (the test office logins have none, which reads "no price")
    if (!staff) await page.selectOption('.vs-time tr[data-k] [data-f="staff_id"]', { label: 'Test Sparky' });
    await page.fill('.vs-time tr[data-k] [data-f="hours"]', '2');
    await page.fill('.vs-time tr[data-k] [data-f="note"]', 'Ran the cable');
    await page.locator('.vs-time tr[data-k] [data-f="note"]').blur();
    await saved();
    if (staff) {
      await page.fill('[data-w="notes"]', 'Staff note: client asked on site');
      await page.locator('[data-w="notes"]').blur();
      await saved();
      const money = await page.evaluate(() => /\$\s?\d/.test(document.querySelector('.var-panes').innerText));
      if (money) throw new Error('a dollar figure shows on the tab for staff');
      if (await page.locator('#var-new-kind').count()) throw new Error('staff were offered the Quoted price kind');
      await shot('staff-no-dollars');
      return;
    }
    await page.waitForFunction(() => /\$/.test((document.querySelector('.vs-time tr[data-k] .vc-amt') || {}).textContent || ''), null, { timeout: 30000 });
    const at2 = await total();
    await page.fill('.vs-time tr[data-k] [data-f="hours"]', '3');
    await page.locator('.vs-time tr[data-k] [data-f="hours"]').blur();
    await page.waitForFunction((was) => { const t = document.querySelector('.vt-figures .vt-total'); return t && t.textContent.replace(/\s+/g, ' ') !== was; }, at2, { timeout: 30000 });
    await saved();
    await shot('time-priced-and-saved');
    await page.reload({ waitUntil: 'load' });
    await settle();
    await openTab();
    await page.waitForFunction(() => (document.querySelector('.vs-time tr[data-k] [data-f="hours"]') || {}).value === '3', null, { timeout: 30000 });

    // 5. a quoted price variation: lines, markup and a discount in the page, and the client's preview shows them
    await create(`Smoke: quoted switchboard upgrade ${Date.now() % 100000}`, 'fixed');
    await page.fill('[data-w="reason"]', 'The board has no room for the new circuits');
    await page.fill('.var-date', '2026-12-01'); // the date of the work is a box again
    await page.locator('.var-date').blur();
    await saved();
    await page.click('.vs-lines-sec [data-add="labour"], [data-add="labour"]');
    const row = (i) => page.locator('.vs-lines tr[data-i]').nth(i);
    await row(0).locator('[data-f="description"]').fill('Electrician');
    // a half typed line is never saved (a client could be reading the price): the bar says what is missing
    await page.waitForFunction(() => /^Not saved yet: A line is not finished/.test((document.querySelector('.vt-status') || {}).textContent || ''), null, { timeout: 30000 });
    await row(0).locator('[data-f="quantity"]').fill('2');
    await row(0).locator('[data-f="unit_cost"]').fill('100');
    await page.click('[data-add="material"]');
    await row(1).locator('[data-f="description"]').fill('Circuit breaker');
    await row(1).locator('[data-f="quantity"]').fill('3');
    await row(1).locator('[data-f="unit_cost"]').fill('10');
    await row(1).locator('[data-f="note"]').fill('OFFICE ONLY: check the breaker size'); // PR 2: a note on a line, never the client's
    await page.fill('.var-totals .vs-markup input', '50');
    await page.click('[data-add="discount"]');
    await row(2).locator('[data-f="discount_mode"]').selectOption('percent');
    await row(2).locator('[data-f="discount_value"]').fill('10');
    await row(2).locator('[data-f="discount_value"]').blur();
    await saved();
    // 2 hrs at $100 + 3 at $10 plus 50% = $245, less 10% = $220.50
    await page.waitForFunction(() => /220\.50/.test((document.querySelector('.vt-figures .vt-total') || {}).textContent || ''), null, { timeout: 30000 });
    await shot('quoted-lines');
    await page.click('.var-more');
    const link = await page.locator('.var-menu a[href*="quote.html?variation="]').getAttribute('href');
    await page.keyboard.press('Escape');
    const client = await page.context().newPage();
    await client.goto(`${base}${new URL(link).pathname}${new URL(link).search}`, { waitUntil: 'load', timeout: 45000 });
    await client.waitForFunction(() => /Electrician/.test(document.body.innerText) && /220\.50|242\.55/.test(document.body.innerText), null, { timeout: 30000 });
    // the note is saved on the line, and neither the client's page nor the data behind it carries it
    const noteSaved = await page.evaluate(async (id) => JSON.stringify((await supabaseClient.from('job_variation_entries').select('fixed_lines').eq('id', id).single()).data.fixed_lines), made[made.length - 1]);
    if (!/OFFICE ONLY/.test(noteSaved)) throw new Error('the note on the quoted line was not saved');
    const sent = await client.evaluate(async (token) => JSON.stringify((await supabaseClient.rpc('get_variation_by_token', { p_token: token })).data), new URL(link).searchParams.get('variation'));
    if (/OFFICE ONLY/.test(sent) || /OFFICE ONLY/.test(await client.evaluate(() => document.body.innerText))) throw new Error('the client can read the office note on a line');
    if (!/Circuit breaker/.test(sent)) throw new Error('the client page data could not be read to check for the note');
    await client.screenshot({ path: require('path').join(process.env.SMOKE_OUT || 'smoke/after', 'client-preview.png'), fullPage: true }).catch(() => {});
    await client.close();

    // 7. phone width: the list first, tap a variation, the worksheet opens with a back arrow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload({ waitUntil: 'load' });
    await settle();
    await openTab();
    if (await page.locator('.var-back').isVisible()) await page.click('.var-back');
    await page.waitForFunction(() => { const l = document.querySelector('.var-left'), r = document.querySelector('.var-right'); return l && l.offsetParent && !(r && r.offsetParent && r.getBoundingClientRect().height > 0); }, null, { timeout: 30000 });
    await shot('phone-list');
    await page.locator('.var-card').first().click();
    await page.waitForSelector('.var-back', { state: 'visible', timeout: 30000 });
    await shot('phone-worksheet');
    await page.click('.var-back');
    await page.waitForSelector('.var-left', { state: 'visible', timeout: 30000 });
    await page.setViewportSize({ width: 1280, height: 800 });
  } finally {
    await cleanUp().catch(() => {});
  }
};
