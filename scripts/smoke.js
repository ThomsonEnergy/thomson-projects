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
//   Two-step login (Admin and Finance): a login with no code yet is set up by the run with a key
//   only it knows, and the code is removed again at the end, so the login is left as it was. A
//   login that already has a code needs its key as SMOKE_TOTP_SECRET.
// --steps: a file exporting async (page, { base, shot }) => {}; it runs on the desktop
//   view of the first page, and shot('name') saves a screenshot at that point.
// Exit code 1 when any page threw an error or a same-origin call failed; console
// errors and third-party failures are listed but do not fail (--strict makes them fail).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback; };
const flag = (name) => args.includes(`--${name}`);

const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };
const STAGING_PASSWORD = 'StagingOnly-TEops-2026'; // test accounts only (docs/STAGING.md)
let totpSecret = (process.env.SMOKE_TOTP_SECRET || '').replace(/\s+/g, '');
let madeTwoStep = false; // this run set up the login's code, so it takes it off at the end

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
    if (madeTwoStep && view === Object.keys(VIEWPORTS).slice(-1)[0]) await removeTwoStep(page);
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
  const away = (from) => (u) => !u.pathname.endsWith(from);
  await page.goto(`${base}/login.html`, { waitUntil: 'load', timeout: 45000 });
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('#login-form button[type="submit"]');
  const where = await Promise.race([
    page.waitForURL(away('/login.html'), { timeout: 30000 }).then(() => 'in'),
    page.waitForSelector('#code-form', { state: 'visible', timeout: 30000 }).then(() => 'code'),
  ]).catch(() => null);
  if (!where) throw new Error(`login as ${email} did not leave login.html (wrong password, or the account is not on this site)`);
  if (where === 'code') {
    if (!totpSecret) throw new Error(`${email} has two-step login set up: give its key as SMOKE_TOTP_SECRET, or reset it in Settings > Users & Roles`);
    await typeCode(page, '#code', '#code-form button[type="submit"]', '/login.html');
  }
  // An Admin or Finance login with no code yet is sent to set one up.
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (new URL(page.url()).pathname.endsWith('/two-factor.html')) {
    const shown = await Promise.race([
      page.waitForSelector('#tf-secret', { state: 'visible', timeout: 30000 }).then(() => 'key'),
      page.waitForSelector('#tf-later', { state: 'visible', timeout: 30000 }).then(() => 'later'),
    ]);
    if (shown === 'later') { // two-step login is not switched on at Supabase: the page lets people carry on
      await Promise.all([page.waitForURL((u) => !u.pathname.endsWith('/two-factor.html'), { timeout: 30000 }), page.click('#tf-later')]);
    } else {
      totpSecret = (await page.textContent('#tf-secret')).replace(/\s+/g, '');
      madeTwoStep = true;
      await typeCode(page, '#tf-code', '#tf-verify', '/two-factor.html');
    }
  }
  // A test login with a policy still to sign, or its new-hire steps not finished, is sent to that
  // page from every page. Tap its "later" button once so the run sees the app (the banner stays).
  for (const [gate, later] of [['/policy-update.html', '#pu-later-btn'], ['/onboarding.html', '#ob-later-btn']]) {
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    if (!new URL(page.url()).pathname.endsWith(gate)) continue;
    await page.click(later, { timeout: 15000 });
    await page.waitForURL(away(gate), { timeout: 30000 });
  }
}

// The 6 digit code an authenticator app would show for a base32 key (RFC 6238, 30 seconds).
function totp(secret, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = secret.replace(/=+$/, '').toUpperCase().split('').map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = crypto.createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0');
}

// Types the current code and waits to leave the page; once more with the next code if it was refused
// (a code typed on the edge of its 30 seconds).
async function typeCode(page, box, button, from) {
  for (let tries = 0; tries < 2; tries++) {
    if (tries) await page.waitForTimeout(30000 - (Date.now() % 30000) + 500);
    await page.fill(box, totp(totpSecret));
    const moved = await Promise.all([page.waitForURL((u) => !u.pathname.endsWith(from), { timeout: 15000 }), page.click(button)]).then(() => true, () => false);
    if (moved) return;
  }
  throw new Error(`the two-step code was refused on ${from}`);
}

// Takes off the code this run set up, so the test login is left as it was.
async function removeTwoStep(page) {
  const left = await page.evaluate(async () => {
    const { data } = await supabaseClient.auth.mfa.listFactors();
    for (const f of (data && data.all) || []) await supabaseClient.auth.mfa.unenroll({ factorId: f.id });
    const after = await supabaseClient.auth.mfa.listFactors();
    return ((after.data && after.data.all) || []).length;
  }).catch((e) => `error: ${e.message}`);
  if (left) console.warn(`smoke: the two-step code set up for this run could not be removed (${left}): reset it in Settings > Users & Roles`);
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
