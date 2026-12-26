// The "how to use TEops" tour (backlog item 134): seven short cards a new hire sees once, on the
// first Home page after onboarding, so nobody has to show them where clock in and the schedule are.
// Loaded by home.html once its tiles are filled. Opens by itself when profiles.tour_seen_at is empty; Skip, Done or closing it
// calls tour_done() and it never opens by itself again. "Show me around" at the foot of Home opens
// it again any time. Reads profiles (the person's own row), writes only through tour_done().
//   initAppTour()   called on load: adds the "Show me around" link and opens the tour if unseen
//   openAppTour()   opens the tour

const APP_TOUR_CARDS = [
  { icon: '&#127968;', title: 'This is Home',
    lines: ['You land here every time you open TEops.', 'My schedule shows where you are booked next.', 'The bell at the top is anything that needs you.'] },
  { icon: '&#9201;', title: 'Clock in on My Day',
    lines: ['Open My Day when you get to a job.', 'Pick the job and tap Clock in. Tap Clock out when you leave.', 'That is your timesheet, so do it every time.'] },
  { icon: '&#128197;', title: 'Check your schedule',
    lines: ['My schedule on Home shows your next bookings.', 'Schedule in the menu shows the whole week and who you are with.'] },
  { icon: '&#128247;', title: 'On the job',
    lines: ['Tap the job to see the address, what needs doing and its tasks.', 'Add photos and notes as you go, and tick tasks off when they are done.'] },
  { icon: '&#127796;', title: 'Timesheets and leave',
    lines: ['Timesheets shows your hours for the week.', 'Ask for leave there too. You are told when it is approved.'] },
  { icon: '&#128172;', title: 'Chat, and your own link',
    lines: ['Chat is how the team talks. Ask there if you are stuck.', 'My link on Home: send it to anyone who needs an electrician or solar. You earn a bonus when we win the job.', 'My review link: a happy customer scans it and reviews us on Google, and you earn a bonus for that too.'] },
  { icon: '&#128276;', title: 'Turn on notifications', bell: true,
    lines: ['Tap the bell at the top, then Turn on phone notifications, then Allow.', 'You are told about a new booking, a change to your day or a message, even when TEops is closed.', 'On an iPhone, open TEops from the icon on your home screen first.'] },
];

function openAppTour() {
  if (document.getElementById('app-tour')) return;
  let at = 0;
  const wrap = document.createElement('div');
  wrap.id = 'app-tour';
  wrap.setAttribute('role', 'dialog');
  wrap.setAttribute('aria-label', 'How to use TEops');
  wrap.style.cssText = 'position:fixed; inset:0; z-index:5000; background:rgba(0,0,0,0.55); display:flex; align-items:center; justify-content:center; padding:16px;';
  document.body.appendChild(wrap);
  const close = () => {
    wrap.remove();
    supabaseClient.rpc('tour_done').then(() => {}, () => {}); // seen either way; a failed save only means it offers itself once more
  };
  const draw = () => {
    const c = APP_TOUR_CARDS[at];
    const last = at === APP_TOUR_CARDS.length - 1;
    wrap.innerHTML = `
      <div class="card" style="max-width:420px; width:100%; margin:0; text-align:center;">
        <div style="font-size:44px; line-height:1;">${c.icon}</div>
        <h2 style="margin:10px 0 8px;">${c.title}</h2>
        ${c.lines.map((l) => `<p style="margin:0 0 8px; font-size:15px;">${l}</p>`).join('')}
        ${c.bell && document.getElementById('notif-bell') ? '<button type="button" class="secondary" id="tour-bell" style="min-height:44px; margin:4px 0;">Open notifications now</button>' : ''}
        <p class="subtitle" style="margin:10px 0; font-size:12px;">${at + 1} of ${APP_TOUR_CARDS.length}</p>
        <div style="display:flex; gap:8px; justify-content:space-between;">
          <button type="button" class="secondary" id="tour-skip" style="min-height:44px;">${at ? 'Back' : 'Skip'}</button>
          <button type="button" id="tour-next" style="min-height:44px; flex:1;">${last ? 'Done' : 'Next'}</button>
        </div>
      </div>`;
    const bell = wrap.querySelector('#tour-bell');
    if (bell) bell.onclick = () => { close(); document.getElementById('notif-bell').click(); };
    wrap.querySelector('#tour-skip').onclick = () => { if (at) { at -= 1; draw(); } else close(); };
    wrap.querySelector('#tour-next').onclick = () => { if (last) close(); else { at += 1; draw(); } };
  };
  draw();
}

async function initAppTour() {
  const box = document.querySelector('.container');
  if (box && !document.getElementById('tour-again')) {
    box.insertAdjacentHTML('beforeend', '<p style="text-align:center; margin:12px 0;"><a href="#" id="tour-again" class="link-quiet" style="font-size:13px;">Show me around TEops</a></p>');
    document.getElementById('tour-again').addEventListener('click', (e) => { e.preventDefault(); openAppTour(); });
  }
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;
  const { data, error } = await supabaseClient.from('profiles').select('tour_seen_at, onboarding_completed_at').eq('id', session.user.id).maybeSingle();
  if (error || !data) return; // never in the way of Home
  if (!data.tour_seen_at && data.onboarding_completed_at) openAppTour();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAppTour); else initAppTour();
