# PART B: Settings and user management

### B2. Settings tabs (current)
| Tab | Visibility |
|---|---|
| My Profile (own address, emergency contact and licences, one Save: A55) | Everyone |
| Company Details | Admin, Dev Mode |
| Xero Mapping | Admin, Dev Mode |
| Numbering | Admin |
| Quoting Defaults, Billable Rates, Inspection Checklists | Pricing roles |
| Payment Terms & T&Cs (incl. Payment details) | Admin |
| Photo Categories | Everyone |
| Users & Roles, Onboarding Documents, ServiceM8 Import | Admin |
| API Keys (incl. Google Workspace, Formbay) | Admin, Dev Mode |
| Appearance | Everyone |

- **API Keys save (bug fix, 21 Dec 2026):** Save keys sends the typed boxes to `save-api-keys.js` (Admin only, only the 20 key names on the page, blank boxes skipped, values never sent back) and the server writes `api_keys`. Before, the page wrote the table itself, and since the security lockdown of 24 Nov 2026 (migration 20261124131544, browsers cannot read `key_value`) every save failed with "permission denied for table api_keys". A new box on the page needs its name added to the list in that function. Which keys are set still comes from `check-api-keys-status.js`.

### B3. User management
- Built: names and roles, licences and insurance with AI expiry extraction, admin-set passwords, archived (deactivated) staff list, contract pay rates pushed to Xero (A1), HR profile (A26).
- Licence notes, update requests and expiry reminders (migration 20261103000000, 19 Oct 2026): every company licence / insurance and staff licence has a Notes field (who and when shown under it; edited on Team, the staff profile editor and Settings, My licences). Admin presses "Ask to update" on a staff licence (Team or staff profile): the employee gets a `licence` notification opening Settings with that licence highlighted, and the licence shows "Update asked" until a new expiry or file is saved. Nightly agent `sweep-licence-expiry` (00:15 Sydney): employee reminded 30, 14, 7 days before, on the day, then every 7 days while expired; a note written in the last 30 days pauses the employee's reminders; Admin gets one notification a night listing every company and staff item at a reminder point. Notes never show on the share link. Licence saves update rows in place (`saveLicenceRows`) instead of delete and re-add.
- Licence update bar (backlog 144, 15 Dec 2026): while an Ask to update request is open on one of a person's licences, a solid red bar sits above the top bar on every page for that person only ("Please update your White Card. Update now"), with no close button. Tapping it opens Settings, My licences, on that licence. It goes by itself when the new expiry date or file is saved (the request is cleared by `trg_licence_stamp`). Code: `licenceUpdatesAsked` and `showLicenceUpdateBar` in `public/js/supabase-client.js`, read in `requireLogin()` beside the other checks; a failed read shows nothing. Whole-screen pages (Chat, Inbox) shrink by the bar's height through `--top-h` (`html.has-alert-bar` in `style.css`). Not shown on the onboarding and policy signing pages.
- Mandatory licences (backlog 146, 16 Dec 2026): every active person needs a White Card, and anyone whose job title says Electrician (not an apprentice) an electrical licence. Missing ones show in the licence update bar ("Please add your White Card and electrical licence"), sit pre-named at the top of My licences with a red Required note, and show as red "No White Card" / "No electrical licence" tags on the Team and staff pages. A licence counts when its name matches (white card or construction induction; electric) and it has a number, expiry or file. Code: `REQUIRED_LICENCES`, `missingLicences`, `myLicenceAlerts` in `public/js/supabase-client.js`.
- Own licences from the staff page (bug fix, 16 Dec 2026): a person adds and updates their own licences in Settings > My Profile > My licences (every role, their own only). On their own staff page the Licences card has an Add or update my licences button that opens that card (`/settings.html#my-licences`), and its empty message says so; it used to say "Add them on the Team page", where only admin can add. Admin's and finance's view of someone else is unchanged.
- Still open (low priority): wage history over time, industry allowances beyond the profile.

### B4. Stay logged in and Face ID (not built)
- Default supabase-js session only. Face ID via WebAuthn is possible in a PWA, not started. 2FA deliberately left out.

### B5. Custom domain (built)
- `projects.thomsonenergy.com.au` is primary (Netlify DNS, CNAME to `thomsonprojects.netlify.app`). Client links use `shareOrigin()` / `publicBaseUrl()`; server self-calls use `selfBaseUrl()` so PDFs survive a DNS fault.
- **Settings on a phone (bug fix, 16 Dec 2026):** below 800px wide the page is one column the width of the screen (`minmax(0,1fr)` in `style.css`) and the tab strip scrolls sideways on its own; before, the strip pushed every panel about 1,400px wide, so cards were cut off and the later tabs could not be tapped.
