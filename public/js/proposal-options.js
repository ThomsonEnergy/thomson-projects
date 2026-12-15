// The options on a client's proposal (backlog item 133). A quote can carry the system we recommend
// and one or more alternatives, each a quote of its own with its own link. This file draws what
// the client sees of that on quote.html:
//
//   - "Your options": one card per option, side by side (stacked on a phone), each with its
//     battery size and battery STCs, the parts with their part numbers and whether each is on the
//     CEC approved list, the price, the rebates, what they pay, the estimated yearly saving and
//     the payback, and which one we recommend. A card opens that option's own proposal.
//   - "Which system are you accepting?" in the sign box. Nothing is ticked until the client ticks
//     it, and ticking the other system opens its proposal, so what is signed is what is on screen.
//     The ticked option's id goes to accept-quote with the signature, which checks it again.
//   - Once the reviewed advice exists (part 3): why we recommend the one we do, and the checked
//     pros and cons that apply.
//
// An alternative follows its main quote: valid until, expired and declined come from the main.
//
// Who calls it: quote.html, load(), with what get_quote_options(token) returned. Reads nothing
// and writes nothing itself (accepting is quote.html's own call to accept-quote, with the token of
// the option on screen). Needs solar-roi.js (roiPresentation, roiBatteryKwhFromLines) and
// product-sheets.js (systemKwh).

// The figures of one option, from the same payload its own proposal is drawn from, worked out the
// way quote.html works out its Investment summary and Your savings pages.
function proposalOptionSummary(payload, money) {
  const project = payload.project || {};
  const template = project.proposal_template || 'new_build';
  const centres = (payload.cost_centres || []).filter(c => !c.is_variation);
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const total = centres.reduce((s, c) => s + (Number(c.quoted_amount) || 0), 0);
  const company = payload.client_type === 'company';
  const withGst = (n) => (company ? r2(n * 1.1) : n);
  const stcExGst = Number(project.stc_total) > 0 ? Number(project.stc_total) : centres.reduce((s, c) => s + (Number(c.stc_total) || 0), 0);
  const credits = withGst(stcExGst) + withGst(Number(project.bstc_total) || 0);
  const incGst = total + r2(total * 0.10);
  const net = incGst - credits;
  const pd = project.pylon_data || {};
  const parts = Array.isArray(project.system_products) ? project.system_products.filter(p => p && typeof p === 'object') : [];
  const solarKw = template === 'battery' ? 0 : (Number(project.stc_system_kw) || Number(pd.summary && pd.summary.dc_output_kw) || 0);
  const batteryKwh = Number(project.battery_kwh) || (typeof roiBatteryKwhFromLines === 'function' ? roiBatteryKwhFromLines(centres) : 0) || 0;
  let saving = null, paybackText = null;
  if ((template === 'solar' || template === 'battery') && project.show_roi !== false && typeof roiPresentation === 'function') {
    const inputs = project.roi_inputs || {};
    const pres = roiPresentation({ reading: project.bill_reading, answers: payload.roi_answers || {}, template, newSolarKw: solarKw, batteryKwh, netCost: credits > 0 ? net : incGst, centres,
      zoneRating: Number(project.stc_zone_rating) || 1.382, siteAddress: project.client_address, siteSun: project.site_sun, money, inputs, solarPrice: inputs.solar_price, batteryPrice: inputs.battery_price,
      clientType: company ? 'company' : 'individual' });
    if (pres.headline && pres.headline.saving > 0) {
      saving = pres.headline.saving;
      paybackText = pres.headline.hasPrice ? pres.headline.paybackText || null : null;
    }
  }
  const bstcQty = Number(project.bstc_total) > 0 ? Math.round(Number(project.bstc_quantity) || 0) : 0;
  return { incGst, credits, net, solarKw, batteryKwh, usableKwh: typeof systemKwh === 'function' ? systemKwh(parts) : 0, bstcQty, parts, saving, paybackText };
}

// What the page needs to draw the options, or null when this quote has only one (an ordinary quote).
function proposalOptionsView(opts, project, money) {
  const list = opts && Array.isArray(opts.options) ? opts.options.filter(o => o && o.quote && o.quote.project) : [];
  if (list.length < 2 || !list.some(o => o.id === project.id)) return null;
  return {
    advice: opts.advice || null,
    options: list.map((o, i) => ({
      id: o.id, label: o.label || `Option ${i + 1}`, token: o.quote.project.quote_token,
      recommended: o.id === opts.recommended_id, current: o.id === project.id,
      ...proposalOptionSummary(o.quote, money),
    })),
  };
}

