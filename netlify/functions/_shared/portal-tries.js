// The limits on the client portal's login (portal-login.js): how many passwords may be tried and how
// many codes asked for.
//
//   countTry(admin, { kind, email, ip, row }) -> { id, over }
//     kind: 'password' or 'code'. row: the rest of the portal_logins row. over: null, or 'email' or
//     'address' for the limit it broke. A try is written down first and counted after, so tries sent
//     at the same moment cannot slip past a limit together. Someone already at a limit is refused
//     before anything is written, so their tries never crowd out anyone else's.
//   forgetTry(admin, id)            a right password: it does not count
//   gotIn(admin, { email, ip })     a login that worked: clears this network's wrong tries for the
//                                   email (a stranger's elsewhere stay used up) and remembers the
//                                   network as one this person uses
//
// "person" (an hour) and "personDay" are one email from one network (_shared/client-ip.js networkOf).
// "hour" and "day" are the email from everywhere: they stop someone guessing from many places at
// once. No one network can use up more than its own share of them, and they do not apply on a network
// the person has logged in from in the last 90 days, so strangers cannot shut a client out of their
// usual place.
// Rows in portal_logins: a code has code_hash; a wrong password has none and attempts 1 (0 once a
// login from there clears it); a login that worked has none and attempts -1. ops-digest.js clears
// them (30 days, a login that worked 90).

const HOUR = 60 * 60 * 1000;
const LIMITS = {
  password: { person: 5, personDay: 20, hour: 10, day: 60 },
  code: { person: 3, personDay: 10, hour: 10, day: 30 },
};
const PER_ADDRESS_HOUR = 20; // passwords and codes together, whatever the email

const since = (ms) => new Date(Date.now() - ms).toISOString();
const forgetTry = (admin, id) => admin.from('portal_logins').delete().eq('id', id);

async function gotIn(admin, { email, ip }) {
  if (!ip) return;
  await admin.from('portal_logins').update({ attempts: 0 }).eq('email', email).eq('ip', ip).is('code_hash', null).eq('attempts', 1);
  const now = new Date().toISOString();
  await admin.from('portal_logins').insert({ email, ip, attempts: -1, expires_at: now, used_at: now });
}

// adding: 1 when the try is not written down yet, 0 when it is among the rows
async function limitBroken(admin, { kind, email, ip }, adding) {
  const forEmail = admin.from('portal_logins').select('ip, created_at').eq('email', email).gte('created_at', since(24 * HOUR));
  const [{ data: tries, error: emailErr }, { count: byAddress, error: addressErr }, { data: known, error: knownErr }] = await Promise.all([
    kind === 'password' ? forEmail.is('code_hash', null).eq('attempts', 1) : forEmail.not('code_hash', 'is', null),
    ip ? admin.from('portal_logins').select('id', { count: 'exact', head: true }).eq('ip', ip).gte('attempts', 0).gte('created_at', since(HOUR)) : { count: 0 },
    ip ? admin.from('portal_logins').select('id').eq('email', email).eq('ip', ip).is('code_hash', null).eq('attempts', -1).limit(1) : { data: [] },
  ]);
  if (emailErr || addressErr || knownErr) throw emailErr || addressErr || knownErr;
  const max = LIMITS[kind];
  const networks = new Map([[ip, { hour: adding, day: adding }]]);
  for (const t of tries) {
    const n = networks.get(t.ip) || { hour: 0, day: 0 };
    n.day++;
    if (new Date(t.created_at).getTime() > Date.now() - HOUR) n.hour++;
    networks.set(t.ip, n);
  }
  const mine = networks.get(ip);
  if (mine.hour > max.person || mine.day > max.personDay) return 'email';
  if (byAddress + adding > PER_ADDRESS_HOUR) return 'address';
  if (known.length) return null;
  const all = [...networks.values()];
  const hour = all.reduce((sum, n) => sum + Math.min(n.hour, max.person), 0);
  const day = all.reduce((sum, n) => sum + Math.min(n.day, max.personDay), 0);
  if (hour > max.hour || day > max.day) return 'email';
  return null;
}

async function countTry(admin, { kind, email, ip, row }) {
  const full = await limitBroken(admin, { kind, email, ip }, 1);
  if (full) return { id: null, over: full };
  const { data: mine, error } = await admin.from('portal_logins').insert({ email, ip, ...row }).select('id').single();
  if (error) throw error;
  let over;
  try {
    over = await limitBroken(admin, { kind, email, ip }, 0);
  } catch (e) {
    await forgetTry(admin, mine.id);
    throw e;
  }
  if (over) await forgetTry(admin, mine.id);
  return { id: mine.id, over };
}

module.exports = { countTry, forgetTry, gotIn };
