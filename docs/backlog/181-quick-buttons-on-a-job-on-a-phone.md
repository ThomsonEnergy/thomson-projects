# 181. Quick buttons at the top of a job on a phone

**Status:** Planned 22 Dec 2026 (Cooper), mockup shown, his changes in. Waiting on Cooper's yes. No migration.

**Stage:** waiting on you

**The idea (Cooper, 22 Dec 2026):** a button section at the top of a job, mainly on the phone, to make things easier for the installation crew: camera, email, feed post.

**What exists (read from the code 22 Dec 2026, not measured on a phone):** every action is there but buried. A photo is tab, Site Photos, file box, camera. A feed post is tab, Feed, box. An email is tab, Emails, Email the client. Call is on the Key people card, Summary only. Clock in and out is a card under the tabs, Summary only. On a phone the header, search and (for the office) the money strip and Edit stages push the tabs well down the page.

**Plan (phones only, up to 900 px; the laptop stays as it is):**
1. **One row of six icon buttons with a word under each**, straight under the job's name and address, finger sized. It stays under the top bar while scrolling and shows on every tab.
2. **Clock:** Clock in, Clock out (red) or Switch, the same steps as today's button. The "On this job now" card keeps who is here and loses its button on a phone.
3. **Photo:** one tap asks Take photo or Choose from camera roll, and the camera roll takes as many as they pick at once (Cooper, 22 Dec 2026). They save to Site Photos by themselves, with "Uploading 3 of 8" while they go. A small line then says "8 photos added" with Add more and Post to feed (all of them in one post). A failed upload keeps its Retry. An iPhone shows its own menu with those choices, so ours is only drawn where the phone has none (never two menus).
4. **Post:** opens the feed box over the page (text, photos, tag people), without leaving the tab.
5. **Call:** always shows who before it rings (Cooper, 22 Dec 2026). One number: "Call Sam, site contact?" with Call and Cancel. More than one: a list with name, role and number, the site contact first, tap one to ring. An iPhone may ask once more itself; an app cannot turn that off.
6. **Map:** opens maps at the site address ("Directions" is too long for the button).
7. **Email:** more than one contact with an email: the same list, tap who it goes to (Cooper, 22 Dec 2026). The job's email window then opens with that person filled in and named at the top; with one contact it opens straight there. Nothing goes until Send.
8. A button with nothing behind it (no address, no number) is not shown. A quote shows the same row without Clock, for site visits.
9. **Less above it:** on a phone Edit stages and Schedule staff and Change address, phone or email move under a small "..." button (the crew see it with the last one only) and the job search becomes a magnifier that opens.

How: new `public/js/job-quick-bar.js` and rules in `css/job.css`; the clock card's code moves out of `project.html` (which takes no new inline code) into it. Reuses `wireSitePhotoInput`, `openFeedPhotoPost`, `mountFeedComposer`, `openJobEmailComposer` and the clock-in windows. The person picked for an email is passed with `jobRecipients: false`, or the window swaps them for the job's ticked contacts (`fillJobRecipients`).

Left out: a row each person sets up (the owner's rule: one obvious path, nothing to set). Site report (it asks by itself at clock-out). Saving photos with no signal (needs the offline queue, item 3).

**Settled unless Cooper says otherwise:** the six buttons in this order (Clock, Photo, Post, Call, Map, Email), the same row for everyone.

**Done means (on a phone):**
- Open a job: the row shows without scrolling, and stays there on every tab and while scrolling.
- Tap Photo, Choose from camera roll, pick five: all five are on Site Photos without another tap, and Post to feed puts them in one post. Tap Photo, Take photo: the camera opens.
- Tap Post, write, Post: it is on the job's Feed and the tab underneath has not changed.
- Clock in, then Clock out, from the row while on the Documents tab.
- Call on a job with two numbers lists both by name and rings the one tapped; with one it asks first. Email on a job with two contacts asks who, then opens with that person in To.
- Map opens maps; a job with no address shows no Map.
- On a laptop the job page looks as it does now.

Touches: `public/project.html`, `public/css/job.css`, `public/js/job-quick-bar.js` (new), `public/js/feed.js`, `public/js/job-contacts.js`.

Overlaps: item 180 (ready to build) also changes `public/js/feed.js`; items 7 and 172 name `public/js/job-contacts.js`. No open PR changes these files.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll (clock-in uses the existing steps unchanged).

Size: medium, about 2 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone, open a job, tap each button; then admin@staging.test, the "..." button and the search. Sending an email needs the Gmail key on staging.

Simpler: no hunting through tabs for the things done on every job, no copying an address, no going back to Summary to clock out. No toggle added.

Best model: Opus 5.5, effort high, because it is existing actions brought to one place with no database change, but the clock button is used every day.