// An alternative shows its main quote's dates and state: the client was sent one quote, with one
// valid-until date, and declining or expiring it closes every option.
function proposalFollowMain(project, opts) {
  if (!opts || !project.alternative_of || ['approved', 'declined'].includes(project.status)) return;
  if (opts.main_valid_until) project.valid_until = opts.main_valid_until;
  if (opts.main_sent_at) project.sent_at = opts.main_sent_at;
  if (opts.main_status === 'declined') {
    project.status = 'declined';
    project.expired = !!opts.main_expired;
    project.declined_at = opts.main_declined_at || project.declined_at;
  }
}

// On an option the client did not choose: the link to the one they accepted, or ''.
function proposalAcceptedElsewhere(opts, project) {
  const list = opts && Array.isArray(opts.options) ? opts.options : [];
  const other = list.length === 1 && list[0].id !== project.id && opts.main_status === 'approved' ? list[0] : null;
  const token = other && other.quote && other.quote.project && other.quote.project.quote_token;
  return token ? `/quote.html?token=${encodeURIComponent(token)}` : '';
}

const proposalOptionHref = (o, pick) => `/quote.html?token=${encodeURIComponent(o.token)}${pick ? '&pick=1' : ''}`;

// The "Your options" page. ui: { esc, money, headHtml, slabsHtml } from quote.html.
function proposalOptionsPageHtml(view, ui) {
  const { esc, money } = ui;
  const rec = view.options.find(o => o.recommended);
  const row = (k, v, strong) => (v ? `<tr><td style="padding:6px 8px 6px 0; font-size:12.5px; color:var(--q-grey); vertical-align:top; width:42%;">${k}</td><td style="padding:6px 0; font-size:${strong ? '16px' : '13px'}; ${strong ? 'font-weight:700;' : ''} text-align:right; overflow-wrap:anywhere;">${v}</td></tr>` : '');
  // each part with its exact part number and whether it is on the CEC approved list, across the
  // card's whole width and small, so the cards stay on the page under the heading
  const partsHtml = (o) => (o.parts.length ? `<tr><td colspan="2" style="padding:6px 0; font-size:12.5px; color:var(--q-grey);">Equipment${o.parts.map(p => {
    const extra = [p.part_number ? esc(p.part_number) : '', p.cec_listed ? 'CEC listed' : ''].filter(Boolean).join(', ');
    return `<div style="color:var(--q-ink); font-size:12px; line-height:1.4; margin-top:3px; overflow-wrap:anywhere;">${esc(String(Number(p.qty) || 1))} x ${esc([p.brand, p.name].filter(Boolean).join(' '))}${extra ? ` <span style="color:var(--q-grey);">(${extra})</span>` : ''}</div>`;
  }).join('')}</td></tr>` : '');
  const card = (o) => `
    <div style="border:${o.recommended ? '2px solid var(--q-blue)' : '1px solid #c9ced8'}; border-radius:6px; padding:14px 16px; break-inside:avoid; display:flex; flex-direction:column;">
      <div style="min-height:22px;">${o.recommended ? '<span style="display:inline-block; background:var(--q-blue); color:#fff; font-size:11px; font-weight:600; letter-spacing:0.04em; text-transform:uppercase; padding:3px 8px;">We recommend</span>' : ''}</div>
      <div class="sec-title" style="margin:8px 0 8px; font-size:17px;">${esc(o.label)}</div>
      <table style="width:100%; border-collapse:collapse;"><tbody>
        ${row('Battery', o.usableKwh > 0 ? `${esc(String(o.usableKwh))} kWh usable` : (o.batteryKwh > 0 ? `${esc(String(o.batteryKwh))} kWh` : ''))}
        ${row('Battery STCs', o.bstcQty > 0 ? esc(String(o.bstcQty)) : '')}
        ${row('Solar', o.solarKw > 0 ? `${esc(String(o.solarKw))} kW` : '')}
        ${partsHtml(o)}
        ${row('Price inc GST', money(o.incGst))}
        ${row('Rebates', o.credits > 0 ? `- ${money(o.credits)}` : '')}
        ${row('You pay', money(o.net), true)}
        ${row('Estimated saving', o.saving ? `${money(o.saving)} a year` : '')}
        ${row('Payback', o.paybackText ? esc(o.paybackText) : '')}
      </tbody></table>
      <div style="margin-top:auto; padding-top:12px;">${o.current
        ? '<p class="note-line" style="margin:0;"><strong>You are viewing this option.</strong> The pages that follow are for it.</p>'
        : `<a class="q-btn" href="${esc(proposalOptionHref(o))}">View this option</a>`}</div>
    </div>`;
  const advice = view.advice;
  const brands = advice && Array.isArray(advice.points) ? [...new Set(advice.points.map(p => p.brand))] : [];
  const pointsHtml = brands.map(b => {
    const of = (side) => advice.points.filter(p => p.brand === b && p.side === side).map(p => `<li style="margin:0 0 4px;">${esc(p.point)}</li>`).join('');
    const pros = of('pro'), cons = of('con');
    return `<div style="break-inside:avoid; margin-top:12px;"><div style="font-weight:600; font-size:13.5px;">${esc(b)}</div>
      ${pros ? `<div style="font-size:12px; color:var(--q-grey); margin-top:4px;">For</div><ul style="margin:2px 0 0 18px; padding:0; font-size:13px; line-height:1.5;">${pros}</ul>` : ''}
      ${cons ? `<div style="font-size:12px; color:var(--q-grey); margin-top:6px;">Against</div><ul style="margin:2px 0 0 18px; padding:0; font-size:13px; line-height:1.5;">${cons}</ul>` : ''}</div>`;
  }).join('');
  return `
    <section class="pg">
      ${ui.slabsHtml || ''}
      ${ui.headHtml || ''}
      <div class="pg-body">
        <h1 class="pg-title">Your<br>options</h1>
        <p class="pg-lead">We have priced ${view.options.length === 2 ? 'two systems' : `${view.options.length} systems`} for you${rec ? `, and we recommend ${esc(rec.label)}` : ''}. Each has its own proposal with its scope, savings and price. You choose one when you accept.</p>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:14px; margin-top:6px;">${view.options.map(card).join('')}</div>
        ${advice && advice.why ? `<div class="sec-title" style="margin-top:24px;">Why we recommend ${rec ? esc(rec.label) : 'it'}</div><p class="pg-lead">${esc(advice.why)}</p>` : ''}
        ${pointsHtml ? `<div class="sec-title" style="margin-top:20px;">What to weigh up</div>${pointsHtml}` : ''}
      </div>
    </section>`;
}

