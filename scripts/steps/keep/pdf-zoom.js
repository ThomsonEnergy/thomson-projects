// Lasting check for zoom in the PDF viewer and Mark up: the spot under two fingers stays there, a zoomed page can be
// dragged to every edge, a finger left down after a pinch carries on moving it, and a pinch, or a palm beside a pen, never draws in Mark up.
// Opens J5007's quote PDF on the test site at phone size, with made-up fingers. Changes nothing.
module.exports = async (page, { base, shot }) => {
  const must = (ok, what) => { if (!ok) throw new Error(what); };
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/project.html?id=5eed0000-0000-4000-c000-000000000013`, { waitUntil: 'load' });
  await page.waitForSelector('#client-quote-btn:enabled');
  await page.click('#client-quote-btn');
  await page.waitForFunction(() => document.querySelector('#pv-page')?.naturalWidth > 0);
  await page.waitForTimeout(800); // the sharp drawing sets itself up after the page shows

  // moves: one [[x, y], [x, y]] per step, a finger each; `then` moves the first finger on its own after the second lifts.
  const fingers = (sel, moves, then = []) => page.evaluate(({ sel, moves, then }) => {
    const el = document.querySelector(sel), box = () => el.getBoundingClientRect();
    el.setPointerCapture = () => {}; // the browser refuses to hold a finger that is not real
    const send = (type, i, [x, y]) => el.dispatchEvent(new PointerEvent(type, { pointerId: 50 + i, isPrimary: i === 0, pointerType: 'touch', button: type === 'pointermove' ? -1 : 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const mid = (m) => m.reduce((t, p) => [t[0] + p[0] / m.length, t[1] + p[1] / m.length], [0, 0]);
    const from = box(), start = mid(moves[0]), spot = [(start[0] - from.left) / from.width, (start[1] - from.top) / from.height];
    moves[0].forEach((p, i) => send('pointerdown', i, p));
    moves.slice(1).forEach((m) => m.forEach((p, i) => send('pointermove', i, p)));
    const last = moves[moves.length - 1], end = mid(last), to = box();
    if (last[1]) send('pointerup', 1, last[1]);
    then.forEach((p) => send('pointermove', 0, p));
    const after = box();
    send('pointerup', 0, then[then.length - 1] || last[0]);
    return { grew: to.width / from.width, off: Math.hypot(to.left + spot[0] * to.width - end[0], to.top + spot[1] * to.height - end[1]), moved: [after.left - to.left, after.top - to.top] };
  }, { sel, moves, then });
  const spread = (x, y, a, b) => Array.from({ length: 21 }, (_, i) => { const d = (a + (b - a) * i / 20) / 2; return [[x - d, y - d], [x + d, y + d]]; });
  const line = (x1, y1, x2, y2) => Array.from({ length: 11 }, (_, i) => [[x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10]]);

  for (const [x, y] of [[195, 330], [195, 560]]) {
    const p = await fingers('#pv-page', spread(x, y, 60, 180));
    must(p.grew > 2 && p.off < 4, `pinch at ${x},${y}: the spot under the fingers ends ${Math.round(p.off)} px away`);
    const back = await fingers('#pv-page', spread(x, y, 300, 30));
    must(back.grew < 0.5, 'pinching in goes back to the whole page');
  }
  const p = await fingers('#pv-page', spread(195, 420, 60, 240), [[95, 320], [135, 340], [155, 350]]);
  must(Math.abs(p.moved[0] - 80) < 3 && Math.abs(p.moved[1] - 50) < 3, `the finger still down should move the page: ${p.moved}`);
  const edges = () => page.evaluate(() => { const r = document.querySelector('#pv-page').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; });
  for (let i = 0; i < 8; i++) await fingers('#pv-page', line(380, 800, 10, 100));
  let e = await edges();
  must(e.right <= 390 && e.bottom <= 844, `the bottom right corner should come on screen: ${JSON.stringify(e)}`);
  await shot('pdf-zoom-corner');
  for (let i = 0; i < 8; i++) await fingers('#pv-page', line(10, 100, 380, 800));
  e = await edges();
  must(e.left >= 0 && e.top >= 0, `the top left corner should come on screen: ${JSON.stringify(e)}`);

  await page.click('[data-pv="markup"]');
  await page.waitForSelector('#mk-canvas');
  await page.waitForTimeout(800);
  const m = await fingers('#mk-canvas', spread(195, 330, 60, 180));
  must(m.grew > 2 && m.off < 4, `Mark up: the spot under the fingers ends ${Math.round(m.off)} px away`);
  must(await page.isDisabled('#mk-undo'), 'a pinch in Mark up should not draw');
  await page.evaluate(() => { // a palm landing while a pen draws: the stroke is dropped, not joined to the palm
    const el = document.querySelector('#mk-canvas');
    const send = (type, id, kind, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, isPrimary: true, pointerType: kind, button: type === 'pointermove' ? -1 : 0, buttons: 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    send('pointerdown', 70, 'pen', 100, 200); send('pointermove', 70, 'pen', 160, 260);
    send('pointerdown', 71, 'touch', 300, 600); send('pointermove', 71, 'touch', 305, 610); send('pointermove', 70, 'pen', 180, 280);
    send('pointerup', 71, 'touch', 305, 610); send('pointerup', 70, 'pen', 180, 280);
  });
  must(await page.isDisabled('#mk-undo'), 'a palm beside a pen should not scribble');
  await shot('mark-up-zoom');
  await page.click('[data-do="close"]');
  await page.waitForSelector('#mk-canvas', { state: 'detached' });
  await page.evaluate(() => document.querySelector('[data-pv="close"]').click());
  await page.setViewportSize(size);
};
