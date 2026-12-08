// Done means for item 131 (new hire join link), as clicks. Runs on the desktop view of team.html
// as admin@staging.test. Makes a real invite on staging, opens its link logged out in a second
// window, sets a password, and checks the new person lands in onboarding. Leaves one test person
// ("Smoke Hire <time>") on staging each run.
module.exports = async (page, { base, shot }) => {
  const stamp = Date.now();
  const email = `smoke.hire.${stamp}@staging.test`;
  const startDate = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });

  // 1. New hire: four fields, make a link
  await page.click('#new-hire-btn');
  await page.fill('#nh-name', `Smoke Hire ${stamp}`);
  await page.fill('#nh-start', startDate);
  await page.fill('#nh-rate', '38.50');
  await page.fill('#nh-title', 'Electrician');
  await shot('new-hire-form');
  await page.click('#nh-make');
  await page.waitForSelector('.nh-url');
  const link = await page.inputValue('.nh-url');
  if (!/\/join\.html\?t=[A-Za-z0-9_-]{43}$/.test(link)) throw new Error('The join link does not look right: ' + link);
  await shot('new-hire-link');

  // 2. The link, logged out on a phone: first name, start date, set a password
  const browser = page.context().browser();
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const join = await phone.newPage();
  await join.goto(link);
  await join.waitForSelector('#join-form');
  if (!/Welcome, Smoke/.test(await join.textContent('#join-card'))) throw new Error('The join page should greet them by first name');
  await join.screenshot({ path: 'smoke/after/join-page.png' }).catch(() => {});
  await join.fill('#join-email', email);
  await join.fill('#join-password', 'StagingOnly-TEops-2026');
  await join.click('#join-btn');

  // 3. Logged in and in onboarding, starting with Save the app on a phone
  await join.waitForURL(/\/onboarding\.html/, { timeout: 30000 });
  await join.waitForSelector('#ob-steps .ob-step-pill');
  if (!/Save the app/.test(await join.textContent('#ob-steps'))) throw new Error('Onboarding on a phone should start with Save the app');
  await join.screenshot({ path: 'smoke/after/onboarding-save-app.png' }).catch(() => {});

  // 6. The same link again: it says so and offers no form
  const again = await phone.newPage();
  await again.goto(link);
  await again.waitForSelector('#join-card h2');
  if (!/already been used/.test(await again.textContent('#join-card'))) throw new Error('A used link should say it has been used');
  if (await again.locator('#join-form').count()) throw new Error('A used link must not show the password form');
  await phone.close();

  // The person is no longer in "Waiting on them to join"
  await page.click('#nh-done');
  await page.waitForTimeout(1500);
  if (/Smoke Hire/.test((await page.textContent('#staff-invites-list')) || '')) throw new Error('A used invite should leave the waiting list');
  await shot('team-after');
};
