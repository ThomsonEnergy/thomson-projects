// The leave forms on Timesheets (item 143): as the dates are picked, say what the request comes
// to before it is sent: days away, days and hours of leave, the public holidays inside it by
// name, the weekend days, and what is left of the balance. The count itself is
// LeaveHours.breakdown (js/leave-hours.js); this file only draws it.
// A person with no fixed days (part time, casual) also gets one box, "Days you would have
// worked", because the app cannot know which weekdays those were.
// Loaded by timesheets.html. Reads public_holidays, leave_requests, leave_balances. Writes nothing:
// the page saves the request and asks workDays() for the box's number.
//   LeaveForm.holidays()        { 'YYYY-MM-DD': name }, loaded once
//   LeaveForm.wire(opts)        keep the summary under one form up to date
//   LeaveForm.workDays(prefix)  the "Days you would have worked" number, or null when not asked
//   LeaveForm.label(l)          "9 days, 68.4h + 3 public holidays" for a list (after holidays())
const LeaveForm = {
  map: {},
  _loading: null,
  _state: {},

  holidays() {
    if (!LeaveForm._loading) {
      LeaveForm._loading = supabaseClient.from('public_holidays').select('holiday_date, name').then(({ data }) => {
        (data || []).forEach((h) => { LeaveForm.map[h.holiday_date] = h.name || 'Public holiday'; });
        return LeaveForm.map;
      });
    }
    return LeaveForm._loading;
  },

  dayLabel(ymd) {
    return new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
  },

  label(l) {
    if (LeaveHours.isPartDay(l)) return `${LeaveHours.label(l)} of the day`;
    return LeaveHours.shortLabel(LeaveHours.breakdown(l, LeaveForm.map));
  },

  workDays(prefix) {
    const s = LeaveForm._state[prefix];
    return s && s.asked ? s.workDays : null;
  },

  // opts: { prefix, person: () => ({ id, employment_type }) or null, balances: async () => ({ [profileId]: row }) }
  // The form's fields are `${prefix}-start`, `-end`, `-type`, `-hours`; the summary is drawn in `${prefix}-summary`.
  wire(opts) {
    const el = (name) => document.getElementById(`${opts.prefix}-${name}`);
    const state = LeaveForm._state[opts.prefix] = { key: '', workDays: null, asked: false, run: 0 };
    const KIND = { annual: 'annual leave', sick: 'sick leave', unpaid: 'unpaid leave', other: 'leave' };
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

    async function render() {
      const box = el('summary');
      const start = el('start').value, end = el('end').value, kind = el('type').value;
      const person = opts.person();
      if (!start || !end || end < start || !person) { state.asked = false; box.innerHTML = ''; return; }
      const run = ++state.run;
      const [map, balances, booked] = await Promise.all([
        LeaveForm.holidays(),
        opts.balances(),
        supabaseClient.from('leave_requests').select('start_date, end_date, hours, work_days')
          .eq('staff_id', person.id).eq('leave_type', kind).in('status', ['pending', 'approved']).is('xero_pushed_at', null)
          .then(({ data }) => data || []),
      ]);
      if (run !== state.run) return;

      const whole = LeaveHours.breakdown({ start_date: start, end_date: end }, map);
      const typedHours = el('hours').value.trim();
      const key = `${person.id}|${start}|${end}`;
      if (key !== state.key) { state.key = key; state.workDays = whole.workDates.length; }
      state.asked = LeaveHours.noFixedDays(person.employment_type) && !typedHours && whole.workDates.length > 0;
      const b = LeaveHours.breakdown({
        start_date: start, end_date: end,
        hours: typedHours && start === end && Number(typedHours) > 0 ? Number(typedHours) : null,
        work_days: state.asked ? state.workDays : null,
      }, map);

      const lines = [];
      if (!whole.workDates.length) {
        lines.push('<strong>No working days in those dates, so there is no leave to take.</strong>');
      } else {
        lines.push(`<strong>${plural(b.leaveDays, 'day')} of ${KIND[kind] || 'leave'}, ${b.leaveHours}h.</strong> ${plural(b.daysAway, 'day')} away in all.`);
      }
      if (b.publicHolidays.length) {
        const paid = LeaveHours.noFixedDays(person.employment_type) ? 'no leave used' : `paid as ${b.publicHolidays.length === 1 ? 'a public holiday' : 'public holidays'}, no leave used`;
        lines.push(`${plural(b.publicHolidays.length, 'public holiday')}, ${paid}: ${b.publicHolidays.map((h) => `${escapeHtml(h.name)} (${LeaveForm.dayLabel(h.date)})`).join(', ')}.`);
      }
      if (b.weekendDays) lines.push(`${plural(b.weekendDays, 'weekend day')}, not counted.`);
      const balance = (balances || {})[person.id];
      const have = balance && (kind === 'annual' ? balance.annual_leave_hours : kind === 'sick' ? balance.sick_leave_hours : null);
      if (have != null && b.leaveHours > 0) {
        const other = LeaveHours.round2(booked.reduce((sum, l) => sum + LeaveHours.breakdown(l, map).leaveHours, 0));
        const left = LeaveHours.round2(Number(have) - other - b.leaveHours);
        lines.push(`Balance in Xero ${Number(have).toFixed(1)}h${other ? `, other ${KIND[kind]} already booked ${other}h` : ''}. `
          + (left >= 0 ? `<strong>${left}h left after this.</strong>` : `<strong style="color:var(--red);">This is ${LeaveHours.round2(-left)}h more than the balance.</strong>`));
      }

      const ask = state.asked ? `
        <label style="margin-top:0">Days you would have worked (of ${whole.workDates.length})</label>
        <input type="number" id="${opts.prefix}-work-days" min="0" max="${whole.workDates.length}" step="0.5" inputmode="decimal" value="${state.workDays}" style="margin-bottom:8px;" />` : '';
      box.innerHTML = `<div style="margin-top:10px; padding:10px 12px; border:1px solid var(--border); border-radius:8px; font-size:13px; line-height:1.5;">${ask}<div class="leave-summary-lines">${lines.join('<br>')}</div></div>`;
      const days = el('work-days');
      if (days) {
        days.addEventListener('change', () => {
          const n = Math.round(Number(days.value) * 2) / 2;
          state.workDays = Math.max(0, Math.min(Number.isFinite(n) ? n : whole.workDates.length, whole.workDates.length));
          render();
        });
      }
    }

    ['start', 'end', 'type', 'hours'].forEach((name) => el(name).addEventListener('change', render));
    return render;
  },
};
