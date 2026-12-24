// Things the AI assistant can do for staff: create / change tasks and book /
// move / remove people on the Schedule.
//
// The assistant never does any of this itself. When it wants to, it calls one of
// the tools below, which only PREPARES the change (works out who and which job,
// checks it makes sense, writes a plain-English summary). The chat shows that
// summary with a Confirm button, and only when a person presses it does
// ai-run-action.js call execute() here. Both steps run as the signed-in person
// (their own token, so the database rules apply exactly as in the app: anyone
// can make tasks, only admin / finance / sales can change the Schedule).

const { randomUUID } = require('crypto');
const { prepareOps, executeOps, OPS_TOOLS, OPS_TOOL_NAMES } = require('./ops-actions');
const { splitLines } = require('../../../public/js/task-core.js'); // "shed key, 2 brackets" is two things to bring
const LongDay = require('../../../public/js/long-day-check.js'); // the 12 hour question, the same one the pages ask

const TASK_TYPES = ['prejob', 'leaving', 'onsite', 'handover', 'quote'];
// What the model is told about them, in both tools that take one ('quote' is for the quote pages only)
const TASK_TYPE_INPUT = {
  type: 'string', enum: ['prejob', 'leaving', 'onsite', 'handover'],
  description: 'Which list on the job it goes on. leaving: Before you leave, gear to pack or something to do before driving to the job ("bring the long ladder", "grab the shed key"); needs a job. onsite: work to do at the job. handover: paperwork at the end. prejob: office work before the job, and any task with no job (used when left out).',
};
const MAX_SUBTASKS = 30; // the same as the Add task screen's sorting (_shared/job-task-sort.js)
const BLOCK_KINDS = ['job', 'site_visit', 'quoting', 'admin', 'maintenance', 'tafe', 'training', 'meeting', 'other'];
// unavailable: grey "Not available" time on the Schedule (item 145). Sparky reads it but cannot book it (not in BLOCK_KINDS).
const KIND_LABEL = { job: 'on the job', site_visit: 'for a site visit', quoting: 'quoting', admin: 'office / admin', office: 'office / admin', maintenance: 'maintenance', tafe: 'TAFE', training: 'training', meeting: 'a meeting', other: 'other', unavailable: 'not available' };
const TIME_CATEGORIES = ['job', 'quoting', 'admin', 'maintenance', 'tafe', 'training', 'other'];
const CATEGORY_LABEL = { job: 'job time', quoting: 'Quoting', admin: 'Admin', maintenance: 'Maintenance', tafe: 'TAFE', training: 'Training', other: 'Other' };

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const isTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isUuid = (s) => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const fmtDay = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const hhmm = (t) => String(t || '').slice(0, 5);
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
// Sydney wall-clock time -> a real UTC instant (handles daylight saving).
function sydneyToUtc(dateStr, time) {
  const [y, m, d] = dateStr.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
  const asUtc = Date.UTC(y, m - 1, d, hh, mm);
  const offsetAt = (ms) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Australia/Sydney', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(ms));
    const g = (t) => Number(parts.find(p => p.type === t).value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - ms;
  };
  let guess = asUtc - offsetAt(asUtc);
  guess = asUtc - offsetAt(guess);
  return new Date(guess);
}
const sydneyToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
const addMinutes = (hhmmStr, mins) => { const [h, m] = hhmmStr.split(':').map(Number); const t = h * 60 + m + mins; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const minutesBetween = (a, b) => { const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number); return (h2 * 60 + m2) - (h1 * 60 + m1); };
const hoursText = (mins) => { const h = Math.floor(mins / 60), m = mins % 60; return m ? `${h}h ${m}m` : `${h}h`; };
// "Open it prefilled" links. The details ride in the URL (base64url JSON); the page reads
// them with aiPrefillRead() in supabase-client.js and only ever puts them into form fields.
const FORM_PAGES = { new_quote: '/new-project.html', timesheet: '/timesheets.html', task: '/tasks.html' };
function prefillLink(form, data) {
  const payload = { form, ...data };
  let enc = Buffer.from(JSON.stringify(payload)).toString('base64url');
  // keep the URL a sensible length: trim the long free-text fields until it fits
  for (let i = 0; i < 8 && enc.length > 6000; i++) {
    ['notes', 'brief'].forEach(k => { if (payload[k]) payload[k] = payload[k].slice(0, Math.floor(payload[k].length * 0.6)); });
    enc = Buffer.from(JSON.stringify(payload)).toString('base64url');
  }
  return `${FORM_PAGES[form]}?ai_prefill=${enc}`;
}
const QUOTE_TEMPLATES = { new_build: 'New Build', solar: 'Solar Proposal', quick_estimate: 'Quick Estimate', renovation: 'Renovation', service_work: 'Electrical work' };
const clip = (v, n) => (v === undefined || v === null || v === '' ? undefined : String(v).trim().slice(0, n));
const textLines = (v) => [].concat(v || []).map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean);
const jobLabel = (p) => (p.job_number ? `J${p.job_number}` : p.quote_number ? `Q${p.quote_number}` : '') + (p.name ? ` - ${p.name}` : '');

