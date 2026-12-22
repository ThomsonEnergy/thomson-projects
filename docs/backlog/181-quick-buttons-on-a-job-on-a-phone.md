# 181. Quick buttons at the top of a job on a phone

**Status:** Brainstormed 22 Dec 2026 (Cooper). Waiting on Cooper's answers and yes. No migration.

**Stage:** waiting on you

**The idea (Cooper, 22 Dec 2026):** a button section at the top of a job, mainly on the phone, to make things easier for the installation crew: camera, email, feed post.

**What exists (read from the code 22 Dec 2026, not measured on a phone):** every action is there but buried. A photo is tab, Site Photos, file box, camera. A feed post is tab, Feed, box. An email is tab, Emails, Email the client. Call is on the Key people card, Summary only. Clock in and out is a card under the tabs, Summary only. On a phone the header, search and (for the office) the money strip and Edit stages push the tabs well down the page.

**Plan (phones only, up to 900 px; the laptop stays as it is):**
1. **One row of six icon buttons with a word under each**, straight under the job's name and address, finger sized. It stays under the top bar while scrolling and shows on every tab.
2. **Clock:** Clock in, Clock out (red) or Switch, the same steps as today's button. The "On this job now" card keeps who is here and loses its button on a phone.
3. **Photo:** opens the camera straight away. The photo saves to Site Photos by itself. A small line then says "1 photo added" with Take another and Post to feed. A failed upload keeps its Retry.
4. **Post:** opens the feed box over the page (text, photos, tag people), without leaving the tab.
5. **Call:** rings the site contact. With more than one number (site contact, client site manager, Thomson site manager) it lists them by name first.
6. **Directions:** opens maps at the site address.
7. **Email:** opens the job's email window, as Email the client does today.
8. A button with nothing behind it (no address, no number) is not shown. A quote shows the same row without Clock, for site visits.
9. **Less above it:** on a phone Edit stages and Schedule staff move under a small "..." button and the job search becomes a magnifier that opens.

How: new `public/js/job-quick-bar.js` and rules in `css/job.css`; the clock card's code moves out of `project.html` (which takes no new inline code) into it. Reuses `wireSitePhotoInput`, `openFeedPhotoPost`, `mountFeedComposer`, `openJobEmailComposer` and the clock-in windows.

Left out: a row each person sets up (the owner's rule: one obvious path, nothing to set). Site report (it asks by itself at clock-out). Saving photos with no signal (needs the offline queue, item 3).

**Questions for Cooper:**
1. Are these the six, in this order: Clock, Photo, Post, Call, Directions, Email?
2. Same row for everyone (recommended), or each person picks?
3. Photo straight to the camera (recommended; the gallery stays on the Site Photos tab), or ask camera or gallery each time?

**Done means (on a phone):**
- Open a job: the row shows without scrolling, and stays there on every tab and while scrolling.
- Tap Photo: the camera opens; the photo is on Site Photos without another tap, and Post to feed posts it.
- Tap Post, write, Post: it is on the job's Feed and the tab underneath has not changed.
- Clock in, then Clock out, from the row while on the Documents tab.
- Call lists the site contacts; Directions opens maps; a job with no address shows no Directions.
- On a laptop the job page looks as it does now.

Touches: `public/project.html`, `public/css/job.css`, `public/js/job-quick-bar.js` (new), `public/js/feed.js`, `public/js/job-contacts.js`.

Overlaps: item 180 (ready to build) also changes `public/js/feed.js`; items 7 and 172 name `public/js/job-contacts.js`. No open PR changes these files.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll (clock-in uses the existing steps unchanged).

Size: medium, about 2 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone, open a job, tap each button; then admin@staging.test, the "..." button and the search. Sending an email needs the Gmail key on staging.

Simpler: no hunting through tabs for the things done on every job, no copying an address, no going back to Summary to clock out. No toggle added.

Best model: Opus 5.5, effort high, because it is existing actions brought to one place with no database change, but the clock button is used every day.
