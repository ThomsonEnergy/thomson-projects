// POST { action, ... }   (any active staff login)
//
// The Site report's helper (backlog item 151, js/site-report.js). Saves nothing: the person checks
// what comes back and the page saves the report through the site_report_save database function.
//   { action: 'sort', projectId, said }    what was said or typed, sorted into work done, parts used
//       (matched to Stock) and left to do, with up to three questions for what is missing.
//       Returns { ok, report }.
//   { action: 'listen', path }             starts speech to text (AssemblyAI) on a recording the page
//       uploaded to project-documents under site-report-audio/<own user id>/. Returns { ok, id }.
//   { action: 'heard', id, path }          polled by the page: { ok, status: 'working' } until the
//       words are ready, then { ok, status: 'done', text } and the recording is deleted.
// Keys: Settings > API Keys (anthropic, assemblyai). Sorting: _shared/site-report-sort.js.

const fetch = require('node-fetch');
const { requireActiveUser } = require('./_shared/require-active-user');
const { getIntegrationKey } = require('./_shared/get-integration-key');
const { sortSiteReport } = require('./_shared/site-report-sort');

const ASSEMBLY = 'https://api.assemblyai.com/v2';
const BUCKET = 'project-documents';
const TRADE_WORDS = ['RCBO', 'MCB', 'RCD', 'TPS', 'isolator', 'conduit', 'switchboard', 'sub board', 'inverter', 'downlight', 'GPO', 'Clipsal', 'Hager', 'Legrand', 'Sigenergy', 'Fronius', 'Victron', 'twin and earth', 'circuit breaker', 'enclosure'];
const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return json(403, { ok: false, error: 'Not signed in' });
  const { supabaseAdmin, user } = auth;

  try {
    const { action, projectId, said, path, id } = JSON.parse(event.body || '{}');

    if (action === 'sort') {
      if (!projectId) return json(400, { ok: false, error: 'projectId is required' });
      if (!String(said || '').trim()) return json(400, { ok: false, error: 'Say or type what was done first.' });
      const [{ data: project }, { data: materials }] = await Promise.all([
        supabaseAdmin.from('projects').select('id, name, job_number, client_address').eq('id', projectId).maybeSingle(),
        supabaseAdmin.from('materials').select('id, name').order('name'),
      ]);
      if (!project) return json(404, { ok: false, error: 'Job not found' });
      const job = `${project.job_number ? `J${project.job_number} ` : ''}${project.name || ''}${project.client_address ? `, ${project.client_address}` : ''}`;
      const report = await sortSiteReport(await getIntegrationKey('anthropic'), { job, said, materials: materials || [] });
      return json(200, { ok: true, report });
    }

    // A recording is only ever the caller's own, in their own folder.
    const ownPath = typeof path === 'string' && path.startsWith(`site-report-audio/${user.id}/`) && !path.includes('..');
    if (action === 'listen') {
      if (!ownPath) return json(400, { ok: false, error: 'That recording is not yours.' });
      const key = await getIntegrationKey('assemblyai');
      const { data: signed, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (error || !signed) throw new Error('Could not link to the recording');
      const res = await fetch(`${ASSEMBLY}/transcript`, {
        method: 'POST',
        headers: { authorization: key, 'content-type': 'application/json' },
        body: JSON.stringify({ audio_url: signed.signedUrl, language_code: 'en_au', punctuate: true, format_text: true, word_boost: TRADE_WORDS, boost_param: 'high' }),
      });
      const job = await res.json().catch(() => ({}));
      if (!res.ok || !job.id) throw new Error('Speech to text would not start: ' + (job.error || res.status));
      return json(200, { ok: true, id: job.id });
    }

    if (action === 'heard') {
      if (!id || !/^[\w-]+$/.test(id)) return json(400, { ok: false, error: 'id is required' });
      const key = await getIntegrationKey('assemblyai');
      const res = await fetch(`${ASSEMBLY}/transcript/${id}`, { headers: { authorization: key } });
      const data = await res.json().catch(() => ({}));
      if (data.status === 'error') {
        if (ownPath) await supabaseAdmin.storage.from(BUCKET).remove([path]).catch(() => {});
        throw new Error('Could not make out the recording. Try again, or type it.');
      }
      if (data.status !== 'completed') return json(200, { ok: true, status: 'working' });
      if (ownPath) await supabaseAdmin.storage.from(BUCKET).remove([path]).catch(() => {});
      return json(200, { ok: true, status: 'done', text: (data.text || '').trim() });
    }

    return json(400, { ok: false, error: 'Unknown action' });
  } catch (err) {
    console.error(err);
    return json(500, { ok: false, error: err.message });
  }
};
