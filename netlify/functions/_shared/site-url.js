// The app's addresses.
//
// publicBaseUrl(): what a client may see (emails, PDF links, review links, the Gmail connection). It is
//   Netlify's primary domain, projects.thomsonenergy.com.au.
// selfBaseUrl(): where a function calls the app itself (renders a quote or invoice page into a PDF, starts a
//   background job). It prefers this deploy's own thomsonprojects.netlify.app address, so those jobs keep
//   working even if the custom domain's DNS ever stops working. The pages it loads still hand out the
//   projects.thomsonenergy.com.au address in their links.
// PRIVACY_URL: the public privacy policy on the website (backlog item 157). Every client email links
//   to it: the shared inbox signature, the portal emails and marketing emails.
// unsubscribeUrl(token): the "no more offers" link every marketing email carries (clients.marketing_token,
//   the public unsubscribe.html sets clients.no_marketing_at). Used by send-marketing-email.js and
//   portal-mail.js (Spam Act 2003).
const PRIVACY_URL = 'https://thomsonenergy.com.au/privacy/';
const PUBLIC_FALLBACK = 'https://projects.thomsonenergy.com.au';

function clean(u) { return String(u || '').replace(/\/+$/, ''); }

function publicBaseUrl() {
  return clean(process.env.URL) || PUBLIC_FALLBACK;
}

function selfBaseUrl() {
  return clean(process.env.DEPLOY_URL) || clean(process.env.URL) || PUBLIC_FALLBACK;
}

function unsubscribeUrl(token) {
  return `${publicBaseUrl()}/unsubscribe.html?t=${encodeURIComponent(String(token || ''))}`;
}

module.exports = { publicBaseUrl, selfBaseUrl, unsubscribeUrl, PRIVACY_URL, PUBLIC_FALLBACK };
