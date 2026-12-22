// Staff sign-in records (backlog item 15), shared by record-login.js, sweep-sign-ins.js and
// reset-two-factor.js: a browser's name in plain words, a person's name, and telling the person and
// every admin about a sign-in event. Writes notifications (create_notification).

// "Chrome on Windows" from the browser's own description of itself.
function browserName(ua) {
  const s = String(ua || '');
  const os = /iPhone|iPad/.test(s) ? 'iPhone or iPad' : /Android/.test(s) ? 'Android' : /Windows/.test(s) ? 'Windows' : /Mac OS X/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : 'an unknown device';
  const browser = /Edg\//.test(s) ? 'Edge' : /Chrome\//.test(s) ? 'Chrome' : /Firefox\//.test(s) ? 'Firefox' : /Safari\//.test(s) ? 'Safari' : 'A browser';
  return `${browser} on ${os}`;
}

async function nameOf(admin, userId, fallback) {
  const { data } = await admin.from('profiles').select('full_name').eq('id', userId).maybeSingle();
  return (data && data.full_name) || fallback || 'Someone';
}

// alsoTell: the person the event is about (an admin hears it once either way).
async function tellAdmins(admin, { title, body, dedupe, alsoTell }) {
  const { data: admins } = await admin.from('profiles').select('id').eq('role', 'admin').eq('active', true);
  const ids = new Set((admins || []).map((a) => a.id));
  if (alsoTell) ids.add(alsoTell);
  await Promise.all([...ids].map((id) => admin.rpc('create_notification', {
    p_user: id, p_kind: 'security', p_title: title, p_body: body, p_link: '/logs.html', p_actor: null, p_dedupe: dedupe,
  })));
}

module.exports = { browserName, nameOf, tellAdmins };
