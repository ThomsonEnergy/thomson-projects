// Done means for item 143 (leave counts working days only), as clicks. Runs on the desktop view of
// timesheets.html as staff@staging.test (Test Sparky: full time, 120h annual leave in leave_balances,
// public_holidays filled for 2026 and 2027, no other leave booked).
module.exports = async (page, { base, shot }) => {
  const has = async (sel, text) => {
    await page.waitForFunction(([s, t]) => (document.querySelector(s)?.textContent || '').includes(t), [sel, text], { timeout: 15000 })
      .catch(() => { throw new Error(`"${text}" should show in ${sel}`); });
  };

  // 1. Pick 24 Dec to 10 Jan, annual: the form says what it comes to before Request is pressed
  await page.waitForSelector('#leave-start');
  await page.fill('#leave-start', '2026-12-24');
  await page.fill('#leave-end', '2027-01-10');
  await page.selectOption('#leave-type', 'annual');
  await page.dispatchEvent('#leave-end', 'change');
  await has('#leave-summary', '9 days of annual leave, 68.4h');
  await has('#leave-summary', '18 days away');
  await has('#leave-summary', '3 public holidays, paid as public holidays, no leave used');
  await has('#leave-summary', 'Christmas Day (Fri 25 Dec)');
  await has('#leave-summary', 'Boxing Day (additional day) (Mon 28 Dec)');
  await has('#leave-summary', "New Year's Day (Fri 1 Jan)");
  await has('#leave-summary', '6 weekend days, not counted');
  await has('#leave-summary', '51.6h left after this');
  if (await page.locator('#leave-work-days').count()) throw new Error('a full-timer should not be asked for days worked');
  await page.locator('#leave-summary').scrollIntoViewIfNeeded();
  await shot('form-says-what-it-uses');

  // 2. Request it: My leave requests shows the same count
  await page.click('#request-leave-btn');
  await has('#my-leave-list', '9 days, 68.4h + 3 public holidays');
  await shot('my-leave-requests');

  // 3. The guide opens from the form and its example is the same count
  await page.click('a[href="/leave-guide.html"]');
  await has('#lg-example', '9 days of annual leave, 68.4 hours');
  await has('#lg-example', 'Christmas Day');
  await shot('how-leave-works');

  // 4. The Schedule names the public holidays in December
  await page.goto(`${base}/schedule.html`, { waitUntil: 'networkidle' });
  await page.click('#view-month-btn');
  await has('body', 'Christmas Day');
  await has('body', 'Boxing Day (additional day)');
  await shot('schedule-december');
};