// ---------- lookups ----------
async function resolveStaff(client, { id, name }, what = 'person') {
  if (id) {
    if (!isUuid(id)) return { error: `"${id}" is not a valid ${what} id.` };
    const { data } = await client.from('profiles').select('id, full_name, active').eq('id', id).maybeSingle();
    if (!data || data.active === false) return { error: `That ${what} is not an active staff member.` };
    return { id: data.id, name: data.full_name || 'Unnamed' };
  }
  const wanted = norm(name);
  if (!wanted) return { error: `Which ${what}? A name is needed.` };
  const { data } = await client.from('profiles').select('id, full_name, active').eq('active', true);
  const people = (data || []).filter(p => p.full_name);
  const exact = people.filter(p => norm(p.full_name) === wanted);
  if (exact.length === 1) return { id: exact[0].id, name: exact[0].full_name };
  const tokens = wanted.split(' ');
  const hits = people.filter(p => tokens.every(t => norm(p.full_name).split(' ').some(w => w.startsWith(t))));
  if (hits.length === 1) return { id: hits[0].id, name: hits[0].full_name };
  if (!hits.length) return { error: `No active staff member matches "${name}".` };
  return { error: `More than one staff member matches "${name}": ${hits.map(h => h.full_name).join(', ')}. Ask which one is meant.` };
}

