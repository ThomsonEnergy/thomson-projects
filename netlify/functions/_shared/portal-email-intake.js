// Network applications and CCEWs follow themselves (backlog item 116, PR 1). The portals have no
// API, but each one emails every step, and TEops already holds those emails.
//   parsePortalEmail(email)   pure: what a portal email says (network, case, status, address, NMI).
//     Essential Energy (Essential Connections), Endeavour Energy (Permission to Connect) and
//     BCNSW eCert "CCEW submitted" (also when Formbay sends it on). Anything else from those
//     senders (login codes, newsletters) is 'other'.
//   sweepPortalEmails(admin)   every run of the mailbox worker (mailbox-work-background.js): the
//     portal emails not read yet, oldest first, so the first run files the ones already held.
//     A network email finds its case's row in dnsp_records, or makes it and matches the job by
//     site address then customer name; the status follows the portal's own words; the approval
//     PDF goes to the job's Documents > Network application; the "Lodge the DNSP connection
//     application" task ticks; "needs updates" and "declined" raise a task for whoever lodged.
//     A CCEW email is matched by NMI then address and the certificate goes on the job's CCEW card.
//     No job, or more than one: never guessed, it waits on the DNSP page under "Pick the job".
//   pickPortalJob(admin, { emailId, projectId, userId })   the person's answer from that list
//     (projectId null: not one of our jobs). Called by portal-email-pick.js.
// Writes: dnsp_records, portal_email_log, project_documents, storage (project-documents),
// projects.ccew_file_path (through ccew-file.js), job_tasks, emails.attachments[].saved_to,
// activity_log, notifications (create_notification).

const { downloadAttachment } = require('./google-client');
const { mailboxById } = require('./mailboxes');
const { safeName, markAttachmentSaved } = require('./email-attachment-files');
const { fileCcew } = require('./ccew-file');
const { DNSP_TASK_START } = require('./template-job-tasks');

const FOLDER = 'Network application';
const LOOK_BACK_DAYS = 200;   // how far back the first run reads
const TASK_FRESH_DAYS = 14;   // an older "needs updates" has been dealt with: no task for it
const PER_RUN = 40;
const MAX_TRIES = 3;
const MAX_BYTES = 25 * 1024 * 1024;

// The senders worth reading. Formbay sends BCNSW's "CCEW submitted" on under its own address.
const SENDERS = ['sf.donotreply@essentialenergy.com.au', 'endeavourenergy.com.au', 'donotreply_bcnsw@customerservice.nsw.gov.au', 'noreply@formbay.com.au'];

// The portal's steps in TEops' words, and where each sits in dnsp_records.status.
const PORTAL_STATUS = {
  ready_for_payment: { label: 'Submitted, ready for payment', status: 'submitted' },
  needs_updates: { label: 'Needs updates', status: 'submitted' },
  declined: { label: 'Declined', status: 'submitted' },
  approved: { label: 'Approved', status: 'approved' },
  pending_installation: { label: 'Pending installation', status: 'approved' },
};

const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const stripHtml = (h) => clean(String(h || '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'));
const pick = (text, re) => { const m = text.match(re); return m ? clean(m[1]) : ''; };

// ---------- reading one email ----------

