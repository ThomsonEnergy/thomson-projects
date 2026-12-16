// Payments to check (backlog item 1): the column on the Invoices page where Admin and Finance see the
// money that has landed in the Airwallex account and what TEops thinks each deposit pays. One press of
// OK takes the suggested split; the amounts can be changed and invoices added first. Also here: credit
// a client is holding, anything Xero refused, and the last fortnight's matches with Undo.
// Loaded by invoices.html. Everything is done by the function payments-to-check (the rules are in the
// database); this file only draws and asks.
//   initPaymentsToCheck(el, { onChange })   el: the column's card; onChange: called after anything
//                                           changes an invoice, so the page can reload its list
// Needs escapeHtml, money, showToast, friendlyError and supabaseClient (js/supabase-client.js) and
// invoiceShortDate (js/invoice-status.js).

let ptcEl = null, ptcOnChange = null, ptcData = { deposits: [], invoices: [], auto: false };
// the split being edited for each deposit: { [depositId]: [{ invoice_id, amount }] }
const ptcSplits = {};
const PTC_BTN = 'padding:5px 10px; font-size:12px; margin:0;';
const ptcCents = (n) => Math.round((Number(n) || 0) * 100);

async function ptcCall(body) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const res = await fetch('/.netlify/functions/payments-to-check', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `Failed (${res.status})`);
  return data;
}

const ptcInvoice = (id) => ptcData.invoices.find(i => i.id === id);
const ptcPaid = (d) => Number(d.amount) + Number(d.fee);

function ptcSplitsFor(d) {
  if (!ptcSplits[d.id]) {
    // start from the suggestion, dropping any invoice that has been paid since it was worked out
    ptcSplits[d.id] = ((d.status === 'to_check' && d.suggestion && d.suggestion.splits) || [])
      .filter(s => ptcInvoice(s.invoice_id)).map(s => ({ invoice_id: s.invoice_id, amount: Number(s.amount) }));
  }
  return ptcSplits[d.id];
}

function ptcHeadline(d) {
  const who = d.kind === 'card' ? 'Card payments' : (d.payer_name || 'No name on the transfer');
  const fee = Number(d.fee) > 0 ? ` <span class="subtitle" style="font-size:11px;">(${money(ptcPaid(d))} paid, less ${money(d.fee)} fee)</span>` : '';
  const ref = d.reference && d.kind !== 'card' ? ` &middot; &ldquo;${escapeHtml(d.reference)}&rdquo;` : '';
  return `<div style="display:flex; justify-content:space-between; gap:8px; align-items:baseline;">
      <strong>${money(d.amount)}</strong><span class="subtitle" style="font-size:11px; margin:0;">${escapeHtml(invoiceShortDate(d.received_on))}</span>
    </div>
    <div style="font-size:13px;">${escapeHtml(who)}${ref}${fee}</div>`;
}

// What is left of the deposit after the split, in words.
function ptcLeftText(d, splits) {
  const left = ptcCents(d.remaining) - splits.reduce((sum, s) => sum + ptcCents(s.amount), 0);
  if (left === 0) return { left, html: '<span style="color:var(--green);">Adds up</span>' };
  if (left < 0) return { left, html: `<span style="color:var(--red);">${money(-left / 100)} more than this deposit</span>` };
  const client = splits.length ? ptcInvoice(splits[0].invoice_id) : null;
  return { left, html: client && client.client_name ? `${money(left / 100)} over: kept as credit for ${escapeHtml(client.client_name)}` : `${money(left / 100)} not on an invoice yet` };
}

