// Done means for item 158 (Schedule bars by hours), as clicks. Runs on the desktop view of
// schedule.html as sales@staging.test. Makes its own bookings (note "item158") in a quiet week
// and takes them out again at the end, also when a step fails.
// No shot() while the mouse is down: a full page picture resizes the window and can end the drag.
const WEEK = ['2027-03-01', '2027-03-02', '2027-03-03'];
const NOTE = 'item158';

module.exports = async (page, { shot }) => {
  const settle = () => page.waitForFunction(() => !document.getElementById('schedule-card').classList.contains('is-loading'));
  const check = (ok, what) => { if (!ok) throw new Error(what); };
  const clean = () => page.evaluate((note) => supabaseClient.from('schedule_assignments').delete().eq('note', note), NOTE);
  const goTo = async (date, view) => {
    await page.click(`#view-${view}-btn`); await settle();
    await page.evaluate((d) => goToDate(d), date); await settle();
  };
  const barOf = (id) => page.locator(`.wk-chip[data-id="${id}"]`);
  const cellOf = (staff, date) => page.locator(`.wk-cell[data-staff-id="${staff}"][data-date="${date}"]`);

  await clean();
  try {
    const ids = await page.evaluate(async ({ days, note }) => {
      const [a, b, c] = staffList.map((s) => s.id);
      const row = (staff_id, assignment_date, start_time, end_time, block_type = 'admin') => ({ staff_id, assignment_date, start_time, end_time, block_type, note });
      const { data, error } = await supabaseClient.from('schedule_assignments').insert([
        row(a, days[0], '07:00', '10:00'), row(b, days[0], '07:00', '15:00'),
        row(a, days[1], '07:00', '18:00'), row(b, days[1], '07:00', '09:00', 'unavailable'), row(b, days[1], '14:00', '15:00'),
        row(c, days[0], '00:00', '23:45', 'unavailable'), row(c, days[2], '16:00', '19:00', 'unavailable'),
        row(b, days[2], '05:30', '09:00'),
      ]).select('id, staff_id, assignment_date, start_time');
      if (error) throw new Error(error.message);
      return { a, b, c, rows: data };
    }, { days: WEEK, note: NOTE });
    const id = (staff, day, start) => ids.rows.find((r) => r.staff_id === ids[staff] && r.assignment_date === WEEK[day] && r.start_time.startsWith(start)).id;

    // 1. Week view: 3 hours is about a third as long as 8, the gap shows, and the totals are right
    await goTo(WEEK[0], 'week');
    check(await cellOf(ids.c, WEEK[0]).locator('.wk-chip.away').count() === 1, 'all-day grey time shows');
    const three = await barOf(id('a', 0, '07')).boundingBox(), eight = await barOf(id('b', 0, '07')).boundingBox();
    check(Math.abs(three.width / eight.width - 3 / 8) < 0.02, `3h bar is ${three.width / eight.width} of the 8h bar`);
    const total = async (staff, day) => (await cellOf(ids[staff], WEEK[day]).locator('.wk-hours').textContent()).trim();
    check(await total('a', 0) === '3h' && await total('b', 0) === '8h', 'totals 3h and 8h');
    check(await cellOf(ids.b, WEEK[0]).locator('.wk-hours.full').count() === 1, '8h is green');
    check(await cellOf(ids.a, WEEK[1]).locator('.wk-hours.long').count() === 1, '11h is red');
    check(await total('b', 1) === '1h', 'grey time is not counted');
    check((await page.textContent('.wk-corner')).trim() === '5am to 7pm', 'a 5:30 start and grey time to 7pm widen the track');
    await shot('week');

    // 2. drag, right click and click still work
    const from = await barOf(id('a', 0, '07')).boundingBox(), to = await cellOf(ids.a, WEEK[2]).boundingBox();
    await page.mouse.move(from.x + from.width + 12, from.y + 8); await page.mouse.down(); // by the words past the bar
    await page.mouse.move(from.x + 90, from.y + 12, { steps: 6 });
    await page.mouse.move(to.x + 40, to.y + 12, { steps: 8 });
    check(await page.locator('.wk-float').count() === 1, 'the bar lifts');
    await page.mouse.up();
    await cellOf(ids.a, WEEK[2]).locator(`[data-id="${id('a', 0, '07')}"]`).waitFor(); // moved to the other day
    await shot('week-moved');
    await barOf(id('b', 0, '07')).click({ button: 'right' });
    await page.locator('.sm-menu').waitFor();
    await shot('week-menu');
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    await cellOf(ids.a, WEEK[0]).click({ position: { x: 60, y: 12 } }); await settle();
    check(await page.locator('#day-view').isVisible(), 'a click on an empty cell opens the day');

    await goTo(WEEK[0], 'week');
    const cell = await cellOf(ids.b, WEEK[2]).boundingBox(); // one 5:30 to 9 booking: click the space after its words
    await page.mouse.click(cell.x + cell.width - 45, cell.y + 14); await settle();
    check(await page.locator('#day-view').isVisible(), 'a click in the gap beside a bar opens the day');

    // 3. Day board: 6 to 4 on an ordinary day, wider for a 5:30 start, rows 38 px or so
    const hours = () => page.evaluate(() => { // the hours on screen, past the names
      const board = document.querySelector('.day-board-main').getBoundingClientRect(), names = document.querySelector('.staff-col-spacer').getBoundingClientRect().right;
      return [...document.querySelectorAll('.hour-label')].filter((h) => { const r = h.getBoundingClientRect(); return r.left >= names - 2 && r.right <= board.right + 2; }).map((h) => h.textContent);
    });
    await goTo(WEEK[0], 'day');
    check((await hours())[0] === '6am' && (await hours()).length === 10, `ordinary day shows ${await hours()}`);
    const row = await page.locator('.staff-row').first().boundingBox();
    check(row.height <= 40, `a row is ${row.height} px`);
    await shot('day');
    await goTo(WEEK[2], 'day');
    check((await hours())[0] === '5am' && (await hours()).pop() === '6pm', 'a 5:30 start and grey time after 4pm widen the board');
    const early = await page.locator(`.day-block[data-id="${id('b', 2, '05')}"]`).boundingBox(), line = await page.locator('.staff-timeline').first().boundingBox();
    check(early.x > line.x, 'the 5:30 booking is on the board');
    await shot('day-early');

    // 4. stretch a booking past the 4pm edge of the board: it saves and the board widens
    await goTo(WEEK[0], 'day');
    const block = await page.locator(`.day-block[data-id="${id('b', 0, '07')}"]`).boundingBox(), px = block.width / 8;
    await page.mouse.move(block.x + block.width - 3, block.y + 10); await page.mouse.down();
    await page.mouse.move(block.x + block.width - 3 + px * 2, block.y + 10, { steps: 8 }); await page.mouse.up();
    await page.locator('.undo-toast', { hasText: '07:00 - 17:00' }).waitFor(); await settle();
    check((await hours()).pop() === '4pm', `the board widens to 5pm, shows ${await hours()}`);
    await shot('day-stretched');

    // 5. drag a short booking to the edge: the board scrolls on to the evening, nothing is deleted
    await goTo(WEEK[1], 'day');
    const late = page.locator(`.day-block[data-id="${id('b', 1, '14')}"]`), l = await late.boundingBox();
    const board = await page.locator('.day-board-main').boundingBox();
    await page.mouse.move(l.x + 20, l.y + 10); await page.mouse.down();
    await page.mouse.move(board.x + board.width - 20, l.y + 10, { steps: 8 });
    await page.waitForFunction(() => /^19:00 - 20:00/.test((document.querySelector('.drag-tip') || {}).textContent || ''));
    await page.mouse.move(board.x + board.width - 200, l.y + 10, { steps: 5 });
    await page.waitForTimeout(500); // held still inside the board: it must not turn into a delete
    const tip = await page.textContent('.drag-tip'); await page.mouse.up();
    await page.locator('.undo-toast', { hasText: tip.slice(0, 13) }).waitFor(); await settle();
    check(/^1[6-9]:\d\d - /.test(tip), `dropped after 4pm (${tip})`);
    await shot('day-evening');
    const now = await late.boundingBox();
    check(now.x > board.x && now.x + now.width < board.x + board.width + 2, 'the booking just dropped is still on screen');

    // 6. grabbed near the right edge and dragged straight down a row, held there: same time, new person
    await goTo(WEEK[0], 'day');
    const long = page.locator(`.day-block[data-id="${id('b', 0, '07')}"]`), g = await long.boundingBox();
    const next = await page.locator('.staff-timeline').nth(2).boundingBox();
    await page.mouse.move(board.x + board.width - 30, g.y + 10); await page.mouse.down();
    await page.mouse.move(board.x + board.width - 28, next.y + 12, { steps: 8 }); await page.waitForTimeout(800);
    check((await page.textContent('.drag-tip')).startsWith('07:00 - 17:00'), 'a drag straight down keeps the time');
    await page.keyboard.press('Escape'); await page.mouse.up(); await settle();
  } finally { await clean(); }
};