async function resolveJob(client, { id, text }) {
  if (id) {
    if (!isUuid(id)) return { error: `"${id}" is not a valid job id.` };
    const { data } = await client.from('projects').select('id, name, job_number, quote_number').eq('id', id).maybeSingle();
    return data ? { project: data } : { error: 'That job was not found.' };
  }
  const q = String(text || '').trim();
  if (!q) return { project: null };
  const m = q.match(/^([jq])?\s*#?(\d{1,7})$/i);
  let rows = [];
  if (m) {
    const col = (m[1] || 'j').toLowerCase() === 'q' ? 'quote_number' : 'job_number';
    // an alternative on a quote (item 133) shares the quote's number and name: only the quote itself is found
    ({ data: rows } = await client.from('projects').select('id, name, job_number, quote_number').eq(col, Number(m[2])).is('alternative_of', null));
    if (!(rows || []).length && !m[1]) ({ data: rows } = await client.from('projects').select('id, name, job_number, quote_number').eq('quote_number', Number(m[2])).is('alternative_of', null));
  } else {
    const safe = q.replace(/[%,()]/g, ' ');
    ({ data: rows } = await client.from('projects').select('id, name, job_number, quote_number, client_name').is('alternative_of', null)
      .or(`name.ilike.%${safe}%,client_name.ilike.%${safe}%,client_address.ilike.%${safe}%`).order('created_at', { ascending: false }).limit(6));
  }
  if (!(rows || []).length) return { error: `No job found for "${q}".` };
  if (rows.length > 1) return { error: `More than one job matches "${q}": ${rows.map(jobLabel).join('; ')}. Ask which one is meant.` };
  return { project: rows[0] };
}

async function bookingsOn(client, staffId, date, exceptId) {
  const { data } = await client.from('schedule_assignments').select('id, start_time, end_time, note, block_type, projects(name, job_number, quote_number)')
    .eq('staff_id', staffId).eq('assignment_date', date);
  return (data || []).filter(a => a.id !== exceptId);
}
// a: what they already have, b: the new booking. Grey "Not available" time that is a late start covers
// everything before it, an early finish everything after it (scheduleAwayOverlaps in the browser).
const overlaps = (a, b) => {
  const away = a.block_type === 'unavailable';
  return ((away && hhmm(a.start_time) <= '07:00') || hhmm(a.start_time) < hhmm(b.end_time)) && ((away && hhmm(a.end_time) >= '15:30') || hhmm(b.start_time) < hhmm(a.end_time));
};
const describeBooking = (a) => `${hhmm(a.start_time)}-${hhmm(a.end_time)} ${a.projects ? jobLabel(a.projects) : a.block_type === 'unavailable' ? `not available${a.note ? ` (${a.note})` : ''}` : (a.note || KIND_LABEL[a.block_type] || 'booking')}`;

// ---------- prepare: check + describe one action (no changes made) ----------
async function prepare(client, type, input, ctx = {}) {
  if (OPS_TOOL_NAMES.includes(type)) return prepareOps(client, type, input);
  input = input || {};
  const warnings = [];
  try {
    if (type === 'create_task') {
      const description = String(input.description || '').trim();
      if (!description) return { ok: false, error: 'The task needs a description.' };
      if (description.length > 200) return { ok: false, error: 'Keep the task description under 200 characters.' };
      if (input.due_date && !isDate(input.due_date)) return { ok: false, error: 'due_date must be a real date like 2026-10-15.' };
      const recurrence = input.recurrence || null;
      if (recurrence && !['daily', 'weekly', 'monthly'].includes(recurrence)) return { ok: false, error: 'recurrence must be daily, weekly or monthly.' };
      if (recurrence && !input.due_date) return { ok: false, error: 'A repeating task needs a first due date to count forward from.' };
      // Subtasks: steps of the work, and gear for it, which shows on Before you leave. All of them are gear under a leaving task.
      let steps = textLines(input.steps), gear = textLines(input.gear).flatMap(splitLines);
      const taskType = input.task_type && TASK_TYPES.includes(input.task_type) ? input.task_type : gear.length ? 'onsite' : 'prejob';
      if (taskType === 'leaving') { gear = [...steps, ...gear]; steps = []; }
      if (steps.length + gear.length > MAX_SUBTASKS) return { ok: false, error: `Keep it to ${MAX_SUBTASKS} steps and pieces of gear on one task.` };
      if ([...steps, ...gear].some(t => t.length > 200)) return { ok: false, error: 'Keep each step and piece of gear under 200 characters.' };
      let assignee = null;
      if (input.assignee_id || input.assignee_name) { assignee = await resolveStaff(client, { id: input.assignee_id, name: input.assignee_name }, 'assignee'); if (assignee.error) return { ok: false, error: assignee.error }; }
      let project = null;
      if (input.project_id || input.job) { const r = await resolveJob(client, { id: input.project_id, text: input.job }); if (r.error) return { ok: false, error: r.error }; project = r.project; }
      if ((taskType === 'leaving' || gear.length) && !project) return { ok: false, error: 'Before you leave is a list on a job. Which job? If it is not for a job, leave out task_type and gear.' };
      if (recurrence) warnings.push(`It repeats ${recurrence}: the next one is created when this one is ticked off.`);
      return {
        ok: true, type,
        // the Add task screen cannot be opened with subtasks filled in, so there is no link that would drop them
        edit_link: steps.length || gear.length ? undefined : prefillLink('task', { description, assignee_id: assignee && assignee.id, project_id: project && project.id, project_label: project && jobLabel(project), due_date: input.due_date || undefined, recurrence: recurrence || undefined, task_type: taskType }),
        params: { description, assignee_id: assignee && assignee.id, assignee_name: assignee && assignee.name, project_id: project && project.id, due_date: input.due_date || null, recurrence, task_type: taskType, steps, gear },
        summary: `${taskType === 'leaving' ? `Add "${description}" to Before you leave` : `Create the task "${description}"`}${assignee ? ` for ${assignee.name}` : taskType === 'leaving' ? '' : ' (unassigned, anyone can pick it up)'}${project ? ` on ${jobLabel(project)}` : ''}${input.due_date ? `, due ${fmtDay(input.due_date)}` : ''}${recurrence ? `, repeating ${recurrence}` : ''}${steps.length ? `. Steps: ${steps.join('; ')}` : ''}${gear.length ? `. To pack: ${gear.join('; ')}` : ''}`,
        warnings,
      };
    }

    if (type === 'update_task') {
      if (!isUuid(input.task_id)) return { ok: false, error: 'task_id must be the id of an existing task (look it up first).' };
      const { data: task } = await client.from('job_tasks').select('id, description, completed, assigned_to_user_id, due_date, project_id').eq('id', input.task_id).maybeSingle();
      if (!task) return { ok: false, error: 'That task was not found.' };
      const changes = {}; const bits = [];
      if (input.description !== undefined) { const d = String(input.description).trim(); if (!d || d.length > 200) return { ok: false, error: 'description must be 1 to 200 characters.' }; changes.description = d; bits.push(`rename it to "${d}"`); }
      if (input.assignee_id || input.assignee_name) { const a = await resolveStaff(client, { id: input.assignee_id, name: input.assignee_name }, 'assignee'); if (a.error) return { ok: false, error: a.error }; changes.assigned_to_user_id = a.id; changes.assignee_name = a.name; bits.push(`give it to ${a.name}`); }
      if (input.due_date !== undefined) { if (input.due_date === null || input.due_date === 'none') { changes.due_date = null; bits.push('clear the due date'); } else { if (!isDate(input.due_date)) return { ok: false, error: 'due_date must be a real date like 2026-10-15.' }; changes.due_date = input.due_date; bits.push(`set it due ${fmtDay(input.due_date)}`); } }
      if (input.completed !== undefined) { changes.completed = !!input.completed; bits.push(input.completed ? 'mark it done' : 'reopen it'); }
      if (!bits.length) return { ok: false, error: 'Nothing to change: give a new description, assignee, due date or completed.' };
      return { ok: true, type, params: { task_id: task.id, ...changes }, summary: `On the task "${task.description}": ${bits.join(', ')}`, warnings };
    }

    if (type === 'book_staff') {
      const staff = await resolveStaff(client, { id: input.staff_id, name: input.staff_name }, 'person');
      if (staff.error) return { ok: false, error: staff.error };
      if (!isDate(input.date)) return { ok: false, error: 'date must be a real date like 2026-10-15.' };
      const start = input.start_time || '07:00', end = input.end_time || '15:30';
      if (!isTime(start) || !isTime(end) || start >= end) return { ok: false, error: 'start_time and end_time must be like 07:00 and 15:30, with the end after the start.' };
      let project = null;
      if (input.project_id || input.job) { const r = await resolveJob(client, { id: input.project_id, text: input.job }); if (r.error) return { ok: false, error: r.error }; project = r.project; }
      let kind = input.kind && BLOCK_KINDS.includes(input.kind) ? input.kind : (project ? 'job' : null);
      if (!kind) { // an apprentice's time with no job is Maintenance to begin with, not Admin (item 205)
        const { data: groups } = await client.rpc('staff_groups');
        kind = ((groups || []).find(g => g.staff_id === staff.id) || { start_kind: 'admin' }).start_kind;
      }
      if ((kind === 'job' || kind === 'site_visit') && !project) return { ok: false, error: `A ${kind === 'job' ? 'job booking' : 'site visit'} needs a job. Which job?` };
      if (kind === 'job' && project) {
        const { data: blockers } = await client.from('job_tasks').select('description').eq('project_id', project.id).eq('required_before_scheduling', true).eq('completed', false);
        if ((blockers || []).length) return { ok: false, error: `${jobLabel(project)} cannot be scheduled yet, these tasks are required first: ${blockers.map(b => b.description).join('; ')}.` };
      }
      const clash = (await bookingsOn(client, staff.id, input.date)).filter(a => overlaps(a, { start_time: start, end_time: end }));
      if (clash.length) warnings.push(`${staff.name} already has: ${clash.map(describeBooking).join('; ')} at that time.`);
      // a job over a meeting starts when the meeting finishes (item 205): said, so the start can be changed
      const first = project && clash.find(a => !a.projects && !['unavailable', 'tafe'].includes(a.block_type) && hhmm(a.start_time) <= start && hhmm(a.end_time) < end);
      if (first) warnings.push(`A job normally starts after it, at ${hhmm(first.end_time)}.`);
      const note = input.note ? String(input.note).trim().slice(0, 200) : null;
      return {
        ok: true, type,
        params: { staff_id: staff.id, staff_name: staff.name, project_id: project && project.id, date: input.date, start_time: start, end_time: end, kind, note },
        summary: `Book ${staff.name} ${project ? `${KIND_LABEL[kind] === 'on the job' ? 'on' : 'for'} ${jobLabel(project)}` : KIND_LABEL[kind]} on ${fmtDay(input.date)}, ${start} to ${end}${!project && note ? ` (${note})` : ''}`,
        warnings,
      };
    }

    if (type === 'prefill_form') {
      const form = input.form;
      if (form === 'new_quote') {
        const template = QUOTE_TEMPLATES[input.template] ? input.template : undefined;
        let email = clip(input.client_email, 120);
        if (email && !/^\S+@\S+\.\S+$/.test(email)) { warnings.push(`"${email}" does not look like an email address, so it was left out.`); email = undefined; }
        const data = { template, name: clip(input.name, 150), client_name: clip(input.client_name, 120), client_email: email, client_phone: clip(input.client_phone, 40), client_address: clip(input.client_address, 200), notes: clip(input.notes, 1500), brief: clip(input.scope_brief, 1500) };
        if (!Object.values(data).some(Boolean)) return { ok: false, error: 'Nothing to prefill. Give at least a client or a job name.' };
        warnings.push('Nothing is saved yet. Open it, check it, add the stages and prices, then save.');
        return { ok: true, type: 'open_form', form, link: prefillLink('new_quote', data), params: {}, warnings,
          summary: `Start a new ${template ? QUOTE_TEMPLATES[template] + ' ' : ''}quote${data.name ? ` "${data.name}"` : ''}${data.client_name ? ` for ${data.client_name}` : ''}, with the details filled in` };
      }
      if (form === 'task') {
        let assignee = null, project = null;
        if (input.assignee_id || input.assignee_name) { assignee = await resolveStaff(client, { id: input.assignee_id, name: input.assignee_name }, 'assignee'); if (assignee.error) return { ok: false, error: assignee.error }; }
        if (input.project_id || input.job) { const r = await resolveJob(client, { id: input.project_id, text: input.job }); if (r.error) return { ok: false, error: r.error }; project = r.project; }
        if (input.due_date && !isDate(input.due_date)) return { ok: false, error: 'due_date must be a real date like 2026-10-15.' };
        if (input.recurrence && !['daily', 'weekly', 'monthly'].includes(input.recurrence)) return { ok: false, error: 'recurrence must be daily, weekly or monthly.' };
        const data = { description: clip(input.description, 200), assignee_id: assignee && assignee.id, project_id: project && project.id, project_label: project && jobLabel(project), due_date: input.due_date || undefined, recurrence: input.recurrence || undefined, task_type: TASK_TYPES.includes(input.task_type) ? input.task_type : undefined };
        if (!Object.values(data).some(Boolean)) return { ok: false, error: 'Nothing to prefill.' };
        return { ok: true, type: 'open_form', form, link: prefillLink('task', data), params: {}, warnings,
          summary: `Open the new task form${data.description ? ` with "${data.description}"` : ''}${assignee ? ` for ${assignee.name}` : ''}${project ? ` on ${jobLabel(project)}` : ''}${data.due_date ? `, due ${fmtDay(data.due_date)}` : ''}` };
      }
      if (form === 'timesheet') {
        if (input.date && !isDate(input.date)) return { ok: false, error: 'date must be a real date like 2026-10-14.' };
        for (const k of ['start_time', 'end_time', 'break_start']) if (input[k] && !isTime(input[k])) return { ok: false, error: `${k} must be like 07:00.` };
        let project = null;
        if (input.project_id || input.job) { const r = await resolveJob(client, { id: input.project_id, text: input.job }); if (r.error) return { ok: false, error: r.error }; project = r.project; }
        const category = input.category && TIME_CATEGORIES.includes(input.category) ? input.category : (project ? 'job' : undefined);
        const date = input.date || sydneyToday();
        const data = { date, start_time: input.start_time || undefined, end_time: input.end_time || undefined, category, project_id: project && project.id, project_label: project && jobLabel(project), break_minutes: input.unpaid_break_minutes ? Number(input.unpaid_break_minutes) : undefined, break_start: input.break_start || undefined };
        return { ok: true, type: 'open_form', form, link: prefillLink('timesheet', data), params: {}, warnings,
          summary: `Open your timesheet for ${fmtDay(date)}${data.start_time && data.end_time ? ` with ${data.start_time} to ${data.end_time}` : ''}${project ? ` on ${jobLabel(project)}` : category ? ` as ${CATEGORY_LABEL[category]} time` : ''}` };
      }
      return { ok: false, error: 'form must be new_quote, task or timesheet.' };
    }

    if (type === 'add_timesheet') {
      const who = (input.staff_id || input.staff_name)
        ? await resolveStaff(client, { id: input.staff_id, name: input.staff_name }, 'person')
        : await resolveStaff(client, { id: ctx.userId }, 'person');
      if (who.error) return { ok: false, error: who.error };
      const forSomeoneElse = !!ctx.userId && who.id !== ctx.userId;
      if (!isDate(input.date)) return { ok: false, error: 'date must be a real date like 2026-10-14.' };
      if (input.date > sydneyToday()) return { ok: false, error: 'That day has not happened yet. Timesheets are for time already worked.' };
      if (!isTime(input.start_time) || !isTime(input.end_time)) return { ok: false, error: 'Both the start time and the finish time are needed, like 07:00 and 15:30. Ask for them, do not guess.' };
      if (input.start_time >= input.end_time) return { ok: false, error: 'The finish time must be after the start time (a shift over midnight has to be entered as two days).' };
      const spanMins = minutesBetween(input.start_time, input.end_time);
      if (spanMins > 16 * 60) return { ok: false, error: 'That is more than 16 hours in one go. Check the times.' };
      let project = null;
      if (input.project_id || input.job) { const r = await resolveJob(client, { id: input.project_id, text: input.job }); if (r.error) return { ok: false, error: r.error }; project = r.project; }
      const category = input.category && TIME_CATEGORIES.includes(input.category) ? input.category : (project ? 'job' : null);
      if (!category) return { ok: false, error: 'Which job, or which kind of time is it (Quoting, Admin, Maintenance, TAFE, Training or Other)? Ask.' };
      if (category === 'job' && !project) return { ok: false, error: 'Job time needs a job. Which job?' };
      if (category !== 'job' && project) return { ok: false, error: 'Time on a job should use the job category.' };
      const breakMins = input.unpaid_break_minutes === undefined || input.unpaid_break_minutes === null ? 0 : Number(input.unpaid_break_minutes);
      if (!Number.isInteger(breakMins) || breakMins < 0 || breakMins > 120) return { ok: false, error: 'unpaid_break_minutes must be a whole number from 0 to 120.' };
      let breakStart = null;
      if (breakMins) {
        breakStart = input.break_start || '12:00';
        if (!isTime(breakStart) || breakStart <= input.start_time || addMinutes(breakStart, breakMins) >= input.end_time) return { ok: false, error: 'The unpaid break has to fall inside the shift (default start 12:00). Ask when it was taken.' };
      }
      // never double up on time already logged
      const startUtc = sydneyToUtc(input.date, input.start_time), endUtc = sydneyToUtc(input.date, input.end_time);
      const { data: existing } = await client.from('time_entries').select('id, clock_in, clock_out').eq('staff_id', who.id)
        .lt('clock_in', endUtc.toISOString()).or(`clock_out.is.null,clock_out.gt.${startUtc.toISOString()}`);
      if ((existing || []).length) return { ok: false, error: `${who.name} already has time logged that overlaps ${input.start_time} to ${input.end_time} on ${fmtDay(input.date)}. It has to be changed in Timesheets, not added again.` };
      const worked = spanMins - breakMins;
      if (forSomeoneElse) warnings.push(`This goes straight onto ${who.name}'s timesheet. Only admin and finance can add time for other people.`);
      if (category === 'job') warnings.push('No stage is set on it. Choose one in Timesheets if the hours should count against a stage.');
      // over 12 hours for the day, with what is already on it (item 200): the card asks, Confirm is the yes
      const added = [{ clock_in: startUtc.toISOString(), clock_out: endUtc.toISOString() }];
      const { data: nearby } = await LongDay.nearby(client, who.id, added);
      const longDay = LongDay.find(nearby, added);
      if (longDay) {
        const { title, times } = LongDay.words(longDay, 'Australia/Sydney');
        warnings.push(`${title}${forSomeoneElse ? ` for ${who.name}` : ''}, ${times}. Is that right?`);
      }
      const note = input.note ? String(input.note).trim().slice(0, 150) : null;
      return {
        ok: true, type,
        edit_link: forSomeoneElse ? undefined : prefillLink('timesheet', { date: input.date, start_time: input.start_time, end_time: input.end_time, category, project_id: project && project.id, project_label: project && jobLabel(project), break_minutes: breakMins || undefined, break_start: breakStart || undefined }),
        params: { staff_id: who.id, staff_name: who.name, date: input.date, start_time: input.start_time, end_time: input.end_time, category, project_id: project && project.id, break_minutes: breakMins, break_start: breakStart, note },
        summary: `Add a timesheet for ${who.name}: ${fmtDay(input.date)}, ${input.start_time} to ${input.end_time}, ${hoursText(worked)} worked${breakMins ? ` (${breakMins} min unpaid break at ${breakStart})` : ''}, ${project ? 'on ' + jobLabel(project) : CATEGORY_LABEL[category] + ' time'}`,
        warnings,
      };
    }

    if (type === 'move_booking' || type === 'remove_booking') {
      if (!isUuid(input.assignment_id)) return { ok: false, error: 'assignment_id must be the id of an existing booking (look it up in schedule_assignments first).' };
      const { data: a } = await client.from('schedule_assignments').select('id, staff_id, assignment_date, start_time, end_time, note, block_type, projects(name, job_number, quote_number)').eq('id', input.assignment_id).maybeSingle();
      if (!a) return { ok: false, error: 'That booking was not found.' };
      const { data: who } = await client.from('profiles').select('full_name').eq('id', a.staff_id).maybeSingle();
      const label = a.projects ? jobLabel(a.projects) : (a.note || KIND_LABEL[a.block_type] || 'booking');
      if (type === 'remove_booking') {
        return { ok: true, type, destructive: true, params: { assignment_id: a.id }, summary: `Remove ${who ? who.full_name + "'s" : 'their'} booking for ${label} on ${fmtDay(a.assignment_date)}, ${hhmm(a.start_time)} to ${hhmm(a.end_time)}`, warnings };
      }
      const changes = {}; const bits = [];
      let newStaff = { id: a.staff_id, name: who ? who.full_name : 'them' };
      if (input.staff_id || input.staff_name) { const s = await resolveStaff(client, { id: input.staff_id, name: input.staff_name }, 'person'); if (s.error) return { ok: false, error: s.error }; newStaff = s; changes.staff_id = s.id; bits.push(`move it to ${s.name}`); }
      let date = a.assignment_date, start = hhmm(a.start_time), end = hhmm(a.end_time);
      if (input.date) { if (!isDate(input.date)) return { ok: false, error: 'date must be a real date like 2026-10-15.' }; date = input.date; changes.assignment_date = date; bits.push(`move it to ${fmtDay(date)}`); }
      if (input.start_time) { if (!isTime(input.start_time)) return { ok: false, error: 'start_time must be like 07:00.' }; start = input.start_time; changes.start_time = start; bits.push(`start at ${start}`); }
      if (input.end_time) { if (!isTime(input.end_time)) return { ok: false, error: 'end_time must be like 15:30.' }; end = input.end_time; changes.end_time = end; bits.push(`finish at ${end}`); }
      if (!bits.length) return { ok: false, error: 'Nothing to change: give a new date, start_time, end_time or staff.' };
      if (start >= end) return { ok: false, error: 'The end time must be after the start time.' };
      const clash = (await bookingsOn(client, newStaff.id, date, a.id)).filter(x => overlaps(x, { start_time: start, end_time: end }));
      if (clash.length) warnings.push(`${newStaff.name} already has: ${clash.map(describeBooking).join('; ')} at that time.`);
      return { ok: true, type, params: { assignment_id: a.id, ...changes }, summary: `For ${who ? who.full_name + "'s" : 'their'} booking on ${label} (${fmtDay(a.assignment_date)}, ${hhmm(a.start_time)} to ${hhmm(a.end_time)}): ${bits.join(', ')}`, warnings };
    }

    return { ok: false, error: `Unknown action "${type}".` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// ---------- execute: do it (re-checks first) ----------
const permissionMessage = (err, what = 'schedule') => (err && (err.code === '42501' || /row-level security|permission denied/i.test(err.message || ''))
  ? (what === 'timesheet' ? 'You do not have permission to do that. You can add your own time, and only admin and finance can add time for other people.' : 'You do not have permission to do that. Changing the Schedule is for admin, finance and sales.')
  : (err && err.message) || 'Something went wrong.');

async function execute(client, userId, type, params) {
  if (OPS_TOOL_NAMES.includes(type)) return executeOps(client, userId, type, params);
  const input = { ...(params || {}) };
  // A proposal's params hold the resolved ids; map them back onto what prepare()
  // takes so everything is checked again, by id, at the moment it is confirmed.
  if (type === 'prefill_form') return { ok: false, error: 'That one is opened as a form, not run.' };
  let again;
  if (type === 'book_staff') again = { staff_id: input.staff_id, project_id: input.project_id, date: input.date, start_time: input.start_time, end_time: input.end_time, kind: input.kind, note: input.note };
  else if (type === 'create_task') again = { description: input.description, assignee_id: input.assignee_id, project_id: input.project_id, due_date: input.due_date, recurrence: input.recurrence, task_type: input.task_type, steps: input.steps, gear: input.gear };
  else if (type === 'update_task') {
    again = { task_id: input.task_id };
    if ('description' in input) again.description = input.description;
    if ('assigned_to_user_id' in input) again.assignee_id = input.assigned_to_user_id;
    if ('due_date' in input) again.due_date = input.due_date === null ? 'none' : input.due_date;
    if ('completed' in input) again.completed = input.completed;
  } else if (type === 'move_booking') {
    again = { assignment_id: input.assignment_id };
    if ('staff_id' in input) again.staff_id = input.staff_id;
    if ('assignment_date' in input) again.date = input.assignment_date;
    if ('start_time' in input) again.start_time = input.start_time;
    if ('end_time' in input) again.end_time = input.end_time;
  } else if (type === 'add_timesheet') {
    again = { staff_id: input.staff_id, date: input.date, start_time: input.start_time, end_time: input.end_time, category: input.category, project_id: input.project_id, unpaid_break_minutes: input.break_minutes, break_start: input.break_start, note: input.note };
  } else again = { assignment_id: input.assignment_id };
  const prepared = await prepare(client, type, again, { userId });
  if (!prepared.ok) return { ok: false, error: prepared.error };
  const p = prepared.params;

  const logActivity = async (projectId, action, description) => {
    if (!projectId) return;
    try { await client.from('activity_log').insert({ entity_type: 'project', entity_id: projectId, action, description: `${description} (by the AI assistant, confirmed by a staff member)`, changed_by: userId }); } catch (e) { /* never block the action */ }
  };

  if (type === 'create_task') {
    // The same rows js/task-panel.js saves: the task and its subtasks in one insert, all or nothing. "shed key, silicone"
    // on Before you leave with nothing under it is two things to bring; every other task is left as typed.
    const subs = [...p.steps.map((text) => ({ text, type: p.task_type })), ...p.gear.map((text) => ({ text, type: 'leaving' }))];
    const lines = p.task_type === 'leaving' && !subs.length ? splitLines(p.description) : [p.description];
    if (!lines.length) return { ok: false, error: 'The task needs a description.' };
    const now = Date.now();
    const row = (i, fields) => ({
      id: randomUUID(), project_id: p.project_id || null, parent_task_id: null, assigned_to_user_id: null, due_date: null, recurrence: null, sort_order: null,
      created_by: userId, created_at: new Date(now + i).toISOString(), ...fields,
    });
    const tops = lines.map((description, i) => row(i, { description, task_type: p.task_type, assigned_to_user_id: p.assignee_id || null, due_date: p.due_date || null, recurrence: p.recurrence || null }));
    const under = subs.map((x, i) => row(tops.length + i, { parent_task_id: tops[0].id, description: x.text, task_type: x.type, sort_order: i + 1 }));
    const { error } = await client.from('job_tasks').insert([...tops, ...under]);
    if (error) return { ok: false, error: permissionMessage(error) };
    for (const line of lines) await logActivity(p.project_id, 'task_added', `Task added: ${line}${subs.length ? ` (${subs.length} subtask${subs.length === 1 ? '' : 's'})` : ''}${p.assignee_name ? ` (assigned to ${p.assignee_name})` : ''}`);
    if (p.task_type === 'leaving') return { ok: true, message: `Done. It is on Before you leave${p.assignee_name ? ` for ${p.assignee_name}` : ''}.` };
    return { ok: true, message: `Done. Task created${p.assignee_name ? ` for ${p.assignee_name}` : ''}.` };
  }

  if (type === 'add_timesheet') {
    const at = (t) => sydneyToUtc(p.date, t).toISOString();
    const base = { staff_id: p.staff_id, project_id: p.project_id || null, time_category: p.category, notes: (p.note ? p.note + ' - ' : '') + 'added with the AI assistant' };
    // One row for the whole shift with the unpaid break on it, the same shape as a clock-out
    // (never two rows split at the break: pay, costing and billing take break_minutes off the one row).
    const row = { ...base, clock_in: at(p.start_time), clock_out: at(p.end_time) };
    if (p.break_minutes) Object.assign(row, { break_taken: true, break_start: at(p.break_start), break_minutes: p.break_minutes, break_skip_reason: null });
    const { error } = await client.from('time_entries').insert(row);
    if (error) return { ok: false, error: permissionMessage(error, 'timesheet') };
    return { ok: true, message: `Done. Timesheet added for ${p.staff_name} on ${fmtDay(p.date)}.` };
  }

  if (type === 'update_task') {
    const fields = {};
    ['description', 'assigned_to_user_id', 'due_date'].forEach(k => { if (k in p) fields[k] = p[k]; });
    if ('completed' in p) { fields.completed = p.completed; fields.completed_by = p.completed ? userId : null; fields.completed_at = p.completed ? new Date().toISOString() : null; }
    const { error } = await client.from('job_tasks').update(fields).eq('id', p.task_id);
    if (error) return { ok: false, error: permissionMessage(error) };
    return { ok: true, message: 'Done. Task updated.' };
  }

  if (type === 'book_staff') {
    const { error } = await client.from('schedule_assignments').insert({
      staff_id: p.staff_id, project_id: p.project_id || null, block_type: p.kind, assignment_date: p.date, start_time: p.start_time, end_time: p.end_time,
      note: p.project_id ? null : (p.note || null),
    });
    if (error) return { ok: false, error: permissionMessage(error) };
    await logActivity(p.project_id, 'schedule_added', `${p.staff_name} booked on ${fmtDay(p.date)}, ${p.start_time} to ${p.end_time}`);
    return { ok: true, message: `Done. ${p.staff_name} is booked on ${fmtDay(p.date)}.` };
  }

  if (type === 'move_booking') {
    const fields = {};
    ['staff_id', 'assignment_date', 'start_time', 'end_time'].forEach(k => { if (k in p) fields[k] = p[k]; });
    const { error } = await client.from('schedule_assignments').update(fields).eq('id', p.assignment_id);
    if (error) return { ok: false, error: permissionMessage(error) };
    return { ok: true, message: 'Done. Booking updated.' };
  }

  if (type === 'remove_booking') {
    const { error } = await client.from('schedule_assignments').delete().eq('id', p.assignment_id);
    if (error) return { ok: false, error: permissionMessage(error) };
    return { ok: true, message: 'Done. Booking removed.' };
  }
  return { ok: false, error: `Unknown action "${type}".` };
}

// ---------- tool definitions the model sees ----------
const PROPOSE_NOTE = ' This only PROPOSES the change: the person sees a summary with a Confirm button and nothing happens until they press it. Never say it is done.';
const ACTION_TOOLS = [
  {
    name: 'create_task',
    description: 'Propose creating a task (e.g. "take the bins out" for Casey every Wednesday). Optional assignee, job and due date; set recurrence for repeating chores (the first due_date must be the first occurrence). For a job, task_type says which list it goes on: something to bring or pack is leaving. Work can have steps and gear under it, saved as its subtasks.' + PROPOSE_NOTE,
    input_schema: { type: 'object', properties: {
      description: { type: 'string' }, assignee_name: { type: 'string', description: 'Staff member name, e.g. "Casey".' },
      job: { type: 'string', description: 'Job or quote number (e.g. 7004, J7004, Q1002) or words from its name/client. Leave out for an office / general task.' },
      due_date: { type: 'string', description: 'YYYY-MM-DD' }, recurrence: { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
      task_type: TASK_TYPE_INPUT,
      steps: { type: 'array', items: { type: 'string' }, description: 'Short steps of this task to tick off one by one, only when the person gave them.' },
      gear: { type: 'array', items: { type: 'string' }, description: 'Things to bring for this task, one each, only when the person named them. They go on the job\'s Before you leave list under this task. When there is only gear and no work, make a leaving task instead.' },
    }, required: ['description'] },
  },
  {
    name: 'update_task',
    description: 'Propose changing an existing task: rename it, give it to someone, change or clear its due date, or mark it done / reopen it. Look up its id in job_tasks first.' + PROPOSE_NOTE,
    input_schema: { type: 'object', properties: {
      task_id: { type: 'string' }, description: { type: 'string' }, assignee_name: { type: 'string' },
      due_date: { type: 'string', description: 'YYYY-MM-DD, or "none" to clear.' }, completed: { type: 'boolean' },
    }, required: ['task_id'] },
  },
  {
    name: 'book_staff',
    description: 'Propose booking a person onto the Schedule for a day: on a job, a site visit, or office / training / other time. Defaults to 07:00 to 15:30. Only admin, finance and sales can change the Schedule.' + PROPOSE_NOTE,
    input_schema: { type: 'object', properties: {
      staff_name: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD' }, start_time: { type: 'string', description: 'HH:MM 24 hour' }, end_time: { type: 'string', description: 'HH:MM 24 hour' },
      job: { type: 'string', description: 'Job number or words from its name/client. Needed for job and site_visit bookings.' },
      kind: { type: 'string', enum: BLOCK_KINDS }, note: { type: 'string', description: 'Label for office / training / other bookings.' },
    }, required: ['staff_name', 'date'] },
  },
  {
    name: 'move_booking',
    description: 'Propose changing an existing Schedule booking: a different day, times, or person. Look up its id in schedule_assignments first.' + PROPOSE_NOTE,
    input_schema: { type: 'object', properties: {
      assignment_id: { type: 'string' }, date: { type: 'string' }, start_time: { type: 'string' }, end_time: { type: 'string' }, staff_name: { type: 'string' },
    }, required: ['assignment_id'] },
  },
  {
    name: 'add_timesheet',
    description: 'Propose adding a timesheet entry for time already worked (yours by default; only admin and finance can add time for someone else). Needs the date, start and finish times, and either a job or a kind of time (quoting, admin, maintenance, tafe, training, other). If there was an unpaid break, give unpaid_break_minutes (and break_start if not 12:00): the break is recorded on the shift so the unpaid time is not paid. Timesheets feed payroll, so never guess times or days: ask.' + PROPOSE_NOTE,
    input_schema: { type: 'object', properties: {
      date: { type: 'string', description: 'YYYY-MM-DD, a day that has already happened.' }, start_time: { type: 'string', description: 'HH:MM 24 hour' }, end_time: { type: 'string', description: 'HH:MM 24 hour' },
      category: { type: 'string', enum: TIME_CATEGORIES }, job: { type: 'string', description: 'Job number or words from its name/client, for job time.' },
      unpaid_break_minutes: { type: 'number' }, break_start: { type: 'string', description: 'HH:MM, default 12:00' },
      staff_name: { type: 'string', description: 'Only when adding for someone other than the person asking.' }, note: { type: 'string' },
    }, required: ['date', 'start_time', 'end_time'] },
  },
  {
    name: 'prefill_form',
    description: 'Prefill a form for the person to open and finish themselves. Use it for things you cannot create directly (a NEW QUOTE or job: form new_quote) and whenever they say they want to fill the rest in themselves (form task or timesheet). Put in everything you know and leave out what you do not. Nothing is saved: they get a button that opens the page with the details filled in. For a quote you can set the client, site address, job name, template, internal notes and a short scope brief; you cannot set stages or prices.',
    input_schema: { type: 'object', properties: {
      form: { type: 'string', enum: ['new_quote', 'task', 'timesheet'] },
      name: { type: 'string', description: 'new_quote: the job / quote name, e.g. "14 Miller St - Switchboard upgrade".' },
      template: { type: 'string', enum: Object.keys(QUOTE_TEMPLATES), description: 'new_quote: new_build, solar, quick_estimate, renovation or service_work.' },
      client_name: { type: 'string' }, client_email: { type: 'string' }, client_phone: { type: 'string' }, client_address: { type: 'string' },
      notes: { type: 'string', description: 'new_quote: internal notes.' }, scope_brief: { type: 'string', description: 'new_quote: a short description of the work, used to draft the scope of works.' },
      description: { type: 'string', description: 'task: what needs doing.' }, assignee_name: { type: 'string' }, job: { type: 'string', description: 'task / timesheet: job number or words from its name/client.' },
      due_date: { type: 'string' }, recurrence: { type: 'string', enum: ['daily', 'weekly', 'monthly'] }, task_type: TASK_TYPE_INPUT,
      date: { type: 'string', description: 'timesheet: YYYY-MM-DD' }, start_time: { type: 'string' }, end_time: { type: 'string' },
      category: { type: 'string', enum: TIME_CATEGORIES }, unpaid_break_minutes: { type: 'number' }, break_start: { type: 'string' },
    }, required: ['form'] },
  },
  {
    name: 'remove_booking',
    description: 'Propose removing a Schedule booking. Look up its id in schedule_assignments first.' + PROPOSE_NOTE,
    input_schema: { type: 'object', properties: { assignment_id: { type: 'string' } }, required: ['assignment_id'] },
  },
];
ACTION_TOOLS.push(...OPS_TOOLS); // ops manager actions (_shared/ops-actions.js)
const ACTION_TOOL_NAMES = ACTION_TOOLS.map(t => t.name);

module.exports = { prepare, execute, ACTION_TOOLS, ACTION_TOOL_NAMES, resolveStaff, resolveJob };