function ptcEditorHtml(d) {
  const splits = ptcSplitsFor(d);
  const rows = splits.map((s, i) => {
    const inv = ptcInvoice(s.invoice_id);
    const short = inv ? ptcCents(inv.owing) - ptcCents(s.amount) : 0;
    return `<div style="display:flex; gap:6px; align-items:center; margin-top:4px;">
        <span style="flex:1; min-width:0; font-size:12px;"><strong>${escapeHtml(inv ? inv.invoice_number : '')}</strong> ${escapeHtml((inv && inv.client_name) || '')}${short > 0 ? `<span class="subtitle" style="font-size:11px;"> &middot; leaves ${money(short / 100)} owing</span>` : ''}</span>
        <input type="number" step="0.01" min="0" class="ptc-amount" data-i="${i}" value="${Number(s.amount).toFixed(2)}" style="width:96px; margin:0; padding:4px 6px; text-align:right;" />
        <button type="button" class="secondary ptc-drop" data-i="${i}" title="Take this invoice off" style="${PTC_BTN}">&times;</button>
      </div>`;
  }).join('');
  const taken = new Set(splits.map(s => s.invoice_id));
  const options = ptcData.invoices.filter(i => !taken.has(i.id))
    .map(i => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.invoice_number)} ${escapeHtml(i.client_name || '')}${i.job_number ? ` J${escapeHtml(i.job_number)}` : ''} (${money(i.owing)} owing)</option>`).join('');
  const { left, html } = ptcLeftText(d, splits);
  return `${rows}
    <select class="ptc-add" style="margin:6px 0 0; padding:4px 6px; font-size:12px;"><option value="">+ Add an invoice...</option>${options}</select>
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:6px; flex-wrap:wrap;">
      <span style="font-size:12px;">${splits.length ? html : ''}</span>
      <span style="display:flex; gap:6px;">
        ${d.status === 'to_check' ? `<button type="button" class="secondary ptc-leave" title="Not a customer payment, or already reconciled in Xero by hand: TEops leaves it alone" style="${PTC_BTN}">Leave to Xero</button>` : ''}
        <button type="button" class="ptc-ok" ${!splits.length || left < 0 ? 'disabled' : ''} style="${PTC_BTN}">OK</button>
      </span>
    </div>`;
}

function ptcWaitingHtml(d) {
  const s = d.suggestion;
  // a card settlement whose payments were all found needs no choosing: OK ties it and posts it to Xero
  if (d.kind === 'card' && s && s.sure) {
    return `<div class="ptc-dep" data-id="${escapeHtml(d.id)}" data-card="1" style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px;">
      ${ptcHeadline(d)}
      <div class="subtitle" style="font-size:12px; margin:2px 0 0;">${escapeHtml(s.why || '')}</div>
      <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;">
        <button type="button" class="secondary ptc-leave" style="${PTC_BTN}">Leave to Xero</button><button type="button" class="ptc-ok" style="${PTC_BTN}">OK</button>
      </div></div>`;
  }
  // a card settlement that could not be tied to its payments: those invoices are already paid, so there is nothing to choose here
  if (d.kind === 'card') {
    return `<div class="ptc-dep" data-id="${escapeHtml(d.id)}" data-card="1" style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px;">
      ${ptcHeadline(d)}
      <div class="subtitle" style="font-size:12px; margin:2px 0 0;">${escapeHtml((s && s.why) || 'No card payments found for this settlement: reconcile it in Xero by hand')}</div>
      <div style="display:flex; justify-content:flex-end; gap:6px; margin-top:6px;"><button type="button" class="secondary ptc-leave" style="${PTC_BTN}">Leave to Xero</button></div></div>`;
  }
  return `<div class="ptc-dep" data-id="${escapeHtml(d.id)}" style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px;">
      ${ptcHeadline(d)}
      <div class="subtitle" style="font-size:12px; margin:2px 0 0;">${escapeHtml((s && s.why) || 'No match found: add the invoice it pays, or leave it to Xero')}</div>
      <div class="ptc-editor">${ptcEditorHtml(d)}</div>
    </div>`;
}

function ptcDoneHtml(d) {
  const numbers = [...new Set((d.invoice_payments || []).map(p => p.invoices && p.invoices.invoice_number).filter(Boolean))];
  const what = d.status === 'not_customer' ? `Left to Xero${d.note ? `: ${escapeHtml(d.note)}` : ''}` : escapeHtml(numbers.join(', ') || 'Matched');
  const who = d.kind === 'card' ? 'Card payments' : (d.payer_name || 'Transfer');
  return `<div class="ptc-dep" data-id="${escapeHtml(d.id)}" style="display:flex; gap:8px; align-items:center; padding:5px 0; border-bottom:1px solid var(--border); font-size:12px;">
      <span style="flex:1; min-width:0;"><strong>${money(d.amount)}</strong> ${escapeHtml(who)}, ${escapeHtml(invoiceShortDate(d.received_on))}<div class="subtitle" style="font-size:11px; margin:0;">${what}</div></span>
      <button type="button" class="secondary ${d.status === 'not_customer' ? 'ptc-back' : 'ptc-undo'}" style="${PTC_BTN}">${d.status === 'not_customer' ? 'Bring back' : 'Undo'}</button>
    </div>`;
}

function ptcRender() {
  const all = ptcData.deposits;
  const waiting = all.filter(d => d.status === 'to_check');
  const credit = all.filter(d => d.status === 'matched' && d.credit_client_id && d.remaining > 0.004);
  const refused = all.filter(d => d.status === 'matched' && d.xero_error);
  const done = all.filter(d => d.status !== 'to_check' && !credit.includes(d) && !refused.includes(d));
  ptcEl.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;">
      <h2 style="margin:0;">Payments to check${waiting.length ? ` (${waiting.length})` : ''}</h2>
      <button type="button" class="secondary" id="ptc-check-now" title="Read the Airwallex account now instead of waiting for the next 15 minutes" style="${PTC_BTN}">Check now</button>
    </div>
    ${waiting.length ? waiting.map(ptcWaitingHtml).join('') : `<p class="subtitle" style="font-size:13px;">Nothing to check. ${ptcData.auto ? 'Payments that match an invoice exactly are marked paid by themselves.' : 'Money landing in the Airwallex account shows here with the invoice it pays.'}</p>`}
    ${credit.length ? `<h3 style="margin:12px 0 4px; font-size:13px;">Credit held</h3>${credit.map(d => `
      <div class="ptc-dep" data-id="${escapeHtml(d.id)}" style="border:1px solid var(--border); border-radius:8px; padding:8px 10px; margin-bottom:8px;">
        <div style="font-size:13px;"><strong>${money(d.remaining)}</strong> paid over by ${escapeHtml(d.payer_name || 'a client')}, ${escapeHtml(invoiceShortDate(d.received_on))}</div>
        <div class="subtitle" style="font-size:12px; margin:2px 0 0;">Use it on their next invoice.</div>
        <div class="ptc-editor">${ptcEditorHtml(d)}</div>
      </div>`).join('')}` : ''}
    ${refused.length ? `<h3 style="margin:12px 0 4px; font-size:13px;">Xero did not take these</h3>${refused.map(d => `
      <div class="ptc-dep" data-id="${escapeHtml(d.id)}" style="border:1px solid var(--red); border-radius:8px; padding:8px 10px; margin-bottom:8px;">
        ${ptcHeadline(d)}
        <div style="font-size:12px; color:var(--red); margin:2px 0 6px;">${escapeHtml(d.xero_error)}</div>
        <div style="display:flex; justify-content:flex-end; gap:6px;">
          <button type="button" class="secondary ptc-by-hand" title="It is already in Xero: stop trying to post it" style="${PTC_BTN}">Already in Xero</button>
          <button type="button" class="ptc-post" style="${PTC_BTN}">Post again</button>
        </div>
      </div>`).join('')}` : ''}
    ${done.length ? `<details style="margin-top:10px;"><summary class="subtitle" style="font-size:12px; cursor:pointer;">Done in the last 14 days (${done.length})</summary>${done.map(ptcDoneHtml).join('')}</details>` : ''}`;
  ptcWire();
}

