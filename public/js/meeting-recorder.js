// Meeting recording + AI write-up (used by meetings.html).
//
// Flow: record (or upload / paste; the microphone is asked for before a meeting is made)
// -> transcript with speakers -> AI drafts
// notes and per-job follow-up actions -> a person checks and fixes the draft
// -> Approve creates the tasks (on each job's task list) and saves the notes.
// Nothing is created from the AI's draft until Approve is pressed.
//
// Needs meetings.html's globals: me, staff, staffById, escapeHtml, modal,
// showToast, friendlyError, fmtShortDate, isoDate, addDays, todayStr and supabase-client.js.

const MAI_DB = 'te-meeting-recordings';
let mai = null; // state for the meeting currently shown

// ---------- tiny IndexedDB store so a crash or reload cannot lose a recording ----------
function maiDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(MAI_DB, 1);
    req.onupgradeneeded = () => { const s = req.result.createObjectStore('chunks', { keyPath: 'k' }); s.createIndex('meetingId', 'meetingId'); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function maiIdb(fn) {
  try { const db = await maiDb(); return await new Promise((resolve, reject) => { const tx = db.transaction('chunks', 'readwrite'); const r = fn(tx.objectStore('chunks')); tx.oncomplete = () => resolve(r && r.result); tx.onerror = tx.onabort = () => reject(tx.error); }); }
  catch (err) { return null; } // private mode etc. - recording still works, just without the safety copy
}
// The parts are filed under the meeting and the moment that recording started, so one recording never
// touches another (item 214). Parts from before that have no `rec`: together they count as one, 'old'.
const maiPutChunk = (meetingId, rec, seq, blob) => maiIdb(s => s.put({ k: `${meetingId}|${rec.startedAt}|${String(seq).padStart(6, '0')}`, meetingId, rec: rec.startedAt, seq, blob, mime: rec.mime, ms: maiElapsed(rec) }));
const maiParts = async (meetingId) => (await maiIdb(s => s.index('meetingId').getAll(meetingId))) || [];
// This meeting's recordings still waiting on this device, oldest first: [{ id, mime, blob, ms }]. One
// being recorded right now, here or in another tab, holds a lock (maiKeepFor) and is left out.
async function maiWaiting(meetingId) {
  const recs = new Map();
  (await maiParts(meetingId)).sort((a, b) => a.seq - b.seq).forEach(p => { const id = p.rec || 'old'; recs.set(id, [...(recs.get(id) || []), p]); });
  const held = navigator.locks ? (await navigator.locks.query()).held.map(l => l.name) : [];
  return [...recs].filter(([id]) => !held.includes(maiLock(meetingId, id))).map(([id, parts]) => {
    const mime = parts[0].mime || 'audio/webm';
    return { id, mime, blob: new Blob(parts.map(p => p.blob), { type: mime }), ms: parts[parts.length - 1].ms || parts.length * 5000 };
  }).sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
}
const maiLock = (meetingId, recId) => `te-recording|${meetingId}|${recId}`;
// Recordings this page itself holds (item 215): each one from when it starts to upload until the meeting has
// it, and one the device could not keep in full until it is sent. By meeting, not by screen, so leaving the
// meeting and coming back finds them: [{ meetingId, w, sending }], w as in maiProcessAudio.
let maiHeld = [];
const maiHolds = (meetingId, id) => maiHeld.find(h => h.meetingId === meetingId && h.w.id === id);
function maiLetGo(meetingId, id) { maiHeld = maiHeld.filter(h => !(h.meetingId === meetingId && h.w.id === id)); maiGuardPage(); }
// Closing or reloading the page asks first while it would lose something
let maiMicOn = null; // the recording the microphone is on for: it starts before its meeting is on screen
function maiGuardPage() {
  const only = maiMicOn || maiHeld.some(h => h.w.rec && h.w.rec.kept !== true);
  window.onbeforeunload = only ? () => 'A recording is not saved yet.' : null;
}
// Reads the waiting ones again, with the ones this page holds
async function maiFindWaiting(mine) {
  const id = mine.meeting.id, kept = await maiWaiting(id);
  mine.waiting = [...kept.filter(w => !maiHolds(id, w.id)), ...maiHeld.filter(h => h.meetingId === id).map(h => ({ ...h.w, held: true, sending: h.sending }))]
    .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
}
// A recording landed, failed or went while this meeting is on screen: shows it as it is now. Recording or
// uploading another one meanwhile is left alone, it looks again itself when it is done.
async function maiRefresh(meetingId, reload) {
  if (!mai || mai.meeting.id !== meetingId) return;
  const mine = mai;
  if (reload) await maiReload();
  await maiFindWaiting(mine);
  if (mai === mine && !mine.rec && !mine.busy) maiRender();
}
// Whether a meeting already has this waiting recording, whole (item 216): the file it points at is named after
// the moment this one started, is really there, and is the same size. Only then may this device's copy go.
async function maiHas(m, w) {
  const [folder, name] = (m.audio_path || '').split('/');
  if (w.id === 'old' || !name || folder !== m.id || !name.startsWith(`${w.id}-`)) return false;
  const { data } = await supabaseClient.storage.from('meeting-audio').list(m.id, { search: name });
  const file = (data || []).find(f => f.name === name);
  return !!(file && file.metadata && file.metadata.size === w.blob.size);
}
// A waiting one the meeting already has (the signal dropped before the app heard so): its line goes, and it is
// written up if nothing has started that yet.
async function maiSettle(mine) {
  const m = mine.meeting, w = mine.waiting.find(x => (m.audio_path || '').startsWith(`${m.id}/${x.id}-`));
  if (!w || w.sending || !await maiHas(m, w)) return;
  if ((maiHolds(m.id, w.id) || {}).sending) return; // Write it up was pressed meanwhile
  maiLetGo(m.id, w.id);
  await maiClearRecording(m.id, w.id);
  await maiFindWaiting(mine);
  if (mai !== mine || mine.rec || mine.busy) return;
  if (m.ai_status) maiRender(); else await maiStartTranscription();
}
async function maiClearRecording(meetingId, recId) {
  const parts = await maiParts(meetingId);
  await maiIdb(s => { parts.filter(p => (p.rec || 'old') === recId).forEach(p => s.delete(p.k)); });
}

// ---------- helpers ----------
const maiClock = (ms) => { const t = Math.floor((ms || 0) / 1000); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const maiElapsed = (r) => (r.paused ? r.elapsed : r.elapsed + (Date.now() - r.resumedAt));
async function maiCall(name, body) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  const res = await fetch('/.netlify/functions/' + name, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body),
  });
  if (res.status === 202) return { ok: true };
  return res.json().catch(() => ({ ok: false, noAnswer: true, error: 'Unexpected reply from the server' }));
}
function ensureMaiStyles() {
  if (document.getElementById('mai-styles')) return;
  const st = document.createElement('style');
  st.id = 'mai-styles';
  st.textContent = `
    .mai-big { font-size:34px; font-weight:700; font-variant-numeric:tabular-nums; }
    .mai-dot { display:inline-block; width:12px; height:12px; border-radius:50%; background:#e5484d; margin-right:8px; animation: mai-pulse 1.2s infinite; }
    .mai-dot.paused { animation:none; background:var(--muted); }
    @keyframes mai-pulse { 50% { opacity:.25; } }
    .mai-level { height:8px; background:var(--surface-2); border-radius:4px; overflow:hidden; margin:10px 0; }
    .mai-level > div { height:100%; width:0; background:var(--accent); transition:width .1s; }
    .mai-spin { display:inline-block; width:14px; height:14px; border:2px solid var(--border); border-top-color:var(--accent); border-radius:50%; animation: mai-rot 1s linear infinite; vertical-align:-2px; margin-right:8px; }
    @keyframes mai-rot { to { transform:rotate(360deg); } }
    .mai-sec { margin-top:20px; }
    .mai-sec h3 { margin:0 0 8px; font-size:15px; }
    .mai-spk { display:grid; grid-template-columns: 70px 1fr 220px; gap:10px; align-items:start; padding:8px 0; border-top:1px solid var(--border); }
    .mai-line { font-size:12px; color:var(--muted); margin:0 0 2px; word-break:break-word; }
    .mai-group { margin-top:12px; }
    .mai-group-title { font-weight:700; font-size:14px; margin:0 0 6px; }
    .mai-act { border:1px solid var(--border); border-radius:10px; padding:10px; margin-bottom:8px; background:var(--surface); }
    .mai-act.excluded { opacity:.5; }
    .mai-act-top { display:flex; gap:8px; align-items:center; }
    .mai-act-top input[type=checkbox] { width:20px; height:20px; flex-shrink:0; }
    .mai-act-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin-top:8px; }
    .mai-act-grid label { margin:0; font-size:11px; color:var(--muted); }
    .mai-quote { font-size:12px; color:var(--muted); margin-top:8px; font-style:italic; word-break:break-word; }
    .mai-chip { display:inline-block; font-size:11px; font-weight:600; padding:1px 8px; border-radius:20px; border:1px solid var(--border); margin-left:6px; }
    .mai-chip.low { color:var(--red); border-color:var(--red); }
    .mai-chip.medium { color:#d9a23b; border-color:#d9a23b; }
    .mai-chip.high { color:#3fb97a; border-color:#3fb97a; }
    .mai-tr { max-height:420px; overflow-y:auto; border:1px solid var(--border); border-radius:8px; padding:4px 10px; }
    .mai-u { display:grid; grid-template-columns:48px 130px 1fr; gap:8px; padding:5px 0; border-bottom:1px solid var(--border); font-size:13px; align-items:start; }
    .mai-u select { font-size:12px; padding:3px 4px; }
    .mai-u.hl { background:rgba(224,160,48,.18); }
    .mai-play { background:none; border:none; color:var(--accent); cursor:pointer; padding:0; font-size:12px; }
    @media (max-width: 700px) { .mai-spk { grid-template-columns:1fr; } .mai-act-grid { grid-template-columns:1fr; } .mai-u { grid-template-columns:44px 1fr; } .mai-u > :nth-child(3) { grid-column:1 / -1; } }
  `;
  document.head.appendChild(st);
}

