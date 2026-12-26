// Smoke run for the Prove step (docs/SOFTWARE_FACTORY.md). Opens pages in a real browser
// as a staging test login, records load time, page errors, console errors and failed
// calls, takes phone and desktop screenshots, and optionally clicks through a steps file
// (the plan's "Done means"). Playwright is pre-installed in cloud sessions.
//
//   node scripts/smoke.js --base https://staging--thomsonprojects.netlify.app --login sales \
//     --pages home.html,inbox.html --label before --out smoke/before [--steps scripts/steps/my-feature.js]
//   node scripts/smoke.js --compare smoke/before smoke/after > smoke/table.md
//
// --login: admin | finance | sales | staff (the staging test accounts in docs/STAGING.md,
//   password from SMOKE_PASSWORD or the documented staging one). --login none skips login.
// --steps: a file exporting async (page, { base, shot }) => {}; it runs on the desktop
//   view of the first page, and shot('name') saves a screenshot at that point.
// Exit code 1 when any page threw an error or a same-origin call failed; console
// errors and third-party failures are listed but do not fail (--strict makes them fail).
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback; };
const flag = (name) => args.includes(`--${name}`);

const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };
const STAGING_PASSWORD = 'StagingOnly-TEops-2026'; // test accounts only (docs/STAGING.md)

if (flag('compare')) {
  const [beforeDir, afterDir] = args.slice(args.indexOf('--compare') + 1, args.indexOf('--compare') + 3);
  process.stdout.write(compare(beforeDir, afterDir));
  process.exit(0);
}

(async () => {
  const base = (opt('base', '') || '').replace(/\/$/, '');
  if (!base) { console.error('smoke: --base is required'); process.exit(2); }
  const login = opt('login', 'sales');
  const pages = (opt('pages', 'home.html') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const label = opt('label', 'run');
  const out = path.resolve(opt('out', `smoke/${label}`));
  const stepsFile = opt('steps', '');
  fs.mkdirSync(out, { recursive: true });

  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const results = [];
  let failed = false;

  for (const [view, viewport] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'en-AU', timezoneId: 'Australia/Sydney' });
    const page = await context.newPage();
    if (login !== 'none') await signIn(page, base, login);

    for (const [i, target] of pages.entries()) {
      const r = { page: target, view, ms: 0, pageErrors: [], consoleErrors: [], failedCalls: [], screenshot: '' };
      page.removeAllListeners('pageerror'); page.removeAllListeners('console'); page.removeAllListeners('response'); page.removeAllListeners('requestfailed');
      page.on('pageerror', (e) => r.pageErrors.push(String(e.message || e).slice(0, 300)));
      page.on('console', (m) => { if (m.type() === 'error') r.consoleErrors.push(m.text().slice(0, 300)); });
      page.on('response', (res) => { if (res.status() >= 400) r.failedCalls.push(`${res.status()} ${short(res.url(), base)}`); });
      page.on('requestfailed', (req) => r.failedCalls.push(`failed ${short(req.url(), base)} (${req.failure()?.errorText || ''})`));

      const t0 = Date.now();
      try {
        await page.goto(`${base}/${target}`, { waitUntil: 'load', timeout: 45000 });
        await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
      } catch (e) { r.pageErrors.push(`navigation: ${e.message.split('\n')[0]}`); }
      r.ms = Date.now() - t0;
      r.screenshot = `${safe(target)}-${view}.png`;
      await page.screenshot({ path: path.join(out, r.screenshot), fullPage: true }).catch(() => {});

      if (stepsFile && view === 'desktop' && i === 0) {
        const steps = require(path.resolve(stepsFile));
        let n = 0;
        const shot = async (name) => { n++; const f = `${safe(target)}-step${n}-${safe(name)}.png`; await page.screenshot({ path: path.join(out, f), fullPage: true }); r.stepShots = [...(r.stepShots || []), f]; };
        try { await steps(page, { base, shot }); r.steps = 'passed'; }
        catch (e) { r.steps = `failed: ${e.message.split('\n')[0]}`; r.pageErrors.push(`steps: ${e.message.split('\n')[0]}`); }
      }

      const ownFailures = r.failedCalls.filter((c) => /^(5\d\d|failed) \//.test(c));
      if (r.pageErrors.length || ownFailures.length || (flag('strict') && (r.consoleErrors.length || r.failedCalls.length))) failed = true;
      results.push(r);
      console.log(`${view.padEnd(8)} ${target.padEnd(28)} ${String(r.ms).padStart(6)} ms  errors ${r.pageErrors.length}  console ${r.consoleErrors.length}  failed calls ${r.failedCalls.length}${r.steps ? `  steps ${r.steps}` : ''}`);
    }
    await context.close();
  }
  await browser.close();

  const summary = { label, base, login, when: new Date().toISOString(), results };
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(summary, null, 2) + '\n');
  fs.writeFileSync(path.join(out, 'summary.md'), table(summary));
  console.log(`smoke: ${results.length} page views, ${failed ? 'FAILED' : 'passed'}, written to ${path.relative(process.cwd(), out)}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('smoke:', e.message); process.exit(2); });

async function signIn(page, base, role) {
  const email = role.includes('@') ? role : `${role}@staging.test`;
  const password = process.env.SMOKE_PASSWORD || STAGING_PASSWORD;
  await page.goto(`${base}/login.html`, { waitUntil: 'load', timeout: 45000 });
  await page.fill('#email', email);
  await page.fill('#password', password);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.endsWith('/login.html'), { timeout: 30000 }),
    page.click('#login-form button[type="submit"]'),
  ]).catch(() => { throw new Error(`login as ${email} did not leave login.html (wrong password, or the account is not on this site)`); });
  // A test login with a policy still to sign, or its new-hire steps not finished, is sent to that
  // page from every page. Tap its "later" button once so the run sees the app (the banner stays).
  // A required policy cannot be put off (item 157 part F): the run signs those first.
  for (const [gate, later] of [['/policy-update.html', '#pu-later-btn'], ['/onboarding.html', '#ob-later-btn']]) {
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    if (!new URL(page.url()).pathname.endsWith(gate)) continue;
    if (gate === '/policy-update.html') await signRequiredPolicies(page);
    else if (!(await page.locator(later).isVisible())) {
      // A new starter signs in onboarding, but the same policies can be signed on the policy page.
      await page.goto(`${base}/policy-update.html`, { waitUntil: 'load', timeout: 45000 });
      await signRequiredPolicies(page);
      await page.goto(`${base}${gate}`, { waitUntil: 'load', timeout: 45000 });
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    }
    const out = page.locator(`${later}:visible, #pu-continue-btn`).first();
    await out.click({ timeout: 15000 }).catch(() => { throw new Error(`${gate} has no way on for this test login: finish its required policies by hand once`); });
    await page.waitForURL((u) => !u.pathname.endsWith(gate), { timeout: 30000 });
  }
}

