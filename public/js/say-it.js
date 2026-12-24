// Say it (item 201): one tap records, the next stops it and turns it into words. Used by js/task-panel.js
// and the two in js/site-report.js.
//   sayIt(btn, { onText, onError, wide })   makes btn the microphone: onText(words) once they are
//       read back, onError(message) when it could not be. While it records the button counts up; it
//       stops by itself after three minutes, and drops the recording if the button leaves the page.
//       Returns finish(): stops a recording under way; true once its words are in, false if they could not be.
//       wide: a button with room for words, so it says Stop (0:05), then Listening back...
// The recording goes in the private project-documents bucket under site-report-audio/<user>/ and is
// read back by /.netlify/functions/site-report-read (AssemblyAI), the same as the Site report.
(function () {
  if (window.sayIt) return;
  const LONGEST = 180; // seconds
  const TYPES = [['audio/mp4', 'm4a'], ['audio/webm;codecs=opus', 'webm'], ['audio/webm', 'webm'], ['audio/ogg', 'ogg']];
  const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

  async function call(session, body) {
    const res = await fetch('/.netlify/functions/site-report-read', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `Could not listen to that (${res.status}). Type it instead.`);
    return data;
  }
  async function toWords(blob, ext) {
    const { data: { session } } = await supabaseClient.auth.getSession();
    const path = `site-report-audio/${session.user.id}/${Date.now()}.${ext}`;
    const { error } = await supabaseClient.storage.from('project-documents').upload(path, blob, { contentType: blob.type });
    if (error) throw error;
    const { id } = await call(session, { action: 'listen', path });
    for (let i = 0; i < 60; i += 1) {
      await wait(2000);
      const heard = await call(session, { action: 'heard', id, path });
      if (heard.status === 'done') {
        if (!heard.text) throw new Error('Could not hear anything. Try again, or type it.');
        return heard.text;
      }
    }
    throw new Error('That took too long. Try again, or type it.');
  }

  window.sayIt = function sayIt(btn, { onText, onError, wide = false }) {
    const face = btn.innerHTML;
    let rec = null, now = Promise.resolve(true);
    const quiet = () => { clearInterval(rec.timer); rec.stream.getTracks().forEach((t) => t.stop()); btn.classList.remove('on'); };
    async function start() {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('This phone cannot record here. Use the microphone on the keyboard, or type it.');
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (err) { throw new Error('Could not use the microphone. Allow it for this app in the phone settings, or type it.'); }
      const [type, ext] = TYPES.find(([t]) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || ['', 'webm'];
      const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      rec = { stream, recorder, ext, type: type || 'audio/webm', chunks: [], from: Date.now() };
      recorder.ondataavailable = (e) => { if (rec && e.data && e.data.size) rec.chunks.push(e.data); };
      recorder.start(1000);
      btn.classList.add('on');
      const tick = () => {
        if (!btn.isConnected) { quiet(); recorder.stop(); rec = null; return; }
        const s = Math.round((Date.now() - rec.from) / 1000);
        const time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        btn.textContent = wide ? `Stop (${time})` : time;
        if (s >= LONGEST) btn.click();
      };
      tick();
      rec.timer = setInterval(tick, 1000);
    }
    async function stop() {
      const r = rec;
      await new Promise((ok) => { r.recorder.onstop = ok; try { r.recorder.stop(); } catch (err) { ok(); } });
      quiet();
      rec = null;
      btn.textContent = wide ? 'Listening back...' : '...';
      const blob = new Blob(r.chunks, { type: r.type });
      if (!blob.size) throw new Error('Nothing was recorded. Try again, or type it.');
      return toWords(blob, r.ext);
    }
    async function tap() {
      let ok = true;
      btn.disabled = true;
      try {
        if (!rec) await start();
        else { const text = await stop(); if (btn.isConnected) await onText(text); }
      } catch (err) { ok = false; onError(friendlyError(err)); }
      if (!rec) btn.innerHTML = face;
      btn.disabled = false;
      return ok;
    }
    btn.addEventListener('click', () => { if (!btn.disabled) now = tap(); });
    return async () => { if (!rec && !btn.disabled) return true; await now; if (rec) btn.click(); return now; };
  };
})();
