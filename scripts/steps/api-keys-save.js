// Done means for the Save keys fix (Settings > API Keys), run by scripts/smoke.js on
// settings.html as the admin login: a blank save is refused, a made-up Photoroom key
// saves, and saving over it works too (the case that said "permission denied").
// Staging only: the values are made up, never a real key. Dev Mode is switched on in
// the browser's storage because the test login has no Dev Mode password.
module.exports = async (page, { shot }) => {
  await page.evaluate(() => localStorage.setItem('te-dev-mode-expires', String(Date.now() + 10 * 60000)));
  await page.reload({ waitUntil: 'load' });
  await page.click('.settings-tab[data-panel="apikeys"]');
  await page.waitForSelector('#key-photoroom', { state: 'visible' });

  const said = async () => {
    await page.waitForFunction(() => document.getElementById('apikeys-msg').textContent.trim() !== '', null, { timeout: 20000 });
    await page.locator('#apikeys-msg').scrollIntoViewIfNeeded();
    return (await page.textContent('#apikeys-msg')).trim();
  };
  const save = async (value) => {
    await page.evaluate(() => { document.getElementById('apikeys-msg').innerHTML = ''; });
    await page.fill('#key-photoroom', value);
    await page.click('#save-keys-btn');
    return said();
  };

  const blank = await save('');
  if (!/Enter at least one key/.test(blank)) throw new Error(`a blank save said: ${blank}`);

  const first = await save('smoke-test-not-a-real-key-1');
  await shot('first-save');
  if (first !== 'Saved.') throw new Error(`the first save said: ${first}`);
  if (await page.inputValue('#key-photoroom')) throw new Error('the box was not emptied after the save');
  await page.waitForFunction(() => /\bset\b/.test(document.querySelector('.key-status[data-key="photoroom"]').textContent)
    && !/not set/.test(document.querySelector('.key-status[data-key="photoroom"]').textContent), null, { timeout: 20000 });

  const second = await save('smoke-test-not-a-real-key-2');
  await shot('save-over-a-saved-key');
  if (second !== 'Saved.') throw new Error(`saving over a saved key said: ${second}`);
};