// redraw one deposit's split editor after a change, keeping the rest of the column as it is
function ptcRedrawEditor(box) {
  const d = ptcData.deposits.find(x => x.id === box.dataset.id);
  box.querySelector('.ptc-editor').innerHTML = ptcEditorHtml(d);
  ptcWireEditor(box, d);
}

async function ptcDo(btn, body, done) {
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Working...';
  try {
    const result = await ptcCall(body);
    delete ptcSplits[body.depositId];
    if (done) showToast(typeof done === 'function' ? done(result) : done);
    await ptcLoad();
    if (ptcOnChange) ptcOnChange();
  } catch (err) {
    showToast(friendlyError(err), { error: true, ms: 9000 });
    btn.disabled = false; btn.textContent = label;
  }
}

function ptcWireEditor(box, d) {
  const splits = ptcSplitsFor(d);
  box.querySelectorAll('.ptc-amount').forEach(input => input.addEventListener('change', () => {
    splits[Number(input.dataset.i)].amount = Math.max(0, Math.round((Number(input.value) || 0) * 100) / 100);
    ptcRedrawEditor(box);
  }));
  box.querySelectorAll('.ptc-drop').forEach(btn => btn.addEventListener('click', () => { splits.splice(Number(btn.dataset.i), 1); ptcRedrawEditor(box); }));
  const add = box.querySelector('.ptc-add');
  if (add) add.addEventListener('change', () => {
    const inv = ptcInvoice(add.value);
    if (!inv) return;
    // the new invoice takes what the deposit has left, up to what it owes
    const left = ptcCents(d.remaining) - splits.reduce((sum, s) => sum + ptcCents(s.amount), 0);
    splits.push({ invoice_id: inv.id, amount: Math.max(0, Math.min(left, ptcCents(inv.owing))) / 100 });
    ptcRedrawEditor(box);
  });
  const ok = box.querySelector('.ptc-ok');
  if (ok) ok.addEventListener('click', () => {
    const { left } = ptcLeftText(d, splits);
    const client = splits.length ? ptcInvoice(splits[0].invoice_id) : null;
    if (left > 0 && !d.credit_client_id) {
      if (!client || !client.client_id) { showToast('This leaves money over and the invoice has no client to keep it for.', { error: true }); return; }
      if (!confirm(`${money(left / 100)} is left over. Keep it as credit for ${client.client_name}?`)) return;
    }
    ptcDo(ok, { action: 'ok', depositId: d.id, splits: splits.filter(s => s.amount > 0), creditClientId: left > 0 && client ? client.client_id : null },
      (r) => [r.paid && r.paid.length ? `${r.paid.join(', ')} paid` : '', r.partPaid && r.partPaid.length ? `${r.partPaid.join(', ')} part paid` : ''].filter(Boolean).join(', ') || 'Matched');
  });
  const leave = box.querySelector('.ptc-leave');
  if (leave) leave.addEventListener('click', () => ptcDo(leave, { action: 'leave', depositId: d.id }, 'Left to Xero'));
}

