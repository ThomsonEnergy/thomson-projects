// Variations signed by the client (backlog item 147, docs/spec "Variations"): the signing part of each
// card on the job page's Variations tab. Two kinds:
//  - Quoted price (fixed): the office prices it; anyone on the job can then hand their phone or tablet
//    to the client to sign it there ("Sign on this device"), or the office emails it.
//  - Schedule of rates (do and charge): charged for the time and materials it takes. The office can add
//    an estimate (the client reads it as a guide); anyone on the job gets it signed on their device, or
//    the office emails it. Signing never changes what it bills; an unsigned one shows "Not signed".
// "Sign on this device" calls variation-sign.js (on_site), then opens the client's own variation page
// (quote.html?variation=...&onsite=1&job=...), which signs through accept-variation.js and offers
// "Back to the job". Loaded by project.html; needs supabase-client.js (escapeHtml, money, friendlyError,
// showToast, supabaseClient).
(function () {
  const BIG = 'min-height:44px; font-size:14px; padding:10px 14px;'; // finger sized on a phone
  const SMALL = 'font-size:12px; padding:5px 10px;';
  const day = (d) => new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const total = (r) => (r.fixed_lines || []).reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const isOpen = (r) => !['approved', 'declined'].includes(r.approval_status) && r.status === 'to_bill';

  // Who signed and how, or why not yet. A schedule of rates one that is not signed says so in red.
  function signedLine(r) {
    if (r.variation_type === 'fixed') return ''; // the card's own approval lines say how a quoted one was approved
    if (r.approval_status === 'approved') return `<p class="subtitle" style="margin:8px 0 0; font-size:12px;">Signed by ${escapeHtml(r.signed_by_name || 'the client')}${r.on_site_by ? ' on site' : ''} on ${day(r.approved_at)}. Charged at the schedule of rates for what it takes.</p>`;
    if (r.approval_status === 'declined') return `<p class="subtitle" style="margin:8px 0 0; font-size:12px; color:var(--red);">Declined by the client${r.decline_reason ? ': ' + escapeHtml(r.decline_reason) : ''}.</p>`;
    if (r.approval_status === 'sent') return `<p class="subtitle" style="margin:8px 0 0; font-size:12px; color:var(--red);">Not signed yet: ${r.on_site_by ? 'opened for signing on site' : 'sent, waiting for the client'}.</p>`;
    return `<p class="subtitle" style="margin:8px 0 0; font-size:12px; color:var(--red);">Not signed by the client yet.</p>`;
  }

  // The signing part of a card: what was signed, the estimate (pricing roles see dollars), the buttons.
  function variationSignHtml(r, pricingVisible) {
    const fixed = r.variation_type === 'fixed';
    const open = isOpen(r);
    const est = !fixed && (r.fixed_lines || []).length;
    const canSign = open && (!fixed || (r.fixed_lines || []).length);
    return `
      ${est && pricingVisible ? `<p style="margin:8px 0 0; font-size:13px;"><strong>Estimate:</strong> ${money(total(r))} ex GST <span class="subtitle">(a guide for the client, billing uses what is logged)</span></p>` : ''}
      ${signedLine(r)}
      ${canSign || (!fixed && pricingVisible && (open || r.pdf_path)) ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;">
        ${canSign ? `<button type="button" class="var-sign-here" data-id="${r.id}" style="${BIG}">Sign on this device</button>` : ''}
        ${!fixed && pricingVisible && open ? `<button type="button" class="secondary var-sor-estimate" data-id="${r.id}" style="${SMALL}">${est ? 'Edit estimate' : '+ Estimate'}</button>
          <button type="button" class="secondary var-sor-email" data-id="${r.id}" style="${SMALL}">${r.approval_status === 'sent' && !r.on_site_by ? 'Resend to sign...' : 'Email to sign...'}</button>` : ''}
        ${!fixed && pricingVisible && r.pdf_path ? `<button type="button" class="secondary var-fixed-pdf" data-id="${r.id}" style="${SMALL}">View PDF</button>` : ''}
      </div>` : ''}`;
  }

  // Opens the client's own variation page on this device, ready to sign.
  async function signOnThisDevice(project, entryId, btn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Opening...';
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const res = await fetch('/.netlify/functions/variation-sign', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ entryId, mode: 'on_site' }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) throw new Error(d.error || 'Could not open it for signing');
      location.href = `/quote.html?variation=${encodeURIComponent(d.token)}&onsite=1&job=${encodeURIComponent(project.id)}`;
    } catch (err) {
      showToast(friendlyError(err), { error: true });
      btn.disabled = false; btn.textContent = label;
    }
  }

  // Puts a schedule of rates one up for signing by email (its page and PDF exist from then on).
  async function prepareForEmail(entryId) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const res = await fetch('/.netlify/functions/variation-sign', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ entryId, mode: 'email' }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.ok) throw new Error(d.error || 'Could not get it ready to email');
  }

  // opts: { project, rowById, reload, openEditor(project, row, onSaved, opts), sendEmail(project, row, onDone, btn) }
  function wireVariationSign(listEl, opts) {
    listEl.querySelectorAll('.var-sign-here').forEach(btn => btn.addEventListener('click', () => signOnThisDevice(opts.project, btn.dataset.id, btn)));
    listEl.querySelectorAll('.var-sor-estimate').forEach(btn => btn.addEventListener('click', () => opts.openEditor(opts.project, opts.rowById(btn.dataset.id), opts.reload, { estimate: true })));
    listEl.querySelectorAll('.var-sor-email').forEach(btn => btn.addEventListener('click', async () => {
      try { await prepareForEmail(btn.dataset.id); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
      opts.sendEmail(opts.project, { ...opts.rowById(btn.dataset.id), approval_status: 'draft' }, opts.reload, btn);
    }));
  }

  window.variationSignHtml = variationSignHtml;
  window.wireVariationSign = wireVariationSign;
})();
