// "Save the app" step at the start of first-time onboarding (backlog item 131), so a new hire has
// TEops on their home screen from day one. Loaded by onboarding.html. Shown on a phone or tablet
// browser only: never inside the installed app (already saved), the TEgo iPhone app, or on a laptop.
// The pictures are real iPhone screenshots (public/img/save-app-1..4.jpg); Android gets the same
// steps in words. Touches no tables: "seen" is remembered on the device.
//   saveAppStepWanted()            true when the step should be shown
//   renderSaveAppStep(el, onNext)  draws it; onNext runs on Continue

const SAVE_APP_SEEN_KEY = 'te-save-app-seen';

function saveAppStepWanted() {
  const installed = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true || !!window.Capacitor;
  let seen = false;
  try { seen = localStorage.getItem(SAVE_APP_SEEN_KEY) === '1'; } catch (e) { /* storage blocked: show it */ }
  return !installed && !seen && window.matchMedia('(pointer: coarse)').matches;
}

function renderSaveAppStep(el, onNext) {
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const shots = [
    ['In Safari, tap the lines icon in the address bar', 'left:22%; top:91.5%; width:10%; height:4.5%'],
    ['Tap Share', 'left:27%; top:45%; width:52%; height:5%'],
    ['Tap Add to Home Screen (scroll down if you cannot see it)', 'left:4%; top:86.5%; width:92%; height:6.5%'],
    ['Leave Open as Web App on, then tap Add', 'left:79%; top:8.8%; width:18%; height:5.2%'],
  ];
  const steps = iphone
    ? `<div class="sa-row">${shots.map(([caption, box], i) => `
        <figure class="sa-shot">
          <figcaption><span class="sa-num">${i + 1}</span>${caption}</figcaption>
          <div class="sa-img"><img src="/img/save-app-${i + 1}.jpg" alt="" loading="lazy" width="460" height="1000" /><span class="sa-hl" style="${box}"></span></div>
        </figure>`).join('')}</div>
       <p class="subtitle" style="margin:8px 0 0; font-size:12px;">Swipe across for all four steps. It has to be Safari: other browsers do not offer Add to Home Screen.</p>`
    : `<ol style="margin:0; padding-left:20px; line-height:1.7;">
         <li>In Chrome, tap the three dots at the top right.</li>
         <li>Tap <strong>Add to Home screen</strong> (it may say <strong>Install app</strong>).</li>
         <li>Tap <strong>Add</strong> or <strong>Install</strong>.</li>
       </ol>`;
  el.innerHTML = `
    <style>
      .sa-row { display:flex; gap:12px; overflow-x:auto; scroll-snap-type:x mandatory; padding-bottom:6px; }
      .sa-shot { flex:0 0 62%; max-width:260px; margin:0; scroll-snap-align:start; }
      .sa-shot figcaption { font-size:13px; line-height:1.35; min-height:54px; display:flex; gap:8px; align-items:flex-start; margin-bottom:6px; }
      .sa-num { flex:0 0 22px; height:22px; border-radius:50%; background:#F2A53A; color:#fff; font-weight:700; font-size:12px; display:flex; align-items:center; justify-content:center; }
      .sa-img { position:relative; border-radius:12px; overflow:hidden; border:1px solid var(--border); }
      .sa-img img { display:block; width:100%; height:auto; }
      .sa-hl { position:absolute; border:3px solid #F2A53A; border-radius:10px; }
    </style>
    <div class="card">
      <h2>Save TEops to your home screen</h2>
      <p class="subtitle" style="margin-bottom:12px;">Do this now so TEops opens like any other app. Then open the <strong>TEops</strong> icon and log in with the email and password you just set: you will come straight back here.</p>
      ${steps}
      <button type="button" id="sa-next" style="margin-top:16px; width:100%;">Continue</button>
    </div>`;
  el.querySelector('#sa-next').addEventListener('click', () => {
    try { localStorage.setItem(SAVE_APP_SEEN_KEY, '1'); } catch (e) { /* storage blocked */ }
    onNext();
  });
}
