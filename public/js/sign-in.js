// Signing in (backlog item 15): the steps login.html and join.html share. Needs supabaseClient
// (supabase-client.js). Calls record-login.js.
//
//   recordLogin(what, token)   tells the server about a sign-in try: who, from where, which browser
//                              and which Supabase session. Sent with keepalive, so it finishes after
//                              the page has moved on and never holds up the sign-in. The device id
//                              only marks this browser and never leaves TEops.
//   codeStepNeeded()           true when the person has a two-step code set up and has not typed it
//                              this session. Asks Supabase fresh when the browser's copy says no code,
//                              so a code set up on another device is still asked for.
//   verifyCode(code)           checks a 6 digit code from the person's authenticator app against
//                              each code they have set up: { ok: true }, or { error } in words a
//                              person can act on (ended: true when the sign-in itself has ended,
//                              so the page goes back to the password).

function deviceId() {
  let id = localStorage.getItem('te_device');
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
    localStorage.setItem('te_device', id);
  }
  return id;
}

function recordLogin(what, token) {
  try {
    fetch('/.netlify/functions/record-login', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ ...what, device: deviceId() }),
    }).catch((err) => console.error('Sign-in record failed:', err));
  } catch (err) {
    console.error('Sign-in record failed:', err);
  }
}

async function codeStepNeeded() {
  const { data: level } = await supabaseClient.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!level || !level.currentLevel || level.currentLevel === 'aal2') return false;
  if (level.nextLevel === 'aal2') return true;
  const { data } = await supabaseClient.auth.mfa.listFactors();
  return !!(data && data.totp && data.totp.length);
}

async function verifyCode(code) {
  const digits = String(code || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(digits)) return { error: 'Type the 6 digit code from the app on your phone.' };
  const { data, error: listError } = await supabaseClient.auth.mfa.listFactors();
  if (listError && (listError.status === 401 || listError.status === 403 || listError.name === 'AuthSessionMissingError')) {
    await supabaseClient.auth.signOut({ scope: 'local' });
    return { ended: true, error: 'This sign-in has ended. Log in again.' };
  }
  if (listError) return { error: 'TEops lost its connection for a moment. Try the code again.' };
  const factors = (data && data.totp) || [];
  if (!factors.length) return { ok: true }; // no code to check against any more (reset by Admin)
  let tooMany = false;
  for (const factor of factors) { // two set up at once (two tabs) leaves two: either works
    const { error } = await supabaseClient.auth.mfa.challengeAndVerify({ factorId: factor.id, code: digits });
    if (!error) return { ok: true };
    if (error.status === 429) tooMany = true;
  }
  if (tooMany) return { error: 'Too many tries. Wait a minute, then type the code showing now.' };
  return { error: 'That code is not right. The code changes every 30 seconds: type the one showing now.' };
}
