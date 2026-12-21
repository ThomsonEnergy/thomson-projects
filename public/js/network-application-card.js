// The job's network applications (backlog item 116): one line per case with the network, the
// reference, the portal's status and the approval PDF. Nothing is typed: the rows are written by
// the mailbox worker from the network's own emails (_shared/portal-email-intake.js). No rows, no
// card. Also holds the words and the row both this card and the DNSP page (dnsp.html) show, so a
// status reads the same in both places.
// Loaded by project.html when a job's Summary is drawn: initNetworkApplicationCard(project); and
// by dnsp.html. Needs supabase-client.js: supabaseClient, escapeHtml, openSignedDocInNewTab.

const NETWORK_STATUS = {
  ready_for_payment: { label: 'Submitted, ready for payment', badge: 'amber' },
  needs_updates: { label: 'Needs updates', badge: 'red' },
  declined: { label: 'Declined', badge: 'red' },
  approved: { label: 'Approved', badge: 'approved' },
  pending_installation: { label: 'Pending installation', badge: 'approved' },
};
// rows typed before the emails were read (dnsp_records.status)
const NETWORK_OLD_STATUS = { not_started: 'Not started', submitted: 'Submitted', approved: 'Approved', energised: 'Energised' };

const NETWORK_COLS = 'id, project_id, dnsp_name, case_number, kind, application_reference, status, portal_status, portal_status_at, customer_name, site_address, created_at, last_email:emails!dnsp_records_last_email_id_fkey(thread_id), approval:project_documents!dnsp_records_approval_document_id_fkey(file_path)';

function networkStatusBadge(rec) {
  const s = NETWORK_STATUS[rec.portal_status];
  return `<span class="badge ${s ? s.badge : 'draft'}">${escapeHtml(s ? s.label : (NETWORK_OLD_STATUS[rec.status] || rec.status || ''))}</span>`;
}
// "ECN-186363, case 00573729" (an Endeavour project number is both)
function networkRef(rec) {
  const parts = [];
  if (rec.application_reference) parts.push(rec.application_reference);
  if (rec.case_number && rec.case_number !== rec.application_reference) parts.push(`${rec.kind === 'itc' ? 'intent to connect ' : 'case '}${rec.case_number}`);
  return parts.join(', ') || '-';
}
const networkWhen = (rec) => rec.portal_status_at ? new Date(rec.portal_status_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'Australia/Sydney' }) : '';
// The two links every row ends with: the approval PDF and the network's last email.
function networkLinks(rec) {
  return `${rec.approval && rec.approval.file_path ? `<a href="#" class="link-quiet network-approval-link" data-path="${escapeHtml(rec.approval.file_path)}">Approval</a>` : ''}
    ${rec.last_email && rec.last_email.thread_id ? `<a class="link-quiet" href="/inbox.html?thread=${escapeHtml(rec.last_email.thread_id)}">Email</a>` : ''}`;
}
function wireNetworkLinks(root) {
  root.querySelectorAll('.network-approval-link').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); openSignedDocInNewTab(a.dataset.path).catch((err) => alert(err.message)); }));
}

async function initNetworkApplicationCard(project) {
  const el = document.getElementById('network-application-card');
  if (!el || !project || !project.id) return;
  const { data, error } = await supabaseClient.from('dnsp_records').select(NETWORK_COLS).eq('project_id', project.id).order('portal_status_at', { ascending: false, nullsFirst: false });
  if (error || !data || !data.length) { el.innerHTML = ''; return; } // no rows, or not a role that sees them
  el.innerHTML = `
    <div class="card" style="margin:0; padding:10px 14px;">
      ${data.map((rec, i) => `
        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:6px 12px; font-size:13px;${i ? ' margin-top:6px;' : ''}">
          <strong>${i ? '' : 'Network application'}</strong>
          <span>${escapeHtml(rec.dnsp_name)}</span>
          ${networkStatusBadge(rec)}
          <span class="subtitle" style="margin:0;">${escapeHtml(networkRef(rec))}${networkWhen(rec) ? ` &middot; ${escapeHtml(networkWhen(rec))}` : ''}</span>
          <span style="margin-left:auto; display:flex; gap:12px;">${networkLinks(rec)}</span>
        </div>`).join('')}
    </div>`;
  wireNetworkLinks(el);
}