// Signs each required policy on policy-update.html as the test login (a squiggle and its name).
// Consent forms are left alone: their answer changes what the login can do.
async function signRequiredPolicies(page) {
  await page.waitForSelector('.pu-sign-btn, #pu-continue-btn', { timeout: 15000 });
  for (let i = 0; i < 20 && await page.locator('.pu-sign-btn[data-must]').count(); i++) {
    const btn = page.locator('.pu-sign-btn[data-must]').first();
    const id = await btn.getAttribute('data-id');
    await btn.click();
    const canvas = page.locator('#sign-canvas');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + 30, box.y + 80);
    await page.mouse.down();
    for (let x = 1; x <= 8; x++) await page.mouse.move(box.x + 30 + x * 25, box.y + 80 + (x % 2 ? -30 : 20), { steps: 3 });
    await page.mouse.up();
    if (!(await page.inputValue('#sign-name-input'))) await page.fill('#sign-name-input', 'Smoke Test');
    await page.click('#sign-confirm-btn');
    await canvas.waitFor({ state: 'detached', timeout: 60000 });
    // The list is drawn again a moment after the panel closes: wait for this one to leave it.
    await page.locator(`.pu-sign-btn[data-id="${id}"]`).waitFor({ state: 'detached', timeout: 15000 });
    await page.waitForSelector('.pu-sign-btn, #pu-continue-btn', { timeout: 15000 });
  }
}

function short(url, base) { return url.startsWith(base) ? url.slice(base.length) : url.replace(/^https?:\/\//, ''); }
function safe(s) { return s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase(); }

function table(summary) {
  const lines = [`### Smoke run: ${summary.label} (${summary.base}, login ${summary.login})`, '', '| Page | View | Load | Page errors | Console errors | Failed calls | Steps |', '|---|---|---|---|---|---|---|'];
  for (const r of summary.results) lines.push(`| ${r.page} | ${r.view} | ${r.ms} ms | ${r.pageErrors.length} | ${r.consoleErrors.length} | ${r.failedCalls.length} | ${r.steps || ''} |`);
  const detail = summary.results.filter((r) => r.pageErrors.length || r.failedCalls.length);
  if (detail.length) {
    lines.push('', 'Detail:');
    for (const r of detail) for (const d of [...r.pageErrors, ...r.failedCalls]) lines.push(`- ${r.page} (${r.view}): ${d}`);
  }
  return lines.join('\n') + '\n';
}

// Before and after side by side, for the PR body. Screenshot cells hold the file names;
// the ship skill swaps them for links once the images are on the pr-assets branch.
function compare(beforeDir, afterDir) {
  const read = (d) => JSON.parse(fs.readFileSync(path.join(d, 'results.json'), 'utf8'));
  const b = read(beforeDir), a = read(afterDir);
  const key = (r) => `${r.page}|${r.view}`;
  const bm = new Map(b.results.map((r) => [key(r), r]));
  const lines = ['| Page | View | Load before | Load after | Errors before | Errors after | Before | After |', '|---|---|---|---|---|---|---|---|'];
  for (const r of a.results) {
    const o = bm.get(key(r));
    const errs = (x) => (x ? x.pageErrors.length + x.failedCalls.filter((c) => /^(5\d\d|failed) \//.test(c)).length : '');
    lines.push(`| ${r.page} | ${r.view} | ${o ? `${o.ms} ms` : ''} | ${r.ms} ms | ${errs(o)} | ${errs(r)} | ${o ? `${path.basename(beforeDir)}/${o.screenshot}` : ''} | ${path.basename(afterDir)}/${r.screenshot} |`);
  }
  return lines.join('\n') + '\n';
}
