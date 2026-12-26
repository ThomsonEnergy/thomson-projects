# A48. Quick buttons on a job on a phone, and photos that never get lost (backlog item 181, built 23 Dec 2026, no migration)

Cooper: clocking on, a photo, a post or a call from a job took a scroll and a hunt through the tabs. Phones only (up to 900 px); the laptop's job page is unchanged. `public/js/job-quick-bar.js`, `public/js/photo-outbox.js`, `public/css/job.css`.

**Changed by item 197 (spec A53):** the row is now a bar at the bottom of the screen (Photo, Gear used, Post, Clock) with Directions (was Map), Call and Email under the job's name, and the magnifier is in the "..." menu. How each button works is as below.

- **The row** (Clock, Photo, Post, Call, Map, Email) sits under the job's name and sticks to the top of the screen on every tab. A button with nothing behind it is not drawn (no address: no Map; no phone or email: no Call or Email). A quote has no Clock. It is not there while stages are being edited.
- **Clock** reads Clock in or Clock out for this job and uses the same steps as the Clock card. It is grey until the read is back, and tries again every 5 seconds after a failed one.
- **Photo:** Take photo or Choose from camera roll (an iPhone asks that itself). Any number at once, then Add more or Post to feed, which puts the whole pick in one post. The old file box on Site Photos is hidden on a phone.
- **Post** opens the feed box over whatever tab is open. Closing it with something written asks first.
- **Call and Email** list the people on the job by name, site contact first. Email goes only to the one picked. A job with no phone or email of its own uses the client card's (Admin, Finance and Sales only: the crew's logins cannot read client cards, so for them it has to be on the job).
- **"..." and the magnifier** beside the name hold Edit stages, Schedule staff, Change address, phone or email, and the job search.
- **Photos never lost (the Photo button only):** each is squashed and kept on the phone (IndexedDB `teops-photos`) with its job, person and time before it is sent, and removed only once it is on the job. It goes straight away, when signal is back, or when any page of the app next opens. The photo's own id is its file name and its `project_photos` id, so a second try never makes a double. Only the person who took it sends it. Waiting ones show greyed on Site Photos, and logging out warns.
- **When it cannot be kept:** a full phone says so at once and leaving the page or logging out asks first; one the phone cannot read is named and the rest still go; one the server refuses shows why with Retry and Remove (Remove asks).
- **Not covered yet:** photos added inside a feed post, or in "Before you go..." by someone who is not signing the job off, go the old way and need signal.
