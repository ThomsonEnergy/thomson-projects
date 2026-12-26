// The client's quote on the Installer summary (item 232), as any login: the PDF on the quote opens, a job with
// none shows the button crossed out, and nothing is ever made. J5007's quote has a PDF on the test site, J5001's
// has none, J5010 has no quote. Changes nothing.
const JOB = '5eed0000-0000-4000-c000-000000000013', NONE = '5eed0000-0000-4000-c000-000000000025', NO_PDF = '5eed0000-0000-4000-c000-000000000021';
module.exports = async (page, { base, shot }) => {
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const open = async (id, w, h) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`${base}/project.html?id=${id}`, { waitUntil: 'load' });
    await page.waitForSelector('#client-quote-btn');
    await page.waitForTimeout(1500);
  };
  let made = 0;
  page.on('request', (q) => { if (/generate-client-document-pdf/.test(q.url())) made++; });
  const inside = async (what) => {
    const over = await page.$eval('#installer-summary-card', (c) => Math.max(...[...c.querySelectorAll('.is-btns button')].map((b) => b.getBoundingClientRect().right)) - c.getBoundingClientRect().right);
    must(over < 0, `the buttons stay inside the card, ${what}: ${over}`);
  };
  for (const id of [NO_PDF, NONE]) {
    await open(id, 390, 844);
    must(await page.isDisabled('#client-quote-btn') && (await page.getAttribute('#client-quote-btn', 'title')) === 'No quote PDF on this job', `crossed out with no PDF: ${id}`);
  }
  await page.locator('#installer-summary-card').scrollIntoViewIfNeeded(); await shot('none-phone');
  for (const [name, w, h] of [['laptop', 1440, 900], ['phone', 390, 844]]) {
    await open(JOB, w, h);
    must(await page.isEnabled('#client-quote-btn'), 'the job itself has its quote');
    // the test job has no scope: show the card as a job with a summary has it, nothing is saved
    await page.evaluate(() => { drawInstallerSummary({ id: 'x', name: 'Granny flat electrical', source_quote_id: 'q', source_quote: { quote_number: 5007, quote_pdf_path: 'client-documents/quotes/5eed0000-0000-4000-c100-000000000013-demo.pdf' }, sow_text: 'x', installer_summary: 'INCLUDED\n- Rough in and fit off\n- New sub board\nNOT INCLUDED\n- Patching or painting', installer_summary_generated_at: new Date().toISOString() }); });
    await inside(name);
    const row = await page.$$eval('#installer-summary-card h2, #installer-summary-card .is-btns button', (e) => e.map((x) => { const r = x.getBoundingClientRect(); return { mid: Math.round(r.top + r.height / 2), h: r.height, left: r.left, right: r.right }; }));
    must(Math.max(...row.map((r) => r.mid)) - Math.min(...row.map((r) => r.mid)) < 4 && row[0].h < 32, `one line on a ${name}: ${JSON.stringify(row)}`);
    must(row[0].right <= row[1].left && row[1].right <= row[2].left, `nothing overlaps on a ${name}: ${JSON.stringify(row)}`);
    await page.locator('#installer-summary-card').scrollIntoViewIfNeeded(); await shot(`card-${name}`);
    await page.click('#client-quote-btn');
    await page.waitForSelector('.te-dark-overlay canvas, .te-dark-overlay img, .te-dark-overlay iframe', { timeout: 20000 });
    await page.waitForTimeout(2000); await shot(`pdf-${name}`);
    await page.keyboard.press('Escape');
  }
  for (const w of [320, 360, 390]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const words of ['Regenerate', 'Generate summary']) {
      await page.$eval('#installer-summary-btn', (b, t) => { b.textContent = t; }, words);
      await inside(`${words} at ${w}`);
    }
  }
  must(made === 0, 'no PDF is ever made from here');
  const role = await page.evaluate(() => getMyRole());
  must(((await page.$('#email-quote-btn')) !== null) === !/^(staff|apprentice)$/i.test(role), `Email quote to client is for the office only (${role})`);
};
