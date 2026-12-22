// The booking questions as form fields, the one copy of how (items 109 and 165). The questions are data
// (company_settings.service_booking_questions and install_booking_questions). Used by the client's emailed
// link (booking-questions.html), the portal's Request work (portal.js) and the office's form on the job
// (job-service.js). Needs service-lists.js (serviceQuestionShows). Client pages have no supabase-client.js,
// so it carries its own escape.
//
// A question: { key, label, type: number|date|choice|text|longtext, options, needed, default, only }.
//   needed   marked with a red star; default  picked already when there is no answer yet;
//   only     asked only when an earlier answer calls for it (see serviceQuestionShows).
//
//   bookingFieldsHtml(questions, answers, { min, className, rows })   min: the first day a date can be;
//       className: a class for each label; rows: lines in a long answer. The page styles .bf-q and .bf-f.
//   wireBookingFields(root, questions)   shows and hides questions as the answers change
//   readBookingFields(root)              { key: value } of the questions on screen, never a hidden one
//   emptyBookingField(root)              the first needed question left empty, null when there is none

const bookingEsc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function bookingFieldsHtml(questions, answers, { min = '', className = '', rows = 3 } = {}) {
  const e = bookingEsc;
  return (questions || []).map((q) => {
    const given = (answers || {})[q.key];
    const v = String(given == null || given === '' ? (q.default == null ? '' : q.default) : given);
    const at = `data-q="${e(q.key)}" class="bf-f" aria-label="${e(q.label)}" ${q.needed ? 'data-needed="1"' : ''}`;
    let field;
    if (q.type === 'choice') field = `<select ${at}><option value=""></option>${(q.options || []).map((o) => `<option ${o === v ? 'selected' : ''}>${e(o)}</option>`).join('')}</select>`;
    else if (q.type === 'longtext') field = `<textarea ${at} rows="${Number(rows)}" maxlength="2000">${e(v)}</textarea>`;
    else if (q.type === 'number') field = `<input ${at} type="number" min="0" inputmode="numeric" value="${e(v)}" />`;
    else if (q.type === 'date') field = `<input ${at} type="date" ${min ? `min="${e(min)}"` : ''} value="${e(v)}" />`;
    else field = `<input ${at} type="text" maxlength="200" value="${e(v)}" />`;
    return `<div class="bf ${q.type === 'longtext' ? 'bf-long' : ''}"><label class="bf-q ${e(className)}">${e(q.label)}${q.needed ? '<span class="req">*</span>' : ''}</label>${field}</div>`;
  }).join('');
}

function wireBookingFields(root, questions) {
  const fields = [...root.querySelectorAll('[data-q]')];
  const show = () => {
    // in order, so a question that hangs off a hidden one is hidden too
    const answers = {};
    (questions || []).forEach((q) => {
      const field = fields.find((f) => f.dataset.q === q.key);
      if (!field) return;
      const shows = serviceQuestionShows(q, answers);
      field.closest('.bf').hidden = !shows;
      if (shows) answers[q.key] = field.value;
    });
  };
  fields.forEach((f) => f.addEventListener('input', show));
  show();
}

const bookingFieldsShown = (root) => [...root.querySelectorAll('[data-q]')].filter((f) => !f.closest('.bf').hidden);

function readBookingFields(root) {
  return Object.fromEntries(bookingFieldsShown(root).map((f) => [f.dataset.q, f.value]));
}

function emptyBookingField(root) {
  return bookingFieldsShown(root).find((f) => f.dataset.needed && !f.value.trim()) || null;
}
