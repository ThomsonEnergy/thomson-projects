// Gear entry in the Site report (item 202), as staff@staging.test on J5014. The smoke run opens steps on
// its desktop view, so this one makes the window phone sized itself:
// said in plain words, only what is missing is asked, a tile with a custom size, all kept until Save. Nothing is saved.
const JOB = '5eed0000-0000-4000-c000-000000000023'; // J5014
module.exports = async (page, { base, shot }) => {
  const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); };
  const lines = () => page.$$eval('#sr-lines .sr-line', (els) => els.map((e) => [e.querySelector('strong').childNodes[0].textContent.trim(), (e.querySelector('.sr-qty') || {}).value]));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/project.html?id=${JOB}`, { waitUntil: 'load' });
  await page.waitForSelector('#jqb-gear', { state: 'visible', timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.click('#jqb-gear');
  await page.waitForSelector('#sr-search');
  if ((await lines()).length) throw new Error('this phone already has gear waiting on this job: clear it first');

  // 1. Words: how much and the size were said, the cores were not
  await page.fill('#sr-search', '18 metres of 95 mil orange circular');
  await page.click('#sr-results .sr-new');
  await page.waitForSelector('.gear-card');
  same('what is asked', await page.$$eval('.gear-card .gear-ask > b', (els) => els.map((e) => e.textContent)), ['Cores']);
  await shot('cores-asked');
  await page.click('.gear-card button:has-text("4C+E, 3 phase")');
  await page.waitForSelector('#sr-lines .sr-line');
  same('cable on the report', (await lines())[0][1], '18');

  // 2. A tile: no size is picked for you, Custom goes on as New
  await page.click('#sr-tiles > summary');
  await page.click('#sr-tiles .gear-grid button:has-text("Conduit")');
  same('sizes picked already', await page.locator('.te-modal .gear-opts [data-key="size"][aria-pressed="true"]').count(), 0);
  await page.click('.te-modal [data-custom="size"]');
  await page.fill('.te-modal [data-own="size"]', '63');
  await page.waitForFunction(() => /63 mm conduit/.test((document.querySelector('.gear-add[data-add]') || {}).textContent));
  await shot('conduit-63');
  await page.click('.gear-add[data-add]');
  await page.waitForSelector('#sr-lines .sr-line:has-text("63 mm conduit")');

  // 3. Kept on the phone, then taken off again
  await page.click('#sr-later');
  await page.waitForSelector('#sr-search', { state: 'detached' });
  await page.click('#jqb-gear');
  await page.waitForSelector('#sr-lines .sr-line');
  same('kept', (await lines()).length, 2);
  await shot('kept');
  for (let i = 0; i < 2; i += 1) { await page.click('#sr-lines .sr-remove'); await page.waitForTimeout(400); }
  await page.click('#sr-later');
};
