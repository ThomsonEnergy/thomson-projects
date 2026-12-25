// Done means for item 174 (move PO items off a credited invoice), as clicks, on the test jobs that
// scripts/staging-demo/item-174.sql loads (J9174, J9175, PO 9174, SI9174 to SI9178). Load that file
// first, and again before another run. One file, three logins, in this order:
//   --login admin    checks 1, 2, 3, 4 and 6
//   --login staff    check 5, first half: Ask Finance
//   --login finance  check 5, second half: the bell link, the one button
module.exports = async (page, { base, shot }) => {
  const check = (ok, what) => { if (!ok) throw new Error(what); };
  const PO = '17400000-0000-4000-e000-000000000001', RIGHT = '17400000-0000-4000-c000-000000000002';
  const line = (n) => `17400000-0000-4000-f000-${String(n).padStart(12, '0')}`;
  const invoice = (n) => `17400000-0000-4000-a000-${String(n).padStart(12, '0')}`;
  let popup = '';
  page.on('dialog', async (d) => { popup = d.message(); await d.accept(); });
  const role = await page.evaluate(async () => {
    const { data: { user } } = await supabaseClient.auth.getUser();
    return (await supabaseClient.from('profiles').select('role').eq('id', user.id).single()).data.role;
  });
  const where = (n) => page.evaluate(async (id) => (await supabaseClient.from('purchase_order_line_items')
    .select('destination_job_id, finance_ask').eq('id', id).single()).data, line(n));
  const inv = (n) => page.evaluate(async (id) => (await supabaseClient.from('invoices')
    .select('labour_amount, material_amount, credit_notes(id, xero_credit_note_id, credit_note_claims(labour_amount, material_amount))').eq('id', id).single()).data, invoice(n));

  // Tick the lines, Send to..., J9175. Answers the words on the panel's button, or '' when it just moved.
  async function send(ns) {
    popup = '';
    await page.goto(`${base}/purchase-order.html?id=${PO}`);
    await page.waitForSelector('.po-line-cb');
    for (const n of ns) await page.check(`.po-line-cb[data-line-id="${line(n)}"]`);
    await page.click('.po-send-btn');
    await page.fill('#pp-job-search', '9175');
    await page.locator('#pp-job-results >> text=9175').first().click();
    await page.waitForSelector('#pp-job-go', { state: 'visible' });
    await page.click('#pp-job-go');
    // one line of more than one asks "How many?" first: all of them
    const howMany = await page.waitForSelector('#hm-go', { timeout: 1500 }).catch(() => null);
    if (howMany) await howMany.click();
    const panel = await page.waitForSelector('#pb-go', { timeout: 4000 }).catch(() => null);
    check(!popup, `a popup came up: ${popup}`);
    return panel ? (await panel.textContent()).trim() : '';
  }
  const moved = async (n) => { await page.waitForTimeout(1500); return (await where(n)).destination_job_id === RIGHT; };
  async function credit(n, choice, reason) {
    await page.goto(`${base}/invoices.html?id=${invoice(n)}`);
    await page.click('#ip-credit');
    await page.click(`#cn-choices [data-choice="${choice}"]`);
    if (choice === 'items') await page.check('.cn-item:not([disabled])');
    await page.fill('#cn-reason', reason);
    await shot(`credit-note-${choice}`);
    const total = (await page.textContent('#cn-total')).trim();
    const labour = choice === 'items' ? null : await page.inputValue('.cn-labour[data-i="0"]');
    await page.click('#cn-save-btn');
    await page.waitForSelector('#cn-save-btn', { state: 'detached', timeout: 30000 });
    return { total, labour };
  }

  if (role === 'staff') {
    const button = await send([6]);
    await shot('5-ask-finance');
    check(button === 'Ask Finance', `5: staff should see Ask Finance, saw "${button}"`);
    await page.click('#pb-go');
    await page.waitForSelector('.po-line-ask', { timeout: 15000 });
    await shot('5-waiting-on-finance');
    check(/Waiting on Finance/.test(await page.textContent('.po-line-ask')), '5: the PO line should say Waiting on Finance');
    check((await where(6)).finance_ask, '5: the ask was not saved');
    return;
  }
  if (role === 'finance') {
    await page.goto(`${base}/purchase-order.html?id=${PO}&ask=1`);
    const go = await page.waitForSelector('#pb-go', { timeout: 15000 });
    await shot('5-finance-panel');
    check(/^Credit \$58\.00 \+ GST on SI9178 and move$/.test((await go.textContent()).trim()), `5: finance button says "${await go.textContent()}"`);
    await go.click();
    await page.waitForSelector('#pb-done', { timeout: 30000 });
    await shot('5-credit-note-made');
    check(await moved(6), '5: the GPO did not move');
    check(!(await where(6)).finance_ask, '5: the ask should be cleared once it moved');
    return;
  }

  // 1. Materials only credit, then the fan and the reducer move with nothing in the way.
  const one = await credit(1, 'materials', 'Item 174 check 1: gear billed to the wrong job');
  check(Number(one.labour) === 0, `1: Materials only should put labour at 0, it shows ${one.labour}`);
  check(/611\.90/.test(one.total), `1: total credit should be $611.90, it shows ${one.total}`);
  check((await send([1, 2])) === '', '1: a credited item should move without the panel');
  check(await moved(1) && await moved(2), '1: the fan and the reducer did not land on J9175');
  await page.evaluate(() => { document.getElementById('po-log').open = true; });
  await page.waitForSelector('#po-log-body :text("was credited back")', { timeout: 15000 });
  await shot('1-po-log');

  // 2. Not in Xero, not paid: the lines come off, no credit note.
  const two = await send([3]);
  await shot('2-take-off-panel');
  check(/^Take (it|them) off SI9175 and move$/.test(two), `2: button says "${two}"`);
  await page.click('#pb-go');
  await page.waitForSelector('#pb-go', { state: 'detached', timeout: 30000 });
  check(await moved(3), '2: the isolators did not move');
  const si2 = await inv(2);
  check(Number(si2.material_amount) === 0 && Number(si2.labour_amount) === 200 && !si2.credit_notes.length, `2: SI9175 should be $200.00 with no credit note: ${JSON.stringify(si2)}`);

  // 3. Paid: a credit note for just that item.
  const three = await send([4]);
  await shot('3-credit-panel');
  check(three === 'Credit $46.40 + GST on SI9176 and move', `3: button says "${three}"`);
  await page.click('#pb-go');
  await page.waitForSelector('#pb-done', { timeout: 30000 });
  await shot('3-credit-note-made');
  check(await moved(4), '3: the conduit did not move');
  const si3 = await inv(3);
  const c3 = si3.credit_notes[0] && si3.credit_notes[0].credit_note_claims[0];
  check(si3.credit_notes.length === 1 && c3 && Number(c3.material_amount) === 46.4 && Number(c3.labour_amount) === 0 && !si3.credit_notes[0].xero_credit_note_id,
    `3: SI9176 should carry one credit note of $46.40 materials, not yet in Xero: ${JSON.stringify(si3)}`);
  const feeds = await page.evaluate(async (ids) => (await supabaseClient.from('activity_log').select('entity_id, description').in('entity_id', ids).ilike('description', '%CONDUIT%')).data,
    ['17400000-0000-4000-c000-000000000001', RIGHT]);
  check(new Set(feeds.map(f => f.entity_id)).size === 2 && feeds.some(f => /credited on SI9176/.test(f.description)), `3: both job feeds should have a line: ${JSON.stringify(feeds)}`);

  // 4. Pick items on the invoice page, then the item moves with no popup and no panel.
  const four = await credit(4, 'items', 'Item 174 check 4: smoke alarm went to the other job');
  check(/79\.75/.test(four.total), `4: the amount should fill itself with $79.75, it shows ${four.total}`);
  check((await send([5])) === '', '4: the picked item should move without the panel');
  check(await moved(5), '4: the smoke alarm did not move');

  // 6. On no invoice: as before.
  check((await send([7])) === '', '6: a line on no invoice should move without the panel');
  check(await moved(7), '6: the saddle clips did not move');
  await page.goto(`${base}/project.html?id=${RIGHT}`);
  await shot('right-job');
};
