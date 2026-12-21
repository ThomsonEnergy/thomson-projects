// Builds the HTML (and plain-text fallback) email signature appended to
// everything sent from the shared inbox. Generated from existing profile
// and company data rather than a hand-pasted blob, so a new logo or
// licence number updates every staff signature at once.
//
// Images (logo, profile photo) are plain absolute URLs, so an animated
// GIF uploaded as either one plays in Gmail and most mail apps. Outlook
// desktop shows only the first frame of a GIF - that's an Outlook
// limitation, nothing to do with how it's built here.
//
// Other photos are served through Supabase's resize endpoint at twice their
// shown size (sharp on retina screens), not the original upload: a 5.8MB
// phone photo shown as a 76px circle comes down as roughly 4-40KB.
//
// Table-based inline-styled HTML on purpose: email clients ignore most
// modern CSS.
//
// Every signature ends with a small "Privacy policy" link to the public policy
// (PRIVACY_URL in site-url.js, backlog item 157), in the HTML and the plain text.

const fetch = require('node-fetch');
const { publicBaseUrl, PRIVACY_URL } = require('./site-url');

// Every signature shows the shared sales contact details, never the sender's own.
const SIGNATURE_EMAIL = 'sales@thomsonenergy.com.au';
const SIGNATURE_PHONE = '0455 415 464';

const NAVY = '#0b0b6b';
const BADGE = '#4a6285';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function withScheme(url) {
  if (!url) return '';
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function badge(url, label) {
  if (!url) return '';
  return `<td style="padding-right:14px;"><a href="${esc(withScheme(url))}" style="text-decoration:none;"><table cellpadding="0" cellspacing="0" border="0"><tr><td width="30" height="30" align="center" valign="middle" style="width:30px; height:30px; background:${BADGE}; border-radius:15px; color:#ffffff; font:bold 13px Arial,sans-serif;">${label}</td></tr></table></a></td>`;
}

function buildSignature(person, company) {
  const mobile = person.mobile || company.phone || '';
  const licences = (company.licenses || '').split('|').map(s => s.trim()).filter(Boolean);
  const mapsUrl = company.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(company.address)}`
    : '';
  const showPhoto = person.photoUrl && person.includePhoto !== false;

  const photoCell = showPhoto
    ? `<td valign="top" style="padding-right:14px;"><img src="${esc(emailImageUrl(person.photoUrl, 152, 152, 'cover'))}" width="76" height="76" alt="${esc(person.fullName)}" style="display:block; width:76px; height:76px; border-radius:38px; object-fit:cover;" /></td>`
    : '';

  const socials = [
    badge(company.social_facebook, 'f'),
    badge(company.social_instagram, 'ig'),
    badge(company.social_linkedin, 'in'),
  ].join('');

  const html = `
<div style="font-family:Arial,Helvetica,sans-serif; color:#222222;">
  <p style="margin:24px 0 18px; font:italic 14px Arial,sans-serif; color:${NAVY};">Kind regards,</p>
  <table cellpadding="0" cellspacing="0" border="0"><tr>
    ${photoCell}
    <td valign="middle">
      <div style="font:bold 17px Arial,sans-serif; color:${NAVY};">${esc(person.fullName)}</div>
      ${person.jobTitle ? `<div style="font:14px Georgia,'Times New Roman',serif; color:#222222; margin-top:2px;">${esc(person.jobTitle)}</div>` : ''}
      ${person.credentials ? `<div style="font:11px Georgia,'Times New Roman',serif; color:#222222; margin-top:3px;">${esc(person.credentials)}</div>` : ''}
    </td>
  </tr></table>
  <table cellpadding="0" cellspacing="0" border="0" style="margin-top:20px;"><tr>
    ${company.logo_url ? `<td valign="bottom" style="padding-right:30px;"><img src="${esc(company.logo_url)}" width="240" alt="${esc(company.company_name || 'Logo')}" style="display:block; width:240px; height:auto;" /></td>` : ''}
    <td valign="bottom" style="font:12px Arial,sans-serif; color:#222222; line-height:1.5;">
      ${mobile ? `<div><b style="color:${NAVY};">Phone:</b> ${esc(mobile)}</div>` : ''}
      ${person.email ? `<div><b style="color:${NAVY};">Email:</b> <a href="mailto:${esc(person.email)}" style="color:#0b3d91;">${esc(person.email)}</a></div>` : ''}
      ${company.address ? `<div style="margin-top:4px;"><a href="${esc(mapsUrl)}" style="color:#0b3d91;">${esc(company.address)}</a></div>` : ''}
      ${company.website ? `<div style="margin-top:8px;"><a href="${esc(withScheme(company.website))}" style="color:#0b3d91;">${esc(company.website)}</a></div>` : ''}
      ${licences.length ? `<div style="margin-top:8px; font-family:Georgia,'Times New Roman',serif;">${licences.map(esc).join('<br/>')}</div>` : ''}
      ${socials ? `<table cellpadding="0" cellspacing="0" border="0" style="margin-top:12px;"><tr>${socials}</tr></table>` : ''}
    </td>
  </tr></table>
  <div style="margin-top:14px; font:11px Georgia,'Times New Roman',serif; color:#222222;"><a href="${esc(PRIVACY_URL)}" style="color:#0b3d91;">Privacy policy</a></div>
</div>`;

  const text = [
    'Kind regards,',
    '',
    person.fullName,
    person.jobTitle,
    person.credentials,
    '',
    mobile && `Phone: ${mobile}`,
    person.email && `Email: ${person.email}`,
    company.address,
    company.website,
    licences.join('\n'),
    '',
    `Privacy policy: ${PRIVACY_URL}`,
  ].filter(v => v !== undefined && v !== null && v !== false).join('\n').replace(/\n{3,}/g, '\n\n');

  return { html, text };
}

// A line like  [[button: Click to view your quote online | https://...]]  is shown as a button in
// the email (and as "Label: link" in the plain-text copy). Only web links are accepted.
const BUTTON_LINE = /^\s*\[\[button:\s*(.+?)\s*\|\s*(https?:\/\/[^\s\]|]+)\s*\]\]\s*$/i;

function buttonHtml(label, url) {
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin:14px 0;"><tr><td bgcolor="${NAVY}" style="background:${NAVY}; border-radius:6px;"><a href="${esc(url)}" target="_blank" style="display:inline-block; padding:12px 22px; font:bold 14px Arial,Helvetica,sans-serif; color:#ffffff; text-decoration:none;">${esc(label)}</a></td></tr></table>`;
}

