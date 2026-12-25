// Timesheets on a phone as slim tiles (item 193): the person's own week and anything that needs fixing
// stay open at the top; the rest is one closed row each, and this says what each one reads. Tiles stay
// open until tapped closed, so the team's hours can be read against the push to Xero.
// The lines are read off the cards once timesheets.html has filled them, and again when they change.
// Who calls it: timesheets.html. Needs js/page-tiles.js, and escapeHtml (js/supabase-client.js) by the
// time a card has loaded. Fetches and writes nothing.
(function () {
  const byId = (id) => document.getElementById(id);
  const textOf = (el) => (el ? el.textContent.trim().replace(/\s+/g, ' ') : '');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const hrs = (n) => `${Number(n.toFixed(1)).toLocaleString('en-AU')} hrs`;
  const day = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
  const range = (from, to) => (byId(from).value && byId(to).value ? `${day(byId(from).value)} to ${day(byId(to).value)}` : '');
  const loading = (el) => !el.childElementCount || /^Loading/.test(textOf(el));
  const failed = (el) => !!el.querySelector('.error-box');
  const ORDER = [
    ['team', 'Team timesheets'],
    ['entries', 'All entries this week'],
    ['request', 'Request leave'],
    ['leave', 'Team leave'],
    ['xero', 'Push to Xero Payroll'],
    ['nonbillable', 'Non-billable time'],
  ];

  const LINES = {
    team() {
      const table = byId('team-week-table'), breaks = byId('team-week-breaks');
      if (failed(table)) return READ_FAILED;
      if (loading(table)) return undefined;
      const hours = [...table.querySelectorAll('td[data-label="Total"]')].map((td) => parseFloat(td.textContent) || 0).filter(Boolean);
      const week = byId('week-today').disabled ? ' this week' : `, ${escapeHtml(textOf(byId('week-range')))}`;
      const toCheck = breaks.querySelectorAll('.project-list-item').length;
      return {
        note: toCheck ? `${plural(toCheck, 'lunch break', 'lunch breaks')} to check` : '',
        line: hours.length ? `${plural(hours.length, 'person', 'people')}, ${hrs(hours.reduce((a, b) => a + b, 0))}${week}` : `No hours${week}`,
      };
    },
    entries() {
      const list = byId('dev-mode-entries-list');
      if (failed(list)) return READ_FAILED;
      return loading(list) ? undefined : { line: plural(list.querySelectorAll('.entry-select').length, 'entry', 'entries') };
    },
    request() {
      const list = byId('my-leave-list');
      if (failed(list)) return READ_FAILED;
      if (loading(list)) return undefined;
      const said = (item) => escapeHtml(`${textOf(item.querySelector('.badge'))}: ${textOf(item.querySelector('.name'))}`);
      const items = [...list.querySelectorAll('.project-list-item')];
      const waiting = items.find((i) => i.querySelector('.badge.amber'));
      if (waiting) return { line: said(waiting) };
      const balance = textOf(list.querySelector('.subtitle')).replace(/^.*?: /, '').replace(/ as at .*$/, '');
      return { line: items.length && /^No /.test(balance) ? said(items[0]) : escapeHtml(balance) };
    },
    leave() {
      const list = byId('approvals-list');
      if (failed(list)) return READ_FAILED;
      if (loading(list)) return undefined;
      const count = Number((textOf(document.querySelector('.leave-filter[data-value="pending"]')).match(/\d+/) || [0])[0]);
      if (!count) return { line: 'Nothing waiting for a decision' };
      const rows = [...list.querySelectorAll('tr')].filter((r) => r.querySelector('.approve-leave-btn')); // fewer when a filter is on
      const who = rows.map((r) => `${textOf(r.querySelector('[data-label="Who"] strong'))}, ${textOf(r.querySelector('[data-label="When"]'))}`);
      return { count, late: true, line: who.length ? `Waiting: ${escapeHtml(who.join('; '))}` : 'Waiting for a decision' };
    },
    xero() {
      const period = range('xero-push-start', 'xero-push-end');
      return period ? { line: `Pay period ${period}` } : undefined;
    },
    nonbillable() {
      const result = byId('nonbillable-results');
      if (failed(result)) return READ_FAILED;
      if (loading(result)) return undefined;
      const total = result.querySelector('tbody tr:last-child .num');
      return { line: `${total ? `${escapeHtml(textOf(total))} hrs, ${escapeHtml(textOf(total.nextElementSibling))}` : 'None logged'}, ${range('nonbillable-start', 'nonbillable-end')}` };
    },
  };

  window.timesheetTiles = pageTiles({ name: 'timesheets', order: ORDER, lines: LINES });
})();
