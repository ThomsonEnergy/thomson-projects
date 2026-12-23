// "Invoiced in ServiceM8" on a job that came across from ServiceM8 (backlog item 120; owner, 30 Nov
// 2026: J7077 and J7031 were invoiced in ServiceM8 after they came across, so TEops showed them as
// invoiced $0 with all their hours left to invoice). TEops cannot see ServiceM8's invoices, so Admin
// or Finance types the amount here: it is kept on the job's first stage like a claim the import
// brought, invoiced to date moves up by it, and it is never sent to Xero (ServiceM8 did that).
// Ticked "It covers all the work on this job up to that date" (the default), Left to invoice counts
// every shift and costed material up to that day as billed on it.
// Loaded on demand by project.html when the Invoices tab opens; drawn above the ServiceM8 invoice
// copies. Writes only through sm8_invoiced_add and sm8_invoiced_remove (migration 20261225000000,
// which check the caller and do the whole change in one step), then draws the job again
// (loadProject, render). Needs from supabase-client.js: supabaseClient, escapeHtml, money,
// friendlyError, getMyRole, isFinanceRole, sydneyDateKey.

async function renderSm8Invoiced(project) {
  const anchor = document.getElementById('sm8-invoices-list');
  if (!anchor || !project.sm8_job_uuid || !project.job_number) return;
  if (!isFinanceRole(await getMyRole()) || !anchor.isConnected) return;
  let el = document.getElementById('sm8-invoiced-area');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sm8-invoiced-area';
    anchor.parentNode.insertBefore(el, anchor);
  }
  const added = (project.cost_centres || []).flatMap((c) => (Array.isArray(c.imported_claims) ? c.imported_claims : []))
    .filter((ic) => ic && ic.source === 'servicem8_invoice');
  const day = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-AU', { timeZone: 'UTC' }) : '');
  const today = sydneyDateKey(new Date());

  el.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin:18px 0 6px;">
      <h3 style="font-size:14px; margin:0;">Invoiced in ServiceM8</h3>
      <button type="button" class="secondary" id="sm8i-open" style="font-size:12px; padding:6px 10px;">+ Add a ServiceM8 invoice</button>
    </div>
    <p class="subtitle" style="margin:0 0 8px;">An invoice that went out from ServiceM8 after this job came across. Add it so Invoiced, Left to invoice and Profit are right. It is not sent to Xero: ServiceM8 already did that.</p>
    <div id="sm8i-form" style="display:none; margin-bottom:10px; padding:10px; background:var(--surface-2); border-radius:8px;">
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px;">
        <div><label style="margin-top:0;">Amount ex GST</label><input type="number" id="sm8i-amount" min="0" step="0.01" inputmode="decimal" /></div>
        <div><label style="margin-top:0;">Invoice date</label><input type="date" id="sm8i-date" value="${today}" max="${today}" /></div>
        <div><label style="margin-top:0;">ServiceM8 invoice number</label><input type="text" id="sm8i-number" value="${escapeHtml(project.sm8_job_number || '')}" autocomplete="off" /></div>
        <div><label style="margin-top:0;">Paid on (leave empty if not paid)</label><input type="date" id="sm8i-paid" max="${today}" /></div>
      </div>
      <label style="display:flex; align-items:center; gap:8px; margin:10px 0 0; font-weight:400;"><input type="checkbox" id="sm8i-all" style="width:auto;" checked /> It covers all the work on this job up to that date (time and materials up to then are not offered for billing again)</label>
      <div style="display:flex; gap:8px; margin-top:10px;">
        <button type="button" id="sm8i-save">Save</button>
        <button type="button" class="secondary" id="sm8i-cancel">Cancel</button>
      </div>
    </div>
    <div id="sm8i-msg"></div>
    ${added.length ? `
    <table class="responsive-stack" style="margin-bottom:8px;">
      <thead><tr><th>ServiceM8 invoice</th><th class="num">Amount ex GST</th><th>Date</th><th></th></tr></thead>
      <tbody>${added.map((ic) => `
        <tr>
          <td data-label="ServiceM8 invoice">${escapeHtml(ic.number || '')}</td>
          <td class="num" data-label="Amount ex GST">${money(Number(ic.amount) || 0)}</td>
          <td data-label="Date">${escapeHtml(day(ic.date))}${ic.paid ? ` <span class="subtitle" style="font-size:11px;">paid ${escapeHtml(day(ic.paid))}</span>` : ''}${ic.covers_to ? ' <span class="subtitle" style="font-size:11px;">covers the work up to then</span>' : ''}</td>
          <td><button type="button" class="secondary sm8i-remove" data-number="${escapeHtml(ic.number || '')}" style="font-size:12px; padding:4px 10px;">Remove</button></td>
        </tr>`).join('')}
      </tbody>
    </table>` : ''}`;

  const msg = el.querySelector('#sm8i-msg');
  const fail = (err) => { msg.innerHTML = `<div class="error-box" style="margin-top:8px;">${escapeHtml(friendlyError(err))}</div>`; };
  // draws the whole job again: the money strip, the stage's claims card and this list all follow
  const redraw = async () => {
    const refreshed = await loadProject();
    if (!refreshed) return;
    render(refreshed, true);
    document.querySelector('#job-tabs .settings-tab[data-panel="invoices"]')?.click();
  };
  const form = el.querySelector('#sm8i-form');
  el.querySelector('#sm8i-open').addEventListener('click', () => { form.style.display = 'block'; el.querySelector('#sm8i-amount').focus(); });
  el.querySelector('#sm8i-cancel').addEventListener('click', () => { form.style.display = 'none'; msg.innerHTML = ''; });

  el.querySelector('#sm8i-save').addEventListener('click', async (e) => {
    const amount = parseFloat(el.querySelector('#sm8i-amount').value);
    const date = el.querySelector('#sm8i-date').value;
    if (!(amount > 0)) return fail(new Error('Type the amount ex GST.'));
    if (!date) return fail(new Error('Pick the date the invoice went out.'));
    e.target.disabled = true;
    msg.innerHTML = '';
    const { error } = await supabaseClient.rpc('sm8_invoiced_add', {
      p_project_id: project.id, p_amount: amount, p_date: date,
      p_number: el.querySelector('#sm8i-number').value.trim() || null,
      p_paid: el.querySelector('#sm8i-paid').value || null,
      p_covers_all: el.querySelector('#sm8i-all').checked,
    });
    if (error) { e.target.disabled = false; return fail(error); }
    await redraw();
  });

  el.querySelectorAll('.sm8i-remove').forEach((btn) => btn.addEventListener('click', async () => {
    if (!confirm(`Remove ServiceM8 invoice ${btn.dataset.number} from J${project.job_number}? Invoiced comes back down by its amount.`)) return;
    btn.disabled = true;
    const { error } = await supabaseClient.rpc('sm8_invoiced_remove', { p_project_id: project.id, p_number: btn.dataset.number });
    if (error) { btn.disabled = false; return fail(error); }
    await redraw();
  }));
}