function parsePortalEmail(email) {
  const from = String(email.from_address || '').toLowerCase();
  const subject = clean(email.subject);
  const text = clean(email.body_text) || stripHtml(email.body_html);

  const ccew = subject.match(/CCEW submitted\s*[\u2013\u2014-]\s*(.+?)(?:\s+-\s+NMI\s+(\S+))?$/i);
  if (ccew && (from.includes('donotreply_bcnsw@') || from.includes('formbay.com.au'))) {
    const nmi = String(ccew[2] || '').replace(/\D/g, '');
    return { kind: 'ccew', siteAddress: clean(ccew[1]), nmi: nmi.length >= 10 ? nmi : '', certificate: pick(text, /\(CCEW\)\s*-\s*(\d{6,})/) };
  }

  if (from.includes('sf.donotreply@essentialenergy.com.au')) {
    const base = { kind: 'network', network: 'Essential Energy', recordKind: 'application' };
    if (/Connection Application Approved/i.test(subject)) {
      return { ...base, portalStatus: 'approved', caseNumber: pick(text, /Case Number:\s*(\d+)/i), reference: pick(text, /Project Reference:\s*(ECN-?\d+)/i),
        customerName: pick(text, /Customer Name:\s*(.+?)\s+Site Address:/i), siteAddress: pick(text, /Site Address:\s*(.+?)\s+Thank you/i), wantsFiles: true };
    }
    if (/Ready for Payment/i.test(subject)) {
      return { ...base, portalStatus: 'ready_for_payment', caseNumber: pick(text, /Case Number:\s*(\d+)/i), siteAddress: pick(text, /Site Address:\s*(.+?)\s+Your recent/i) };
    }
    if (/Requires Updates/i.test(subject)) {
      const caseNumber = pick(text, /Case Ref:\s*(\d+)/i);
      return { ...base, portalStatus: 'needs_updates', caseNumber, needsPerson: `Essential Energy wants changes to the connection application (case ${caseNumber}). Open the task in the Essential Connections portal.` };
    }
    const itc = subject.match(/^ITC\s*-\s*Pending Installation\s*(\d+)/i);
    if (itc) {
      return { ...base, recordKind: 'itc', portalStatus: 'pending_installation', caseNumber: itc[1], siteAddress: pick(text, /Intent to Connect for\s+(.+?),\s+with case reference/i) };
    }
    // a task the portal assigned: "Subject: <what> Case : <number> ... Comments: <their words>"
    if (/has assigned you the following task/i.test(text)) {
      const what = pick(text, /Subject:\s*(.+?)\s+Case\s*:/i) || subject;
      const caseNumber = pick(text, /Case\s*:\s*(\d+)/i);
      const said = pick(text, /Comments:\s*(.+?)\s+For more details/i).slice(0, 400);
      const tail = said ? ` They said: ${said}` : '';
      if (/declin/i.test(what)) return { ...base, recordKind: null, portalStatus: 'declined', caseNumber, needsPerson: `Essential Energy declined the connection application (case ${caseNumber}).${tail}` };
      if (/CCEW/i.test(what)) return { ...base, recordKind: null, caseNumber, needsPerson: `Essential Energy is waiting on the CCEW (case ${caseNumber}).${tail}` };
      if (/further information|update/i.test(what)) return { ...base, recordKind: null, portalStatus: 'needs_updates', caseNumber, needsPerson: `Essential Energy needs more information on the connection application (case ${caseNumber}).${tail}` };
      return { ...base, recordKind: null, caseNumber, needsPerson: `Essential Energy task "${what.slice(0, 80)}" (case ${caseNumber}).${tail}` };
    }
    return { kind: 'other' };
  }

  if (from.includes('endeavourenergy.com.au')) {
    const m = subject.match(/^(FN[A-Z]*\d+)\s*-\s*Thank you for your Application Submission/i);
    if (m && /Permission to Connect/i.test(text)) {
      const row = text.match(new RegExp(`${m[1]}\\s+(\\d{10,11})\\s+(.+?)\\s+Permission to Connect`, 'i'));
      return { kind: 'network', network: 'Endeavour Energy', recordKind: 'application', portalStatus: 'approved', caseNumber: m[1].toUpperCase(), reference: m[1].toUpperCase(),
        nmi: row ? row[1] : '', siteAddress: row ? clean(row[2]) : '', wantsFiles: true };
    }
    return { kind: 'other' };
  }
  return { kind: 'other' };
}

// ---------- which job ----------