// The choice in the sign box. Nothing is ticked unless the client came here by ticking it (?pick=1).
function proposalOptionPickHtml(view, ui) {
  const { esc, money } = ui;
  const picked = new URLSearchParams(window.location.search).get('pick') === '1';
  return `
    <div id="opt-pick" style="margin:0 0 14px; padding:12px 14px; border:1px solid #c9ced8; border-radius:6px; background:#fff; color-scheme:light;">
      <div style="font-weight:600; font-size:14px; margin-bottom:4px;">Which system are you accepting?</div>
      ${view.options.map(o => `
        <label style="display:flex; gap:10px; align-items:flex-start; padding:7px 0; cursor:pointer; font-size:14px; color:#0a0a0a;">
          <input type="radio" name="opt-pick" value="${esc(o.id)}" data-current="${o.current ? '1' : ''}" data-href="${esc(proposalOptionHref(o, true))}" ${o.current && picked ? 'checked' : ''} style="appearance:auto; -webkit-appearance:radio; accent-color:var(--q-blue); background:none; border:0; padding:0; width:18px; height:18px; min-height:0; flex:0 0 auto; margin:2px 0 0;" />
          <span><strong>${esc(o.label)}</strong>${o.recommended ? ' (we recommend this one)' : ''}<br><span style="font-size:13px; color:var(--q-grey);">You pay ${money(o.net)}${o.current ? ', the proposal on this page' : ''}</span></span>
        </label>`).join('')}
      <p class="note-line" style="margin:4px 0 0;">Choosing the other system opens its proposal, so what you sign is what you see.</p>
    </div>`;
}

// True when there is nothing to choose, or the option on screen is the one ticked.
function proposalOptionPicked() {
  const radios = [...document.querySelectorAll('input[name="opt-pick"]')];
  if (!radios.length) return true;
  const on = radios.find(r => r.checked);
  return !!on && on.dataset.current === '1';
}

// The id of the option ticked in the sign box ('' when none is, or the quote has no options).
function proposalOptionPickedId() {
  const on = document.querySelector('input[name="opt-pick"]:checked');
  return on ? on.value : '';
}

// After the page is drawn: ticking the other system opens its proposal at the sign box, and a
// client who arrived that way is taken straight back to the sign box.
function wireProposalOptions() {
  document.querySelectorAll('input[name="opt-pick"]').forEach(r => r.addEventListener('change', () => {
    if (r.checked && r.dataset.current !== '1' && r.dataset.href) window.location.href = r.dataset.href;
  }));
  const sign = document.getElementById('var-sign-section');
  if (sign && document.getElementById('opt-pick') && new URLSearchParams(window.location.search).get('pick') === '1') sign.scrollIntoView({ block: 'start' });
}