function ptcWire() {
  ptcEl.querySelectorAll('.ptc-dep').forEach(box => {
    const d = ptcData.deposits.find(x => x.id === box.dataset.id);
    if (!d) return;
    if (box.querySelector('.ptc-editor')) { ptcWireEditor(box, d); return; }
    const on = (cls, fn) => { const b = box.querySelector(cls); if (b) b.addEventListener('click', () => fn(b)); };
    on('.ptc-ok', (b) => ptcDo(b, { action: 'ok', depositId: d.id }, 'Matched'));
    on('.ptc-leave', (b) => ptcDo(b, { action: 'leave', depositId: d.id }, 'Left to Xero'));
    on('.ptc-post', (b) => ptcDo(b, { action: 'post', depositId: d.id }, 'Posted to Xero'));
    on('.ptc-by-hand', (b) => ptcDo(b, { action: 'xero_by_hand', depositId: d.id }, 'Marked as already in Xero'));
    on('.ptc-back', (b) => ptcDo(b, { action: 'back', depositId: d.id }, 'Back in Payments to check'));
    on('.ptc-undo', (b) => { if (confirm('Undo this match? Its payments come off the invoices and out of Xero, and the deposit comes back to be checked.')) ptcDo(b, { action: 'undo', depositId: d.id }, 'Match undone'); });
  });
  const now = document.getElementById('ptc-check-now');
  if (now) now.addEventListener('click', () => ptcDo(now, { action: 'check_now' }, (r) => !r.on ? 'Airwallex is not connected (Settings > API Keys)' : r.added ? `${r.added} new deposit${r.added === 1 ? '' : 's'}${r.matched ? `, ${r.matched} matched` : ''}` : 'Nothing new'));
}

async function ptcLoad() {
  try {
    ptcData = await ptcCall({ action: 'list' });
    ptcRender();
  } catch (err) {
    ptcEl.innerHTML = `<h2>Payments to check</h2><div class="error-box">${escapeHtml(friendlyError(err))}</div>`;
  }
}

function initPaymentsToCheck(el, { onChange } = {}) {
  ptcEl = el; ptcOnChange = onChange || null;
  ptcEl.innerHTML = '<h2>Payments to check</h2><p class="subtitle">Loading...</p>';
  return ptcLoad();
}
