// Done means for item 179 (every job on the client card), as clicks on clients.html as
// sales@staging.test. Needs the made-up client "Item179 Test Homes" (J97901 to J97910).
const ID = '17900000-0000-4000-a000-000000000001';
module.exports = async (page, { base, shot }) => {
  page.setDefaultTimeout(9000);
  const check = (ok, what) => { if (!ok) throw new Error(what); };
  const text = (s) => page.locator(s).innerText();
  const list = () => page.click('.settings-tab[data-panel="list"]');
  const openClient = async (search, name) => {
    await page.goto(`${base}/clients.html`); await page.waitForSelector('.project-list-item');
    await page.fill('#client-search', search);
    await page.click(`.project-list-item:has-text("${name}")`);
    await page.waitForSelector('.cj-tile');
  };
  const sheet = page.locator('.te-modal', { hasText: 'Save changes to this client first?' });

  await page.goto(`${base}/clients.html`); await page.waitForSelector('.project-list-item');
  await page.fill('#client-search', 'item179');
  check((await text('#clients-list')).includes('7 active, 1 quote, 4 finished'), 'counts on the list: ' + await text('#clients-list'));
  await page.fill('#client-search', 'hill st, banora');
  check(await page.locator('.project-list-item').count() === 1, 'a site address finds the client');
  await shot('list');

  // closed tile, newest active job, then open
  await openClient('item179', 'Item179 Test Homes');
  check(!(await page.locator('.cj-main').getAttribute('open') !== null), 'the tile starts closed');
  check(await page.locator('.cj-row:visible').count() === 1 && (await text('.cj-tile > .cj-row')).includes('J97901'), 'one row, the newest active job');
  const h = (await page.locator('.cj-tile').boundingBox()).height;
  check(h < 115, `the closed tile is about two lines, not ${h}px`);
  check((await page.locator('#client-reach a').getAttribute('href')) === 'tel:0400179179', 'Call uses their phone');
  await shot('closed');
  await page.click('.cj-main > summary');
  await page.waitForFunction(() => /Booked Tue,? 5 Jan/.test(document.querySelector('.cj-list').innerText));
  const open = await text('.cj-list');
  check(open.includes('Finished (4)') && !open.includes('J97908') && open.includes('Q97922') && /warranty/i.test(open), 'active and quotes show, finished folded: ' + open);
  check(!/Q97920|Q97921|J97930/.test(await page.locator('.cj-list').evaluate((e) => e.textContent)), 'became a job, option and merged are left out');
  await shot('open');
  await page.fill('.cj-find', '97909');
  check(await page.locator('.cj-list .cj-row').count() === 1, 'the find box finds a finished job');
  await page.fill('.cj-find', '');

  // a job and Back
  await page.click('.cj-list .cj-row:has-text("J97902")');
  await page.waitForURL(/project\.html/); await page.goBack();
  await page.waitForSelector('.cj-tile');
  check(await page.inputValue('#c-name') === 'Item179 Test Homes', 'Back opens the same client');

  // a number, a quote that became a job, a site
  await openClient('J97909', 'Item179 Test Homes');
  check(await page.locator('.cj-row.hit:visible').count() === 1 && (await text('.cj-row.hit')).includes('J97909'), 'the number is marked');
  await shot('number');
  await openClient('q97920', 'Item179 Test Homes');
  check((await text('.cj-list .hit')).includes('J97901'), 'the old quote number marks its job');
  await page.click('.st-jobs');
  await page.waitForSelector('.cj-site:visible');
  check(await page.locator('.cj-list .cj-row').count() === 3, 'the site shows its 3 jobs');
  check(await page.locator('.cj-site').evaluate((e) => { const b = e.getBoundingClientRect(); return b.top > 0 && b.bottom < innerHeight; }), 'the tile is on screen after a site tap');
  await shot('site');
  await page.click('.cj-site button');
  check(await page.locator('.cj-list .cj-row').count() > 3, 'Show all');

  // unsaved changes
  await page.fill('#c-phone', '0400 179 180');
  await page.click('.cj-list .cj-row:has-text("J97902")');
  await sheet.waitFor(); await shot('unsaved');
  await page.click('[data-do="stay"]');
  check(await page.inputValue('#c-phone') === '0400 179 180' && page.url().includes('clients.html'), 'Stay keeps the typing');
  await list(); await page.click('#new-client-btn'); await sheet.waitFor(); await page.click('[data-do="stay"]');
  await page.click('#edit-tab-btn'); await page.fill('#c-name', '');
  await list(); await page.click('#new-client-btn'); await page.click('[data-do="save"]');
  await sheet.waitFor({ state: 'detached' });
  check((await page.locator('#save-client-msg:visible').innerText()).includes('Name is required'), 'a failed save stays put');
  await page.fill('#c-name', 'Item179 Test Homes');
  await page.click('.cj-list .cj-row:has-text("J97902")'); await page.click('[data-do="save"]');
  await page.waitForURL(/project\.html/, { timeout: 20000 });
  await page.goBack(); await page.waitForSelector('.cj-tile');
  check(await page.inputValue('#c-name') === 'Item179 Test Homes', 'Back after Save opens the same client');
  await openClient('item179', 'Item179 Test Homes');
  check(await page.inputValue('#c-phone') === '0400 179 180', 'Save then leave saved it');
  await page.fill('#c-phone', '0400 179 179'); await page.click('#save-client-btn');
  await page.waitForSelector('#clients-list-msg .success-box');

  // a value changed behind the form shows when the client is clicked again; the search and a reload ask first
  await openClient('item179', 'Item179 Test Homes');
  await page.evaluate((id) => { allClients.find((c) => c.id === id).abn = '51 824 753 556'; }, ID);
  await page.click('.project-list-item');
  check(await page.inputValue('#c-abn') === '51 824 753 556', 'clicking the open client again shows what it holds now');
  await page.fill('#c-phone', '1');
  await page.evaluate((id) => { reloadClients(id); }, ID);
  await sheet.waitFor(); await page.click('[data-do="stay"]');
  check(await page.inputValue('#c-phone') === '1', 'a reload keeps the typing');
  await page.evaluate(() => { const a = document.createElement('a'); a.href = '/clients.html?id=x'; a.id = 'other'; a.textContent = 'x'; document.querySelector('.wrap').prepend(a); });
  await page.click('#other'); await sheet.waitFor(); await page.click('[data-do="stay"]');
  await page.click('#new-client-btn'); await page.click('[data-do="leave"]');
  check(await page.locator('.cj-tile').count() === 0 && await page.inputValue('#c-phone') === '', 'New client has no tile');

  // + New quote
  await openClient('item179', 'Item179 Test Homes');
  await page.click('.cj-main > summary .btn');
  await page.waitForURL(/new-project\.html\?client_id=/);
  await page.waitForFunction(() => document.getElementById('p-client').value === 'Item179 Test Homes');
  await shot('new-quote');
  await page.goto(`${base}/clients.html?id=${ID}`); await page.waitForSelector('.cj-tile');
  await page.click('#client-reach button'); await page.waitForSelector('#ec-to');
  check(await page.inputValue('#ec-to') === 'item179@example.com', 'Email uses their email');
};
