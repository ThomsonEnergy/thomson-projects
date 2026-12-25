// Lasting check for Mark up (item 228): draw, pick a mark, move it, bin it, undo, leave without saving and find the
// drawing again, then Done hands it over once and forgets the kept one. Uses a made-up picture, so it saves nothing.
module.exports = async (page, { base, shot }) => {
  const must = (ok, what) => { if (!ok) throw new Error(what); };
  await page.goto(`${base}/home.html`, { waitUntil: 'load' });
  const open = () => page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 });
    const x = c.getContext('2d');
    x.fillStyle = '#cbd5e1';
    x.fillRect(0, 0, 1600, 1200);
    openPhotoMarkup(c.toDataURL('image/jpeg'), async (blob, shapes) => { window.markUpTest = [blob.size, shapes.map((s) => s.type)]; }, null, { draftKey: 'smoke-test' });
  });
  const kept = () => page.evaluate(() => (JSON.parse(localStorage.getItem('teops-markup:smoke-test') || 'null') || { shapes: [] }).shapes.map((s) => [s.type, Math.round(s.x1)]));
  const drag = async (x1, y1, x2, y2) => { await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2); await page.mouse.move(x2, y2); await page.mouse.up(); };
  await page.evaluate(() => localStorage.removeItem('teops-markup:smoke-test'));
  await open();
  await page.waitForSelector('#mk-canvas');
  const c = await page.locator('#mk-canvas').boundingBox();
  const at = (fx, fy) => [c.x + c.width * fx, c.y + c.height * fy];
  await page.click('.mu-dock [data-tool="box"]');
  await drag(...at(0.2, 0.2), ...at(0.5, 0.5));
  const first = await kept();
  must(first.length === 1 && first[0][0] === 'box', 'a drag should draw a box and keep it on this device');
  await page.mouse.click(...at(0.35, 0.35));
  must(await page.isVisible('.mu-pop'), 'a tap on a mark should pick it');
  await drag(...at(0.35, 0.35), ...at(0.45, 0.45));
  const moved = await kept();
  must(moved.length === 1 && moved[0][1] > first[0][1], 'dragging a picked mark should move it, not draw another');
  await page.click('.mu-pop [data-do="bin"]');
  must(!(await kept()).length, 'the bin should delete the picked mark');
  await page.click('#mk-undo');
  must((await kept()).length === 1, 'Undo should bring it back');
  await shot('mark-up');
  await page.click('[data-do="close"]');
  await page.click('[data-do="later"]');
  await open();
  await page.waitForSelector('#mk-canvas');
  await page.click('#mk-save');
  await page.waitForSelector('#mk-canvas', { state: 'detached' });
  const saved = await page.evaluate(() => window.markUpTest);
  must(saved && saved[0] > 1000 && saved[1].join() === 'box', `Done should hand over the drawing that came back: ${JSON.stringify(saved)}`);
  must(!(await kept()).length, 'a saved drawing should not be offered again');
};