// ---------- mount ----------
// opts: { getLinkedJobs(): [{id,label}], saveMeeting(): Promise<meeting>, onApproved(meeting), recording }
// recording: one already running from maiRecord() ("Record a meeting" on the list), shown straight away.
async function mountMeetingAi(el, meeting, opts) {
  ensureMaiStyles();
  if (mai && mai.poll) clearInterval(mai.poll);
  const mine = mai = { el, meeting, opts, rec: null, poll: null, analysisRequested: false, audioUrl: null, trOpen: false, trFilter: '', saveTimer: null, busy: false, waiting: [] };
  if (opts.recording) { maiShowRecording(opts.recording); return; } // a new meeting: nothing left over from before
  await maiFindWaiting(mine);
  if (mai !== mine) return; // left the meeting meanwhile
  maiRender();
  await maiSettle(mine);
}

function maiAlive() { return mai && document.body.contains(mai.el); }
function maiUnmount() {
  if (!mai) return;
  if (mai.poll) clearInterval(mai.poll);
  if (mai.rec) maiCloseMic(mai.rec);
  mai = null;
  maiGuardPage();
}
function maiIsRecording() { return !!(mai && mai.rec); }
// Asked before leaving a meeting: true when nothing is recording, or they say yes.
function maiMayLeave() {
  if (!maiIsRecording()) return true;
  return confirm(mai.rec.kept === true
    ? 'The recording stops here. It stays on this device, so you can write it up later. Leave now?'
    : 'The recording stops here, and this device cannot keep all of it. To save it, press Cancel, then Stop and write up. Leave anyway?');
}

function maiStatus() { return mai.meeting.ai_status || null; }

function maiRender() {
  if (!maiAlive()) return;
  const m = mai.meeting, el = mai.el, st = maiStatus();
  let html;
  if (mai.rec) html = maiRecordingHtml();
  else if (mai.busy) html = `<h2 style="margin-top:0;">Record and write up</h2><p><span class="mai-spin"></span>${escapeHtml(mai.busy)}</p>`;
  else if (st === 'transcribing') html = `<h2 style="margin-top:0;">Record and write up</h2><p><span class="mai-spin"></span>Transcribing the recording. A one hour meeting takes a few minutes. You can leave this page and come back, it keeps going.</p>`;
  else if (st === 'transcribed' || st === 'analyzing') html = `<h2 style="margin-top:0;">Record and write up</h2><p><span class="mai-spin"></span>${st === 'transcribed' ? 'Transcript ready. Starting the AI write-up...' : 'Reading the transcript and drafting the notes and tasks. This takes a minute or two. You can leave this page and come back.'}</p>`;
  else if (st === 'ready' && m.ai_draft) html = maiWaitingHtml() + maiReviewHtml();
  else if (st === 'approved') html = maiWaitingHtml() + maiApprovedHtml();
  else html = maiIdleHtml();
  el.innerHTML = `<div class="card" id="mai-card">${html}</div>`;
  maiBind();
  maiSyncPolling();
  if (st === 'transcribed' && !mai.analysisRequested && !mai.busy && !mai.rec) maiStartAnalysis();
}