function plainTextToHtml(text) {
  const lines = String(text || '').split(/\r?\n/);
  const parts = [];
  let run = [];
  const flush = () => { if (run.length) { parts.push(esc(run.join('\n')).replace(/\n/g, '<br/>')); run = []; } };
  for (const line of lines) {
    const m = line.match(BUTTON_LINE);
    if (m) { flush(); parts.push(buttonHtml(m[1], m[2])); } else run.push(line);
  }
  flush();
  return `<div style="font-family:Arial,Helvetica,sans-serif; font-size:14px; line-height:1.5; color:#222222;">${parts.join('')}</div>`;
}

// The same text for plain-text readers: buttons become "Label: link".
function plainTextWithoutButtons(text) {
  return String(text || '').split(/\r?\n/).map(l => { const m = l.match(BUTTON_LINE); return m ? `${m[1]}: ${m[2]}` : l; }).join('\n');
}

// A resized copy of a Supabase Storage image, `width` x `height` pixels.
// 'cover' crops to fill the box (a square photo for the round avatar, so it
// isn't squashed in mail apps that ignore object-fit); 'contain' keeps the
// whole picture. Supabase sends WebP to mail apps that can show it and the
// original format to those that can't. GIFs are left alone, since resizing
// would freeze an animation, and so is anything not in Supabase Storage.
function emailImageUrl(url, width, height, resize) {
  if (!url || /\.gif(\?|$)/i.test(url)) return url;
  const marker = '/storage/v1/object/public/';
  const idx = url.indexOf(marker);
  if (idx === -1) return url;
  return `${url.slice(0, idx)}/storage/v1/render/image/public/${url.slice(idx + marker.length)}?width=${width}&height=${height}&resize=${resize}&quality=80`;
}

// Gmail fetches signature images through its own proxy, which gives up on
// big files (a 5MB, 20000px logo shows as a broken image in Gmail while
// Outlook copes). So the uploaded logo is resized to 480px wide (twice its
// shown width) and used only when that works and is small enough; a source
// too large for Supabase to resize falls back to the app's own wordmark,
// already sized for the signature.
const MAX_EMAIL_LOGO_BYTES = 1024 * 1024;

function fallbackLogoUrl() {
  const base = publicBaseUrl();
  return `${base}/icons/logo-email-signature.png`;
}

async function emailSafeLogoUrl(uploadedUrl) {
  if (!uploadedUrl) return '';
  const url = emailImageUrl(uploadedUrl, 480, 480, 'contain');
  try {
    const res = await fetch(url, { method: 'HEAD', timeout: 4000 });
    const len = Number(res.headers.get('content-length'));
    if (res.ok && len > 0 && len <= MAX_EMAIL_LOGO_BYTES) return url;
  } catch (e) { /* fall through to the small logo */ }
  return fallbackLogoUrl();
}