// The parts of a portal's address that must all be in the job's address: the street number, the
// first real word of the street, and the postcode (or, when the portal leaves it off, the last
// word of the suburb). The same idea as sameAddress in formbay-sync.js; suburbs alone differ too often.
function addressKeys(address) {
  const words = String(address || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const at = words.findIndex(w => /^\d+[A-Z]?$/.test(w) && !/^\d{4}$/.test(w));
  if (at < 0) return null;
  const rest = words.slice(at + 1).filter(w => !/^\d+[A-Z]?$/.test(w) || /^\d{4}$/.test(w));
  const street = rest.find(w => w.length > 2 && !/^\d/.test(w) && w !== 'THE');
  const postcode = rest.find(w => /^\d{4}$/.test(w)) || '';
  const named = rest.filter(w => !/^\d/.test(w) && !['NSW', 'QLD', 'VIC', 'ACT'].includes(w));
  const suburb = named.length > 1 ? named[named.length - 1] : '';
  if (!street || !(postcode || suburb)) return null;
  return { number: words[at], street, postcode, suburb };
}
function addressFits(keys, jobAddress) {
  const a = ` ${String(jobAddress || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ')} `;
  return a.includes(` ${keys.number} `) && a.includes(` ${keys.street} `) && a.includes(` ${keys.postcode || keys.suburb} `);
}

const JOB_COLS = 'id, job_number, name, client_name, client_address, nmi';

// The jobs this email could be for: by NMI first (a CCEW), then by address; a customer name
// narrows more than one. Returns every job still standing, so one means matched.
async function findJobs(admin, parsed) {
  if (parsed.nmi) {
    const { data } = await admin.from('projects').select(JOB_COLS).not('job_number', 'is', null).like('nmi', `${parsed.nmi.slice(0, 10)}%`).limit(20); // with or without the check digit
    if (data && data.length === 1) return data;
  }
  const keys = addressKeys(parsed.siteAddress);
  if (!keys) return [];
  const { data } = await admin.from('projects').select(JOB_COLS).not('job_number', 'is', null)
    .ilike('client_address', `%${keys.street}%`).order('job_number', { ascending: false }).limit(300);
  let jobs = (data || []).filter(j => addressFits(keys, j.client_address));
  if (jobs.length > 1 && parsed.customerName) {
    const names = parsed.customerName.toUpperCase().split(/[^A-Z]+/).filter(w => w.length > 2);
    const surname = names[names.length - 1];
    const byName = surname ? jobs.filter(j => `${j.client_name || ''} ${j.name || ''}`.toUpperCase().includes(surname)) : [];
    if (byName.length) jobs = byName;
  }
  return jobs;
}
const asCandidates = (jobs) => jobs.slice(0, 6).map(j => ({ id: j.id, job_number: j.job_number, name: j.name || j.client_name || '' }));

// ---------- filing ----------

async function emailMailbox(admin, email) {
  const { data: thread } = await admin.from('email_threads').select('mailbox_id').eq('id', email.thread_id).maybeSingle();
  return thread && thread.mailbox_id ? mailboxById(admin, thread.mailbox_id) : null;
}
const pdfsOf = (email) => (email.attachments || []).filter(a => String(a.mime || '').toLowerCase() === 'application/pdf' && a.part_id != null && !/fact\s*sheet/i.test(a.name || ''));
const isFresh = (email) => Date.now() - new Date(email.sent_at).getTime() < TASK_FRESH_DAYS * 86400000;

// The approval's PDFs into the job's Documents, once per file. Returns the first document's id.
async function fileApprovalPdfs(admin, email, mailbox, projectId) {
  let first = null;
  for (const att of pdfsOf(email)) {
    const already = (att.saved_to || []).find(s => s.project_id === projectId && s.kind === 'document');
    if (already) { first = first || already.id; continue; }
    const buf = await downloadAttachment(email.gmail_message_id, att.part_id, mailbox);
    if (buf.length > MAX_BYTES) continue;
    const fileName = String(att.name || 'Network approval.pdf').slice(0, 140);
    const path = `documents/${projectId}/${Date.now()}-${safeName(fileName)}`;
    const { error: upErr } = await admin.storage.from('project-documents').upload(path, buf, { contentType: 'application/pdf' });
    if (upErr) throw upErr;
    const { data: doc, error } = await admin.from('project_documents').insert({ project_id: projectId, folder: FOLDER, file_path: path, file_name: fileName, mime_type: 'application/pdf', uploaded_by: null }).select('id').single();
    if (error) { await admin.storage.from('project-documents').remove([path]).catch(() => {}); throw error; }
    await markAttachmentSaved(admin, email.id, att.part_id, projectId, { kind: 'document', id: doc.id });
    first = first || doc.id;
  }
  return first;
}

// What a network email does on its job, once the job is known. Safe to run again.
async function applyNetworkToJob(admin, email, parsed, record) {
  const projectId = record.project_id;
  const mailbox = await emailMailbox(admin, email);
  const lodgedBy = record.lodged_by || (mailbox && mailbox.kind === 'personal' ? mailbox.owner_id : null);
  const patch = {};
  if (lodgedBy && !record.lodged_by) patch.lodged_by = lodgedBy;
  if (parsed.wantsFiles && !record.approval_document_id) {
    const docId = await fileApprovalPdfs(admin, email, mailbox, projectId);
    if (docId) patch.approval_document_id = docId;
  }
  if (Object.keys(patch).length) await admin.from('dnsp_records').update(patch).eq('id', record.id);

  // the application is with the network: the lodge task is done
  if (record.kind === 'application') {
    await admin.from('job_tasks').update({ completed: true, completed_by: lodgedBy, completed_at: new Date().toISOString() })
      .eq('project_id', projectId).like('description', `${DNSP_TASK_START}%`).eq('completed', false);
  }
  const { data: job } = await admin.from('projects').select('job_number').eq('id', projectId).maybeSingle();
  const jRef = job && job.job_number ? `J${job.job_number}: ` : '';
  const said = parsed.portalStatus ? PORTAL_STATUS[parsed.portalStatus].label : 'task from the network';
  await admin.from('activity_log').insert({ entity_type: 'project', entity_id: projectId, action: 'network_application', description: `${record.dnsp_name} case ${record.case_number}: ${said}`, changed_by: null });

  if (parsed.needsPerson && isFresh(email)) {
    await admin.from('job_tasks').insert({ project_id: projectId, description: parsed.needsPerson.slice(0, 600), assigned_to_user_id: lodgedBy, created_by: lodgedBy, task_type: 'prejob' });
    if (lodgedBy) {
      await admin.rpc('create_notification', { p_user: lodgedBy, p_kind: 'network_application', p_title: `${jRef}${record.dnsp_name} needs you`,
        p_body: parsed.needsPerson.slice(0, 300), p_link: `/inbox.html?thread=${email.thread_id}`, p_actor: null, p_dedupe: `portal:${email.id}` });
    }
  }
}

// The case's row: found by network and case number, or made. The status only moves forward in
// time, so reading an old email after a new one never winds it back.
async function upsertRecord(admin, email, parsed, projectId) {
  const { data: found } = await admin.from('dnsp_records').select('*').eq('dnsp_name', parsed.network).eq('case_number', parsed.caseNumber).maybeSingle();
  const newer = !found || !found.portal_status_at || email.sent_at >= found.portal_status_at;
  const patch = { last_email_id: email.id };
  if (parsed.portalStatus && newer) Object.assign(patch, { portal_status: parsed.portalStatus, portal_status_at: email.sent_at, status: PORTAL_STATUS[parsed.portalStatus].status });
  if (parsed.reference) patch.application_reference = parsed.reference;
  if (parsed.customerName) patch.customer_name = parsed.customerName;
  if (parsed.siteAddress) patch.site_address = parsed.siteAddress;
  if (parsed.nmi) patch.nmi = parsed.nmi;
  if (found) {
    if (!found.project_id && projectId) patch.project_id = projectId;
    const { data, error } = await admin.from('dnsp_records').update(patch).eq('id', found.id).select('*').single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await admin.from('dnsp_records').insert({ ...patch, dnsp_name: parsed.network, case_number: parsed.caseNumber, kind: parsed.recordKind || 'application',
    source: 'email', project_id: projectId || null, status: patch.status || 'submitted' }).select('*').single();
  if (error) {
    // another run made the row a moment ago: use that one
    if (/duplicate|unique/i.test(error.message)) return upsertRecord(admin, email, parsed, projectId);
    throw error;
  }
  return data;
}

// One portal email, start to finish. Returns the portal_email_log fields for it.
async function fileOne(admin, email, parsed, forcedProjectId = null) {
  if (parsed.kind === 'other') return { kind: 'other', outcome: 'ignored' };

  if (parsed.kind === 'network') {
    if (!parsed.caseNumber) return { kind: 'network', outcome: 'ignored', detail: { why: 'no case number in the email' } };
    const { data: known } = await admin.from('dnsp_records').select('project_id').eq('dnsp_name', parsed.network).eq('case_number', parsed.caseNumber).maybeSingle();
    let projectId = forcedProjectId || (known && known.project_id) || null;
    let jobs = [];
    if (!projectId) { jobs = await findJobs(admin, parsed); if (jobs.length === 1) projectId = jobs[0].id; }
    const record = await upsertRecord(admin, email, parsed, projectId);
    const detail = { network: parsed.network, case_number: parsed.caseNumber, status: parsed.portalStatus || null, address: record.site_address || parsed.siteAddress || '', customer: record.customer_name || '' };
    if (!record.project_id) return { kind: 'network', outcome: 'pick', dnsp_record_id: record.id, detail: { ...detail, candidates: asCandidates(jobs) } };
    await applyNetworkToJob(admin, email, parsed, record);
    return { kind: 'network', outcome: 'filed', project_id: record.project_id, dnsp_record_id: record.id, detail };
  }

  // a CCEW certificate
  const detail = { address: parsed.siteAddress, nmi: parsed.nmi, certificate: parsed.certificate };
  let projectId = forcedProjectId;
  if (!projectId) {
    const jobs = await findJobs(admin, parsed);
    if (jobs.length !== 1) return { kind: 'ccew', outcome: 'pick', detail: { ...detail, candidates: asCandidates(jobs) } };
    projectId = jobs[0].id;
  }
  const pdf = pdfsOf(email)[0];
  if (!pdf) return { kind: 'ccew', outcome: 'ignored', project_id: projectId, detail: { ...detail, why: 'no certificate attached' } };
  const buf = await downloadAttachment(email.gmail_message_id, pdf.part_id, await emailMailbox(admin, email));
  const path = await fileCcew(admin, projectId, `ecert-${parsed.certificate || email.id}.pdf`, buf);
  if (path) {
    await markAttachmentSaved(admin, email.id, pdf.part_id, projectId, { kind: 'ccew', id: path });
    await admin.from('activity_log').insert({ entity_type: 'project', entity_id: projectId, action: 'ccew_uploaded', description: `CCEW ${parsed.certificate || ''} filed from the BCNSW eCert email`.replace(/\s+/g, ' '), changed_by: null });
  }
  return { kind: 'ccew', outcome: 'filed', project_id: projectId, detail: { ...detail, kept_existing: !path } };
}

const EMAIL_COLS = 'id, thread_id, gmail_message_id, from_address, subject, body_text, body_html, attachments, sent_at';

async function readAndLog(admin, email, forcedProjectId = null) {
  let result;
  try { result = await fileOne(admin, email, parsePortalEmail(email), forcedProjectId); }
  catch (err) { result = { outcome: 'error', detail: { error: String(err.message || err).slice(0, 300) } }; }
  const patch = { outcome: result.outcome, updated_at: new Date().toISOString(), project_id: result.project_id || null };
  if (result.kind) patch.kind = result.kind;
  if (result.dnsp_record_id) patch.dnsp_record_id = result.dnsp_record_id;
  if (result.detail) patch.detail = result.detail;
  await admin.from('portal_email_log').update(patch).eq('email_id', email.id);
  return result;
}

// ---------- the sweep ----------

async function sweepPortalEmails(admin) {
  const out = { filed: 0, pick: 0, errors: 0 };
  const since = new Date(Date.now() - LOOK_BACK_DAYS * 86400000).toISOString();
  const { data: emails, error } = await admin.from('emails').select(EMAIL_COLS).eq('direction', 'inbound').gte('sent_at', since)
    .or(SENDERS.map(s => `from_address.ilike.%${s}%`).join(',')).order('sent_at', { ascending: true }).limit(1000);
  if (error) throw error;
  if (!emails || !emails.length) return out;
  const log = new Map();
  for (let i = 0; i < emails.length; i += 200) {
    const { data } = await admin.from('portal_email_log').select('email_id, outcome, attempts').in('email_id', emails.slice(i, i + 200).map(e => e.id));
    (data || []).forEach(r => log.set(r.email_id, r));
  }
  let done = 0;
  for (const email of emails) {
    const seen = log.get(email.id);
    if (seen && !(seen.outcome === 'error' && seen.attempts < MAX_TRIES)) continue;
    if (done >= PER_RUN) break;
    // claim it first, so two runs at once never file one email twice
    if (seen) {
      const { data: mine } = await admin.from('portal_email_log').update({ outcome: 'working', attempts: seen.attempts + 1 }).eq('email_id', email.id).eq('outcome', 'error').select('email_id');
      if (!mine || !mine.length) continue;
    } else {
      const { error: claimErr } = await admin.from('portal_email_log').insert({ email_id: email.id, kind: 'other', outcome: 'working' });
      if (claimErr) continue;
    }
    done++;
    const r = await readAndLog(admin, email);
    if (r.outcome === 'filed') out.filed++; else if (r.outcome === 'pick') out.pick++; else if (r.outcome === 'error') out.errors++;
  }
  return out;
}

// ---------- the person's answer from "Pick the job" ----------

// Every waiting email about the same thing (the same case, or the same address's certificate sent
// to two mailboxes) is answered together, oldest first.
async function pickPortalJob(admin, { emailId, projectId }) {
  const { data: row } = await admin.from('portal_email_log').select('*').eq('email_id', emailId).maybeSingle();
  if (!row || row.outcome !== 'pick') return { ok: false, error: 'That email is not waiting for a job any more.' };
  if (projectId) {
    const { data: job } = await admin.from('projects').select('id').eq('id', projectId).not('job_number', 'is', null).maybeSingle();
    if (!job) return { ok: false, error: 'That job was not found.' };
  }
  let q = admin.from('portal_email_log').select('email_id').eq('outcome', 'pick').eq('kind', row.kind);
  if (row.kind === 'network') q = q.eq('dnsp_record_id', row.dnsp_record_id);
  else if (row.detail && row.detail.address) q = q.eq('detail->>address', row.detail.address);
  else q = q.eq('email_id', emailId);
  const { data: same } = await q;
  const ids = (same || []).map(r => r.email_id);

  if (!projectId) {
    // not one of our jobs: the emails are done with, and a case row with no job goes
    await admin.from('portal_email_log').update({ outcome: 'ignored', updated_at: new Date().toISOString() }).in('email_id', ids);
    if (row.kind === 'network' && row.dnsp_record_id) await admin.from('dnsp_records').delete().eq('id', row.dnsp_record_id).is('project_id', null);
    return { ok: true, filed: 0 };
  }
  if (row.kind === 'network') {
    const { error } = await admin.from('dnsp_records').update({ project_id: projectId }).eq('id', row.dnsp_record_id).is('project_id', null);
    if (error) return { ok: false, error: error.message };
  }
  const { data: emails } = await admin.from('emails').select(EMAIL_COLS).in('id', ids).order('sent_at', { ascending: true });
  let filed = 0; let lastError = '';
  for (const email of emails || []) {
    const r = await readAndLog(admin, email, projectId);
    if (r.outcome === 'filed') filed++; else if (r.outcome === 'error') lastError = r.detail.error;
  }
  return lastError && !filed ? { ok: false, error: lastError } : { ok: true, filed };
}

module.exports = { sweepPortalEmails, pickPortalJob };