const maiWhen = (w) => (w.id === 'old' ? 'earlier' : new Date(w.id).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Sydney' }));
// One line for each recording still waiting on this device
function maiWaitingHtml() {
  return mai.waiting.map((w, i) => {
    const long = w.ms < 60000 ? `${Math.max(1, Math.round(w.ms / 1000))} sec` : `${Math.round(w.ms / 60000)} min`;
    const lost = w.held && !(w.rec && w.rec.kept === true);
    const state = w.sending ? 'Uploading now.' : lost ? 'This device could not keep it: keep this page open until it is written up.' : 'Still on this device, not written up.';
    return `<div class="success-box mai-waiting" style="margin:0 0 8px; display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
      <span style="flex:1 1 220px;">${w.sending ? '<span class="mai-spin"></span>' : ''}Recorded ${maiWhen(w)}, about ${long}. ${state}</span>
      ${w.sending ? '' : `<button type="button" data-write-up="${i}">Write it up</button>
      <button type="button" class="secondary" data-drop="${i}" title="Hold to delete">Hold to delete</button>`}
    </div>`;
  }).join('');
}

function maiIdleHtml() {
  const m = mai.meeting;
  const jobs = mai.opts.getLinkedJobs();
  const err = m.ai_status === 'error' && m.ai_error ? `<div class="error-box" style="margin:0 0 12px;">${escapeHtml(m.ai_error)}</div>` : '';
  const hasAudio = !!m.audio_path, hasTranscript = Array.isArray(m.transcript) && m.transcript.length;
  return `
    <h2 style="margin-top:0;">Record and write up</h2>
    ${err}
    ${hasAudio && !hasTranscript && !m.ai_status ? '<div class="success-box" style="margin:0 0 12px;">The recording is saved, but it has not been written up yet. Press "Transcribe the saved recording" to start.</div>' : ''}
    <p class="subtitle" style="margin-top:0;">Record the meeting here and AI will transcribe it, write up the notes and draft the follow-up tasks (who said they would do what, and by when). You check and fix everything before anything is saved. ${jobs.length ? `It will only look at the ${jobs.length} job${jobs.length === 1 ? '' : 's'} linked above.` : '<strong>Link the jobs you will talk about above first</strong> so it can match tasks to them.'}</p>
    ${maiWaitingHtml()}
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" id="mai-record">&#9679; Record meeting</button>
      <button type="button" class="secondary" id="mai-upload-btn">Upload a recording</button>
      <button type="button" class="secondary" id="mai-paste-btn">Paste a transcript</button>
      ${hasTranscript ? `<button type="button" class="secondary" id="mai-analyse">${m.ai_status === 'error' ? 'Try the AI write-up again' : 'Run the AI write-up'}</button>` : (hasAudio ? `<button type="button" class="secondary" id="mai-retranscribe">Transcribe the saved recording${m.ai_status ? ' again' : ''}</button>` : '')}
      <input type="file" id="mai-file" accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg,.aac" style="display:none;" />
    </div>
    <p class="subtitle" style="margin:10px 0 0; font-size:12px;">Tell everyone it is being recorded. Keep this page open and the screen on while recording.</p>`;
}

function maiRecordingHtml() {
  const r = mai.rec;
  return `
    <h2 style="margin-top:0;">Recording</h2>
    <div class="mai-big"><span class="mai-dot ${r.paused ? 'paused' : ''}"></span><span id="mai-timer">${maiClock(maiElapsed(r))}</span></div>
    <div class="mai-level"><div id="mai-level"></div></div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" id="mai-pause" class="secondary">${r.paused ? 'Resume' : 'Pause'}</button>
      <button type="button" id="mai-stop">Stop and write up</button>
    </div>
    <p class="subtitle" style="margin:10px 0 0; font-size:12px;">Keep this page open and the screen on. The recording is also backed up on this device as it goes.</p>`;
}

function maiApprovedHtml() {
  const m = mai.meeting, d = m.ai_draft || {};
  return `
    <h2 style="margin-top:0;">Record and write up</h2>
    <div class="success-box" style="margin:0 0 12px;">Approved${d.approved_at ? ' on ' + new Date(d.approved_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Sydney' }) : ''}. ${d.created != null ? `${d.created} task${d.created === 1 ? '' : 's'} created, they are listed under Actions below and on each job.` : ''} The notes are saved above.</div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button type="button" class="secondary" id="mai-transcript-toggle">${mai.trOpen ? 'Hide' : 'Show'} the transcript</button>
      ${m.audio_path ? '<button type="button" class="secondary" id="mai-audio-btn">Play the recording</button>' : ''}
      <button type="button" class="secondary" id="mai-rerun">Run the AI write-up again</button>
    </div>
    <div id="mai-audio-wrap"></div>
    <div id="mai-transcript-wrap">${mai.trOpen ? maiTranscriptHtml() : ''}</div>`;
}

// ---------- polling ----------
function maiSyncPolling() {
  const st = maiStatus();
  const need = ['transcribing', 'analyzing', 'transcribed'].includes(st) && !mai.rec;
  if (need && !mai.poll) mai.poll = setInterval(maiPoll, 4000);
  if (!need && mai.poll) { clearInterval(mai.poll); mai.poll = null; }
}
const maiReload = () => maiRead(mai.meeting);
// Reads where a meeting's recording and write-up are up to. False when it could not be read.
async function maiRead(m) {
  const { data } = await supabaseClient.from('meetings').select('ai_status, ai_error, ai_draft, transcript, audio_path, audio_seconds, notes, attendee_ids, ai_updated_at').eq('id', m.id).maybeSingle();
  if (data) Object.assign(m, data);
  return !!data;
}
async function maiPoll() {
  if (!maiAlive()) { maiUnmount(); return; }
  const before = maiStatus();
  try {
    if (before === 'transcribing') {
      const r = await maiCall('transcribe-meeting', { meeting_id: mai.meeting.id, action: 'status' });
      if (r && r.ok === false && r.error) { mai.meeting.ai_status = 'error'; mai.meeting.ai_error = r.error; }
    }
    await maiReload();
  } catch (err) { return; } // transient - try again next tick
  if (!maiAlive()) return;
  // the AI write-up never picked up the job: let the person retry
  if (maiStatus() === 'transcribed' && mai.analysisRequested && Date.now() - (mai.analysisAt || 0) > 45000) {
    mai.meeting.ai_status = 'error'; mai.meeting.ai_error = 'The AI write-up did not start. Try again.';
    maiRender(); return;
  }
  // stuck analysing for a long time: let the person retry
  if (maiStatus() === 'analyzing' && mai.meeting.ai_updated_at && Date.now() - new Date(mai.meeting.ai_updated_at).getTime() > 12 * 60000) {
    mai.meeting.ai_status = 'error'; mai.meeting.ai_error = 'The AI write-up is taking too long. Try again.';
  }
  if (maiStatus() !== before) maiRender();
}
async function maiStartAnalysis() {
  mai.analysisRequested = true;
  mai.analysisAt = Date.now();
  mai.meeting.ai_status = 'analyzing';
  mai.meeting.ai_updated_at = new Date().toISOString();
  maiRender();
  const r = await maiCall('analyze-meeting-background', { meeting_id: mai.meeting.id });
  if (r && r.ok === false) { mai.meeting.ai_status = 'error'; mai.meeting.ai_error = r.error || 'Could not start the AI write-up'; maiRender(); }
}
async function maiStartTranscription() {
  const mine = mai;
  mine.busy = 'Starting the transcription...'; maiRender();
  await maiTranscribe(mine.meeting);
  mine.busy = false;
  if (mai === mine) maiRender();
}
// Hands a meeting's recording over to be written up. Works with nobody on the meeting too.
// One already on its way is joined, never started (and paid for) twice.
async function maiTranscribe(m) {
  const under = async () => await maiRead(m) && m.ai_status && m.ai_status !== 'error';
  if (await under()) return;
  const r = await maiCall('transcribe-meeting', { meeting_id: m.id, action: 'start' }).catch(err => ({ ok: false, noAnswer: true, error: friendlyError(err) }));
  if (r.ok) { m.ai_status = 'transcribing'; return; }
  if (r.noAnswer && await under()) return; // it did start, only the answer was lost
  m.ai_status = 'error'; m.ai_error = r.error || 'Could not start the transcription';
  if (r.noAnswer) return; // it may still start: only a real no is written on the meeting
  await supabaseClient.from('meetings').update({ ai_status: 'error', ai_error: m.ai_error }).eq('id', m.id);
}

// ---------- recording ----------
function maiPickMime() {
  const c = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  return (window.MediaRecorder && c.find(t => MediaRecorder.isTypeSupported(t))) || '';
}
const maiExt = (mime) => (/mp4/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm');

// Why the microphone could not be used, and what to do about it.
function maiMicHelp(err) {
  const name = (err && err.name) || '';
  if (name === 'NotSupportedError') return ['This browser cannot record', 'Try Chrome, Safari or Edge, or upload a recording to a meeting instead.'];
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return ['No microphone found', 'Plug a microphone in, or use your phone, then press Record again. You can also upload a recording to a meeting instead.'];
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return ['Allow the microphone to record', window.Capacitor
      ? 'Open the iPhone Settings app, tap TEgo and turn on Microphone, then come back and press Record again.'
      : 'Nothing was recorded, because this site may not use the microphone. On a computer, click the icon beside the web address, set Microphone to Allow, then press Record again. On an iPhone, open the Settings app, then Safari (it may be under Apps), then Microphone, and choose Allow.'];
  }
  return ['The microphone did not start', 'Another app may be using it. Close that app, then press Record again. ' + ((err && err.message) || '')];
}
function maiTell([title, text]) {
  const o = modal(`<h2 style="margin-top:0;">${escapeHtml(title)}</h2><p style="margin:0 0 14px;">${escapeHtml(text)}</p><button type="button" id="mai-tell-ok">OK</button>`);
  o.querySelector('#mai-tell-ok').addEventListener('click', () => o.remove());
  o.querySelector('#mai-tell-ok').focus();
}

// Asks for the microphone and starts recording. Throws when it cannot, with the microphone off again.
// What it hears waits in rec.chunks until maiKeepFor() says which meeting it is for.
async function maiOpenMic() {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new DOMException('', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const rec = { recorder: null, stream, mime: '', chunks: [], startedAt: Date.now(), meetingId: null, stopped: false, paused: false, elapsed: 0, resumedAt: 0, tick: null, ctx: null, wake: null };
  try {
    const mime = maiPickMime();
    const recorder = rec.recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 });
    rec.mime = recorder.mimeType || mime || 'audio/webm';
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) { rec.chunks.push(e.data); if (rec.meetingId) maiKeepPart(rec, rec.chunks.length - 1); } };
    recorder.onstop = () => { rec.stopped = true; maiFinishRecording(rec); };
    recorder.start(5000);
    rec.resumedAt = Date.now();
    maiIdb(st => st.count()).then(n => { if (rec.kept === undefined) rec.kept = n != null; }); // can this device keep it at all?
  } catch (err) { maiCloseMic(rec); throw err; }
  // level meter
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an);
    rec.ctx = ctx; rec.analyser = an;
  } catch (e) { /* meter is optional */ }
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { if (rec.closed) w.release(); else rec.wake = w; }, () => {}); } catch (e) { /* optional */ }
  maiMicOn = rec;
  maiGuardPage();
  rec.tick = setInterval(() => {
    const t = document.getElementById('mai-timer'); if (t) t.textContent = maiClock(maiElapsed(rec));
    const lv = document.getElementById('mai-level');
    if (lv && rec.analyser) { const a = new Uint8Array(rec.analyser.fftSize); rec.analyser.getByteTimeDomainData(a); let peak = 0; a.forEach(v => { peak = Math.max(peak, Math.abs(v - 128)); }); lv.style.width = Math.min(100, peak * 1.6) + '%'; }
  }, 200);
  return rec;
}
// Turns the microphone off and lets go of everything the recording held. Safe to call twice.
function maiCloseMic(rec) {
  if (rec.closed) return;
  rec.closed = true;
  clearInterval(rec.tick);
  if (rec.unlock) rec.unlock();
  if (maiMicOn === rec) maiMicOn = null;
  maiGuardPage();
  try { if (rec.recorder && rec.recorder.state !== 'inactive') rec.recorder.stop(); } catch (e) {}
  try { rec.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
  try { if (rec.ctx) rec.ctx.close(); } catch (e) {}
  try { if (rec.wake) rec.wake.release(); } catch (e) {}
}
// The recording belongs to this meeting from here: what was heard so far goes to the safety copy too.
function maiKeepFor(rec, meetingId) {
  rec.meetingId = meetingId;
  // held until the microphone is off, so another tab does not offer it while it is still going (maiWaiting)
  if (navigator.locks) navigator.locks.request(maiLock(meetingId, rec.startedAt), () => new Promise(done => { rec.unlock = done; if (rec.closed) done(); })).catch(() => {});
  rec.chunks.forEach((_, i) => maiKeepPart(rec, i));
}
function maiKeepPart(rec, i) {
  maiPutChunk(rec.meetingId, rec, i, rec.chunks[i]).then(k => { rec.kept = rec.kept !== false && k != null; });
}

// Every recording starts here. The microphone comes first; `save` makes (or saves) the meeting and
// gives back its id, and only runs once it is recording, so a refused microphone leaves no meeting.
// Returns the recording, or null when there is none (the person has been told why, or save gave back
// no id because they had moved on).
let maiStarting = false; // a second tap while the first is still asking does nothing
async function maiRecord(save) {
  if (maiStarting || maiIsRecording()) return null;
  maiStarting = true;
  let rec = null;
  try {
    rec = await maiOpenMic();
    const id = await save();
    if (id) { maiKeepFor(rec, id); return rec; }
    maiCloseMic(rec);
  } catch (err) {
    if (rec) maiCloseMic(rec);
    maiTell(rec ? ['The recording was stopped', 'The meeting could not be saved. ' + friendlyError(err)] : maiMicHelp(err));
  } finally { maiStarting = false; }
  return null;
}
// The Record button on a meeting that is already there.
async function maiStartRecording() {
  const here = mai;
  here.busy = 'Starting the recording...'; maiRender();
  const rec = await maiRecord(async () => { if (mai === here) await here.opts.saveMeeting(); return here.meeting.id; });
  here.busy = false;
  if (mai !== here) { if (rec) maiCloseMic(rec); return; } // left the meeting while it was starting
  if (rec) maiShowRecording(rec); else maiRender();
}
function maiShowRecording(rec) {
  mai.rec = rec;
  if (rec.stopped) maiFinishRecording(rec); // the microphone dropped out before the page was ready
  else maiRender();
}
function maiTogglePause() {
  const rec = mai.rec; if (!rec) return;
  if (rec.paused) { rec.recorder.resume(); rec.paused = false; rec.resumedAt = Date.now(); }
  else { rec.recorder.pause(); rec.elapsed += Date.now() - rec.resumedAt; rec.paused = true; }
  maiRender();
}
function maiStopRecording() {
  const rec = mai.rec; if (!rec) return;
  if (rec.elapsed + (rec.paused ? 0 : Date.now() - rec.resumedAt) < 3000 && !confirm('That is under 3 seconds. Stop anyway?')) return;
  if (rec.recorder.state !== 'inactive') rec.recorder.stop();
}
async function maiFinishRecording(rec) {
  maiCloseMic(rec);
  if (!mai || mai.rec !== rec) return; // not on its meeting: it waits on this device
  mai.rec = null;
  await maiProcessAudio({ id: rec.startedAt, mime: rec.mime, blob: new Blob(rec.chunks, { type: rec.mime }), ms: rec.elapsed + (rec.paused ? 0 : Date.now() - rec.resumedAt), rec }, maiExt(rec.mime));
}
// Uploads a recording as this meeting's one and starts the write-up; leaving meanwhile does not stop it.
// w: { blob, mime }, with an id when it is one of this device's (see maiWaiting). That one is cleared once
// the meeting has it; the others always stay.
async function maiProcessAudio(w, ext) {
  const mine = mai, m = mine.meeting, say = (words) => confirm(`${words} Tasks already made stay. Go ahead?`);
  if (w.id) { maiLetGo(m.id, w.id); maiHeld.push({ meetingId: m.id, w, sending: true }); }
  maiGuardPage();
  // unsure: no answer came back and the meeting could not be read, so the recording may be on it
  const stop = async (problem, unsure) => {
    mine.busy = false;
    const held = w.id && maiHolds(m.id, w.id);
    if (held) {
      held.sending = false;
      if ((await maiWaiting(m.id)).some(x => x.id === w.id) && (!w.rec || w.rec.kept === true)) maiLetGo(m.id, w.id); // the device has it
    }
    await maiRefresh(m.id);
    if (!problem) return;
    const next = !w.id ? (unsure ? 'It may be on the meeting already. When you have signal, open the meeting again and check before you pick the file again.' : 'Nothing on the meeting has changed. Pick the file again to try again.')
      : maiHolds(m.id, w.id) ? 'This device could not keep a copy, so keep this page open and press "Write it up" on the meeting to try again.'
        : 'Your recording is still saved on this device. Press "Write it up" on the meeting to try again.';
    alert(`${unsure ? 'The signal dropped before the app could see the recording arrive.' : `The upload failed: ${friendlyError(problem)}`}\n\n${next}`);
  };
  mine.busy = `Uploading the recording (${(w.blob.size / 1048576).toFixed(1)} MB)...`; maiRender();
  const taken = w.id ? null : new Error('This meeting already has a recording or a write-up.'); // a picked file has no line to wait on
  const look = () => supabaseClient.from('meetings').select('audio_path, transcript, ai_draft, ai_status, ai_error').eq('id', m.id).single();
  // it may have been recorded or written up on another device since this page opened
  const { data: now, error: unread } = await look();
  if (unread) return stop(unread);
  Object.assign(m, now);
  const landed = async () => {
    if (w.id) { maiLetGo(m.id, w.id); await maiClearRecording(m.id, w.id); }
    await maiFindWaiting(mine);
    if (mai === mine) { mine.analysisRequested = false; await maiStartTranscription(); return; }
    await maiTranscribe(m); // left meanwhile: written up all the same, and shown if they came back
    await maiRefresh(m.id, true);
  };
  if (w.id && await maiHas(m, w)) return landed(); // it arrived last time, only the answer was lost
  if (m.audio_path || (m.transcript || []).length || m.ai_draft) {
    if (mai !== mine) return stop(taken); // nobody here to ask: it waits
    if (!say('This meeting already has a recording or a write-up. This one takes its place, and the old one is deleted.')) return stop();
  }
  // what the meeting has as the upload starts: m can change under it, when another recording lands or on a poll
  let had = { audio_path: m.audio_path, transcript: m.transcript };
  const path = `${m.id}/${w.id ? `${w.id}-` : ''}${Date.now()}.${ext}`, files = supabaseClient.storage.from('meeting-audio');
  const { error } = await files.upload(path, w.blob, { contentType: w.mime || 'audio/mpeg' }).catch(err => ({ error: err })); // no signal throws
  if (error) return stop(error);
  const takeBack = (problem) => { files.remove([path]).then(() => {}, () => {}); return stop(problem); };
  const fresh = { audio_path: path, transcript: null, ai_draft: null, ai_status: null, ai_error: null };
  // Only onto a meeting that still has that: anything that landed during the upload is never replaced unasked
  for (;;) {
    let put = supabaseClient.from('meetings').update(fresh).eq('id', m.id);
    put = had.audio_path ? put.eq('audio_path', had.audio_path) : put.is('audio_path', null);
    if (!had.transcript) put = put.is('transcript', null);
    const { data: done, error: notOnMeeting } = await put.select('id').maybeSingle();
    if (done) break;
    const { data: newer, error: unseen } = await look();
    if (notOnMeeting) { // or it is, and only the answer was lost: look before taking the file back
      if (unseen) return stop(notOnMeeting, true);
      if (newer.audio_path === path) break;
      return takeBack(notOnMeeting);
    }
    if (unseen) return takeBack(unseen);
    if (newer.audio_path === had.audio_path && !newer.transcript === !had.transcript) return takeBack(new Error('The meeting could not be saved.'));
    Object.assign(m, newer);
    if (!mai || mai.meeting.id !== m.id || mai.rec) return takeBack(taken); // nobody free to ask: it waits
    if (!say(`Another recording or write-up landed on this meeting while this one (${w.id ? `recorded ${maiWhen(w)}` : 'the file you picked'}) was uploading. This one takes its place, and the other one is deleted.`)) return takeBack();
    had = newer;
  }
  if (had.audio_path) files.remove([had.audio_path]).then(() => {}, () => {});
  if (mai && mai.meeting.id === m.id) clearTimeout(mai.saveTimer); // an edit to the old draft must not be saved over this
  Object.assign(m, fresh);
  await landed();
}
// Write it up on a waiting one: read from the device again, as more of it may be there than when the page opened
async function maiWriteUp(i) {
  const mine = mai, id = mine.waiting[i].id;
  await maiFindWaiting(mine);
  if (mai !== mine) return;
  const w = mine.waiting.find(x => x.id === id);
  if (w) await maiProcessAudio(w, maiExt(w.mime)); else await maiRefresh(mine.meeting.id, true); // sent or deleted in another tab
}

// ---------- pasted transcript ----------
function maiParseTranscript(text) {
  const out = [];
  String(text || '').split(/\r?\n/).forEach(line => {
    const t = line.trim(); if (!t) return;
    const mm = t.match(/^(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?([A-Za-z][A-Za-z .'-]{0,38}):\s+(.+)$/);
    if (mm) out.push({ speaker: mm[1].trim(), text: mm[2].trim() });
    else if (out.length) out[out.length - 1].text += ' ' + t;
    else out.push({ speaker: 'A', text: t });
  });
  return out.map((u, i) => ({ i, speaker: u.speaker, text: u.text, start: 0, end: 0 }));
}
function maiOpenPaste() {
  const o = modal(`
    <h2 style="margin-top:0;">Paste a transcript</h2>
    <p class="subtitle" style="margin-top:0;">From another tool, or typed up. Put each person's name before what they said, like <em>Cooper: I will chase the board.</em> Lines without a name are treated as one speaker.</p>
    <textarea id="mai-paste-text" style="min-height:220px;"></textarea>
    <div style="margin-top:12px;"><button type="button" id="mai-paste-go">Use this transcript</button> <button type="button" class="secondary" id="mai-paste-cancel">Cancel</button></div>
    <div id="mai-paste-msg"></div>`);
  o.querySelector('#mai-paste-cancel').addEventListener('click', () => o.remove());
  o.querySelector('#mai-paste-go').addEventListener('click', async () => {
    const tr = maiParseTranscript(o.querySelector('#mai-paste-text').value);
    if (!tr.length) { o.querySelector('#mai-paste-msg').innerHTML = '<div class="error-box">Paste some text first.</div>'; return; }
    try { await mai.opts.saveMeeting(); } catch (err) { o.querySelector('#mai-paste-msg').innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`; return; }
    const { error } = await supabaseClient.from('meetings').update({ transcript: tr, ai_status: 'transcribed', ai_error: null, ai_draft: null }).eq('id', mai.meeting.id);
    if (error) { o.querySelector('#mai-paste-msg').innerHTML = `<div class="error-box">${escapeHtml(error.message)}</div>`; return; }
    Object.assign(mai.meeting, { transcript: tr, ai_status: 'transcribed', ai_error: null, ai_draft: null });
    mai.analysisRequested = false;
    o.remove(); maiRender();
  });
}

// ---------- review ----------
function maiDraft() { return mai.meeting.ai_draft; }
// The draft is written back from the browser, so a confidence value is only trusted
// when it is one of the three the server hands out (S40).
const MAI_CONFIDENCE = ['high', 'medium', 'low'];
const maiConf = (v, fallback) => (MAI_CONFIDENCE.includes(v) ? v : fallback);
function maiSaveDraftSoon() {
  const ind = document.getElementById('mai-saved');
  if (ind) ind.textContent = 'Saving...';
  clearTimeout(mai.saveTimer);
  mai.saveTimer = setTimeout(async () => {
    const { error } = await supabaseClient.from('meetings').update({ ai_draft: maiDraft() }).eq('id', mai.meeting.id);
    const i2 = document.getElementById('mai-saved'); if (i2) i2.textContent = error ? 'Could not save your changes: ' + error.message : 'Draft saved';
  }, 700);
}
function maiSpeakerName(label) {
  const s = (maiDraft().speakers || {})[label] || {};
  if (s.staff_id && staffById[s.staff_id]) return staffById[s.staff_id].full_name;
  return s.name || `Speaker ${label}`;
}
const maiLineSpeaker = (u) => (maiDraft().utterance_speakers || {})[u.i] || u.speaker;
const maiHasAudio = () => !!mai.meeting.audio_path;
function maiLabels() { return [...new Set((mai.meeting.transcript || []).map(u => u.speaker))]; }

function maiReviewHtml() {
  const d = maiDraft(), tr = mai.meeting.transcript || [];
  const labels = maiLabels();
  const jobs = mai.opts.getLinkedJobs();
  const sample = (label) => tr.filter(u => maiLineSpeaker(u) === label).slice(0, 2);
  const staffOpts = (sel) => `<option value="">Not set</option>` + staff.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${escapeHtml(s.full_name || 'Unnamed')}</option>`).join('');
  const playBtn = (ms) => maiHasAudio() && ms != null ? `<button type="button" class="mai-play" data-play="${ms}" title="Play from here">&#9654; ${maiClock(ms)}</button>` : '';

  const speakersHtml = labels.map(l => {
    const s = d.speakers[l] || {};
    return `<div class="mai-spk">
      <div><strong>${escapeHtml(l.length > 3 ? l : 'Speaker ' + l)}</strong><span class="mai-chip ${maiConf(s.confidence, 'low')}">${maiConf(s.confidence, 'low')}</span></div>
      <div>${sample(l).map(u => `<p class="mai-line">${playBtn(u.start)} "${escapeHtml(u.text.length > 120 ? u.text.slice(0, 120) + '...' : u.text)}"</p>`).join('') || '<p class="mai-line">(no lines)</p>'}${s.reason ? `<p class="mai-line">AI: ${escapeHtml(s.reason)}</p>` : ''}</div>
      <div><select data-spk="${escapeHtml(l)}">${staffOpts(s.staff_id)}</select>
        ${!s.staff_id ? `<input data-spkname="${escapeHtml(l)}" placeholder="Not staff? type their name" value="${escapeHtml(s.name || '')}" style="margin-top:6px;" />` : ''}</div>
    </div>`;
  }).join('');

  const groupIds = [...jobs.map(j => j.id), null];
  const actionCard = (a) => {
    const uttr = a.utterance != null ? tr.find(u => u.i === a.utterance) : null;
    return `<div class="mai-act ${a.include ? '' : 'excluded'}" data-act="${a.id}">
      <div class="mai-act-top">
        <input type="checkbox" data-f="include" ${a.include ? 'checked' : ''} title="Include this task" />
        <input data-f="description" value="${escapeHtml(a.description)}" placeholder="What needs doing" />
        <span class="mai-chip ${maiConf(a.confidence, 'high')}" title="How sure the AI was">${maiConf(a.confidence, 'high')}</span>
        <button type="button" class="secondary" data-del="${a.id}" style="padding:4px 10px; font-size:12px;" title="Remove">&times;</button>
      </div>
      <div class="mai-act-grid">
        <div><label>Job</label><select data-f="project_id"><option value="">Not a specific job</option>${jobs.map(j => `<option value="${j.id}" ${j.id === a.project_id ? 'selected' : ''}>${escapeHtml(j.label)}</option>`).join('')}</select></div>
        <div><label>Who is doing it</label><select data-f="assignee_id">${staffOpts(a.assignee_id)}</select></div>
        <div><label>Due date${a.due_text ? ` (they said "${escapeHtml(a.due_text)}")` : ''}</label><input type="date" data-f="due_date" value="${a.due_date || ''}" /></div>
      </div>
      ${a.quote ? `<div class="mai-quote">${uttr ? playBtn(uttr.start) + ' ' : ''}"${escapeHtml(a.quote)}"${uttr ? ' - ' + escapeHtml(maiSpeakerName(maiLineSpeaker(uttr))) : ''}</div>` : ''}
    </div>`;
  };
  const groupsHtml = groupIds.map(gid => {
    const rows = d.actions.filter(a => (a.project_id || null) === gid);
    const job = gid ? jobs.find(j => j.id === gid) : null;
    if (!rows.length && !gid && jobs.length) return '';
    return `<div class="mai-group"><p class="mai-group-title">${job ? escapeHtml(job.label) : 'Not tied to a job'} (${rows.length})</p>
      ${rows.map(actionCard).join('') || '<p class="subtitle" style="margin:0 0 6px;">No tasks.</p>'}
      <button type="button" class="secondary" data-add="${gid || ''}" style="font-size:12px; padding:5px 10px;">+ Add a task${job ? ' for this job' : ''}</button></div>`;
  }).join('');

  const included = d.actions.filter(a => a.include && a.description.trim()).length;
  return `
    <h2 style="margin-top:0;">Check the AI draft</h2>
    <p class="subtitle" style="margin-top:0;">Nothing has been saved yet. Fix anything the AI got wrong below, then approve. Your changes save as you go (<span id="mai-saved">Draft saved</span>).</p>
    ${maiHasAudio() ? '<audio id="mai-audio" controls preload="none" style="width:100%; margin-bottom:6px;"></audio>' : ''}

    <div class="mai-sec"><h3>1. Who is who</h3>
      <p class="subtitle" style="margin:0 0 6px;">Speakers are detected automatically and can be wrong. Pick the right person for each voice. If one person was split into two voices, choose the same person for both.</p>
      ${speakersHtml}
    </div>

    <div class="mai-sec"><h3>2. Meeting notes</h3>
      <textarea id="mai-notes" style="min-height:200px;">${escapeHtml(d.notes_text || '')}</textarea>
    </div>

    <div class="mai-sec"><h3>3. Tasks</h3>
      <p class="subtitle" style="margin:0 0 6px;">Each ticked task goes onto its job's task list for the person shown. Untick or remove anything that is not a real task.</p>
      ${groupsHtml}
    </div>

    <div class="mai-sec"><h3>Transcript</h3>
      <p class="subtitle" style="margin:0 0 6px;">If a line is attributed to the wrong person, change it here and any task it came from follows.</p>
      <button type="button" class="secondary" id="mai-transcript-toggle">${mai.trOpen ? 'Hide' : 'Show'} the transcript (${tr.length} lines)</button>
      <div id="mai-transcript-wrap">${mai.trOpen ? maiTranscriptHtml() : ''}</div>
    </div>

    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:22px; align-items:center;">
      <button type="button" id="mai-approve">Approve and create ${included} task${included === 1 ? '' : 's'}</button>
      <button type="button" class="secondary" id="mai-rerun">Run the AI write-up again</button>
    </div>
    <div id="mai-msg"></div>`;
}

function maiTranscriptHtml() {
  const tr = mai.meeting.transcript || [], d = maiDraft();
  const labels = maiLabels();
  const q = (mai.trFilter || '').toLowerCase();
  const lines = tr.filter(u => !q || u.text.toLowerCase().includes(q));
  const canEdit = d && mai.meeting.ai_status === 'ready';
  return `<input id="mai-tr-filter" placeholder="Search the transcript..." value="${escapeHtml(mai.trFilter || '')}" style="margin:8px 0;" />
    <div class="mai-tr">${lines.map(u => {
      const sp = d ? maiLineSpeaker(u) : u.speaker;
      return `<div class="mai-u" data-u="${u.i}">
        <div>${maiHasAudio() && u.end ? `<button type="button" class="mai-play" data-play="${u.start}">&#9654; ${maiClock(u.start)}</button>` : ''}</div>
        <div>${canEdit ? `<select data-uspk="${u.i}">${labels.map(l => `<option value="${escapeHtml(l)}" ${l === sp ? 'selected' : ''}>${escapeHtml(maiSpeakerName(l))}</option>`).join('')}</select>` : escapeHtml(d ? maiSpeakerName(sp) : sp)}</div>
        <div>${escapeHtml(u.text)}</div>
      </div>`;
    }).join('') || '<p class="subtitle">No lines match.</p>'}</div>`;
}

async function maiPlayAt(ms) {
  const a = document.getElementById('mai-audio');
  if (!a) { await maiShowAudio(); return maiPlayAt(ms); }
  if (!a.src) {
    const { data, error } = await supabaseClient.storage.from('meeting-audio').createSignedUrl(mai.meeting.audio_path, 3 * 3600);
    if (error) { alert('Could not load the recording: ' + error.message); return; }
    a.src = data.signedUrl;
    await new Promise(r => { a.addEventListener('loadedmetadata', r, { once: true }); a.addEventListener('error', r, { once: true }); a.load(); setTimeout(r, 4000); });
  }
  try { a.currentTime = (ms || 0) / 1000; await a.play(); } catch (e) { /* browser may refuse seeking on some recordings - it still plays */ }
}
async function maiShowAudio() {
  const wrap = document.getElementById('mai-audio-wrap'); if (!wrap || document.getElementById('mai-audio')) return;
  wrap.innerHTML = '<audio id="mai-audio" controls preload="none" style="width:100%; margin-top:10px;"></audio>';
}

// ---------- events ----------
function maiBind() {
  const el = mai.el;
  const on = (id, fn) => { const x = el.querySelector('#' + id); if (x) x.addEventListener('click', fn); };
  on('mai-record', maiStartRecording);
  on('mai-pause', maiTogglePause);
  on('mai-stop', maiStopRecording);
  on('mai-upload-btn', () => el.querySelector('#mai-file').click());
  on('mai-paste-btn', maiOpenPaste);
  el.querySelectorAll('[data-write-up]').forEach(b => b.addEventListener('click', () => { b.disabled = true; maiWriteUp(b.dataset.writeUp); }));
  const drops = el.querySelectorAll('[data-drop]');
  if (drops.length) loadJsOnce('/js/hold-confirm.js?v=1', () => typeof holdToConfirm === 'function').then(() => drops.forEach(b => holdToConfirm(b, async () => {
    const mine = mai;
    const { id } = mine.waiting[b.dataset.drop];
    maiLetGo(mine.meeting.id, id);
    await maiClearRecording(mine.meeting.id, id);
    await maiFindWaiting(mine);
    if (mai === mine) maiRender();
  })));
  on('mai-analyse', () => { mai.analysisRequested = false; maiStartAnalysis(); });
  on('mai-retranscribe', maiStartTranscription);
  on('mai-audio-btn', maiShowAudio);
  on('mai-rerun', () => { if (confirm('Run the AI write-up again? This replaces the current draft (including any changes you made to it). Tasks already created are not touched.')) maiStartAnalysis(); });
  on('mai-approve', maiApprove);
  on('mai-transcript-toggle', () => { mai.trOpen = !mai.trOpen; maiRender(); });
  const file = el.querySelector('#mai-file');
  if (file) file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    const mine = mai;
    try { await mine.opts.saveMeeting(); } catch (err) { alert(err.message); return; }
    if (mai !== mine) return; // left the meeting: it must not land on another
    await maiProcessAudio({ blob: f, mime: f.type }, (f.name.split('.').pop() || 'm4a').toLowerCase());
  });

  const card = el.querySelector('#mai-card');
  if (!card) return;
  card.addEventListener('click', (e) => {
    const p = e.target.closest('[data-play]'); if (p) { maiPlayAt(Number(p.dataset.play)); return; }
    const del = e.target.closest('[data-del]');
    if (del) { const d = maiDraft(); d.actions = d.actions.filter(a => a.id !== del.dataset.del); maiSaveDraftSoon(); maiRerenderReview(); return; }
    const add = e.target.closest('[data-add]');
    if (add) {
      const d = maiDraft();
      d.actions.push({ id: 'm' + Date.now().toString(36), include: true, description: '', project_id: add.dataset.add || null, assignee_speaker: null, assignee_id: null, due_date: null, due_text: null, utterance: null, quote: '', confidence: 'high' });
      maiSaveDraftSoon(); maiRerenderReview();
      const inputs = card.querySelectorAll('[data-act] input[data-f="description"]'); if (inputs.length) inputs[inputs.length - 1].focus();
    }
  });
  card.addEventListener('input', (e) => {
    const t = e.target, d = maiDraft(); if (!d) return;
    if (t.id === 'mai-notes') { d.notes_text = t.value; maiSaveDraftSoon(); }
    else if (t.id === 'mai-tr-filter') { mai.trFilter = t.value; const w = card.querySelector('#mai-transcript-wrap'); const pos = t.selectionStart; w.innerHTML = maiTranscriptHtml(); const n = w.querySelector('#mai-tr-filter'); n.focus(); n.setSelectionRange(pos, pos); }
    else if (t.dataset.spkname) { d.speakers[t.dataset.spkname].name = t.value.trim() || null; maiSaveDraftSoon(); }
    else if (t.dataset.f === 'description') { const a = d.actions.find(x => x.id === t.closest('[data-act]').dataset.act); if (a) { a.description = t.value; maiSaveDraftSoon(); } }
  });
  card.addEventListener('change', (e) => {
    const t = e.target, d = maiDraft(); if (!d) return;
    if (t.dataset.spk) {
      const label = t.dataset.spk;
      d.speakers[label].staff_id = t.value || null;
      if (t.value) d.speakers[label].name = staffById[t.value] ? staffById[t.value].full_name : null;
      // tasks that follow this voice follow the change
      d.actions.forEach(a => { if (a.assignee_speaker === label) a.assignee_id = t.value || null; });
      maiSaveDraftSoon(); maiRerenderReview();
    } else if (t.dataset.uspk != null && t.dataset.uspk !== '') {
      const i = Number(t.dataset.uspk), u = (mai.meeting.transcript || []).find(x => x.i === i); if (!u) return;
      const old = maiLineSpeaker(u);
      d.utterance_speakers = d.utterance_speakers || {};
      if (t.value === u.speaker) delete d.utterance_speakers[i]; else d.utterance_speakers[i] = t.value;
      // a task backed by this line moves to whoever really said it
      d.actions.forEach(a => {
        if (a.utterance === i && a.assignee_speaker === old && !a.assignee_manual) {
          a.assignee_speaker = t.value;
          const sid = (d.speakers[t.value] || {}).staff_id; a.assignee_id = sid || null;
        }
      });
      maiSaveDraftSoon(); maiRerenderReview();
    } else if (t.dataset.f) {
      const a = d.actions.find(x => x.id === t.closest('[data-act]').dataset.act); if (!a) return;
      if (t.dataset.f === 'include') a.include = t.checked;
      else if (t.dataset.f === 'project_id') a.project_id = t.value || null;
      else if (t.dataset.f === 'assignee_id') { a.assignee_id = t.value || null; a.assignee_speaker = null; a.assignee_manual = true; }
      else if (t.dataset.f === 'due_date') a.due_date = t.value || null;
      maiSaveDraftSoon(); maiRerenderReview();
    }
  });
}
// re-render the review without losing scroll position
function maiRerenderReview() {
  const y = window.scrollY;
  maiRender();
  window.scrollTo(0, y);
}

// ---------- approve ----------
async function maiApprove() {
  const d = maiDraft(), m = mai.meeting;
  const chosen = d.actions.filter(a => a.include && a.description.trim());
  const unassigned = chosen.filter(a => !a.assignee_id).length;
  const msg = document.getElementById('mai-msg');
  if (!chosen.length && !confirm('There are no tasks ticked. Save just the notes?')) return;
  if (unassigned && !confirm(`${unassigned} task${unassigned === 1 ? ' has' : 's have'} nobody assigned, so ${unassigned === 1 ? 'it' : 'they'} will go on the list for anyone to pick up. Continue?`)) return;
  const btn = document.getElementById('mai-approve'); btn.disabled = true; btn.textContent = 'Saving...';
  try {
    const dateLabel = new Date(m.meeting_date + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
    const rows = chosen.map(a => ({
      project_id: a.project_id || null, description: a.description.trim(), assigned_to_user_id: a.assignee_id || null, due_date: a.due_date || null,
      meeting_id: m.id, task_type: 'prejob', created_by: me,
      notes: `From the meeting "${m.title}" (${dateLabel})${a.quote ? ': "' + a.quote + '"' : ''}`,
    }));
    if (rows.length) { const { error } = await supabaseClient.from('job_tasks').insert(rows); if (error) throw error; }
    const byJob = {}; chosen.forEach(a => { if (a.project_id) byJob[a.project_id] = (byJob[a.project_id] || 0) + 1; });
    for (const [pid, n] of Object.entries(byJob)) await logActivity('project', pid, 'task_added', `${n} task${n === 1 ? '' : 's'} added from the meeting "${m.title}"`);
    const notes = [m.notes && m.notes.trim(), (d.notes_text || '').trim()].filter(Boolean).join('\n\n');
    const attendees = [...new Set([...(m.attendee_ids || []), ...Object.values(d.speakers).map(s => s.staff_id).filter(Boolean)])];
    const finalDraft = { ...d, approved_at: new Date().toISOString(), approved_by: me, created: rows.length };
    const { error: upErr } = await supabaseClient.from('meetings').update({ notes, attendee_ids: attendees, ai_status: 'approved', ai_draft: finalDraft }).eq('id', m.id);
    if (upErr) throw upErr;
    Object.assign(m, { notes, attendee_ids: attendees, ai_status: 'approved', ai_draft: finalDraft });
    if (mai.opts.onApproved) mai.opts.onApproved(m);
    maiRender();
    showToast(`Saved. ${rows.length} task${rows.length === 1 ? '' : 's'} created.`);
  } catch (err) {
    btn.disabled = false; btn.textContent = 'Approve';
    if (msg) msg.innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`;
  }
}