// Loads the signed-in staff member's profile plus company details and
// builds their signature - shared by the send path and the Settings preview
// so what's previewed is exactly what gets sent.
// email: the address shown in the signature. sales@ unless the email goes out from the
// person's own inbox (My inbox), when it is their own address.
async function signatureForUser(supabaseAdmin, user, { email } = {}) {
  const [{ data: profile }, { data: company }] = await Promise.all([
    supabaseAdmin.from('profiles')
      .select('full_name, job_title, photo_url, email_signature, email_signature_include_photo')
      .eq('id', user.id).single(),
    supabaseAdmin.from('company_settings')
      .select('company_name, phone, address, website, licenses, logo_url, social_facebook, social_instagram, social_linkedin')
      .eq('id', 1).single(),
  ]);
  const logo_url = await emailSafeLogoUrl(company?.logo_url);
  const sig = buildSignature({
    fullName: profile?.full_name || 'Thomson Energy Sales',
    jobTitle: profile?.job_title,
    credentials: profile?.email_signature,
    mobile: SIGNATURE_PHONE,
    email: email || SIGNATURE_EMAIL,
    photoUrl: profile?.photo_url,
    includePhoto: profile?.email_signature_include_photo,
  }, { ...(company || {}), logo_url });
  return { ...sig, fullName: profile?.full_name };
}

// The signature for an agent's automatic email (Tally on invoice@, Postie on sales@): the
// company branding with the agent's name, no photo.
async function signatureForAgent(supabaseAdmin, { name, jobTitle, email }) {
  const { data: company } = await supabaseAdmin.from('company_settings')
    .select('company_name, phone, address, website, licenses, logo_url, social_facebook, social_instagram, social_linkedin')
    .eq('id', 1).single();
  const logo_url = await emailSafeLogoUrl(company?.logo_url);
  return buildSignature({
    fullName: name, jobTitle, credentials: 'Automatic reply from Thomson Energy', mobile: SIGNATURE_PHONE, email, includePhoto: false,
  }, { ...(company || {}), logo_url });
}

// A sign off typed at the end of a reply is dropped before the signature goes on: the signature
// adds "Kind regards," and the sender's name itself, so keeping it would say it twice. Caught:
// "Kind regards," on its own line or with the name after it, the name (full, first, or the
// company) on the line under it, "*Kind regards,*", and a [[button: ...]] line after it (a quote
// email's link), which is kept. "Thanks", "Cheers" and "Best" count only with the name under
// them, so a one word answer stays. A body that is only a sign off is left alone.
const SIGN_OFF = /^\s*\*?(kind regards|warm regards|best regards|regards|cheers|thanks|thank you|many thanks|best)[,.]?\*?[,.]?\s*(.*?)\s*$/i;
const NEEDS_NAME = /^(cheers|thanks|thank you|many thanks|best)$/i;
const COMPANY_LINE = /^(thomson energy( australia)?( pty ltd)?|thomson energy sales)$/i;
function withoutSignOff(bodyText, senderName) {
  const text = String(bodyText || '');
  const lines = text.replace(/\r/g, '').split('\n');
  const names = new Set([senderName, String(senderName || '').split(/\s+/)[0]].map((n) => String(n || '').trim().toLowerCase()).filter(Boolean));
  const isName = (l) => names.has(l.trim().toLowerCase()) || COMPANY_LINE.test(l.trim());
  // button lines at the very end stay where they are
  let i = lines.length;
  while (i && (!lines[i - 1].trim() || BUTTON_LINE.test(lines[i - 1]))) i--;
  const tail = lines.slice(i).filter((l) => BUTTON_LINE.test(l));
  let nameSeen = false;
  while (i && isName(lines[i - 1])) { nameSeen = true; i--; while (i && !lines[i - 1].trim()) i--; }
  const m = i ? lines[i - 1].match(SIGN_OFF) : null;
  if (!m) return text;
  const after = m[2].replace(/^\*+|\*+$/g, '').trim();
  if (after) { if (!isName(after)) return text; nameSeen = true; }
  if (NEEDS_NAME.test(m[1]) && !nameSeen) return text;
  i--;
  while (i && !lines[i - 1].trim()) i--;
  if (!i) return text;
  return lines.slice(0, i).join('\n') + (tail.length ? '\n\n' + tail.join('\n') : '');
}

module.exports = { withoutSignOff, buildSignature, signatureForAgent, plainTextToHtml, plainTextWithoutButtons, signatureForUser, emailSafeLogoUrl, SIGNATURE_EMAIL, SIGNATURE_PHONE };
