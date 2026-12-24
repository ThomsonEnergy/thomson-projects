# 215. Three rare gaps left in meeting recordings

**Status:** Planned 24 Dec 2026, waiting on a yes. Bug fix. Found by the review of item 214.

**Stage:** waiting on you

**By:** Cooper

**Summary:** A slow upload never replaces a newer recording, and one on its way says so

**What can go wrong (live now, all rare, read from the code and not reproduced yet),** all in `public/js/meeting-recorder.js`:
1. **A slow upload takes a newer recording's place.** Stop a long one on poor signal, leave, open the meeting again, record a short one that uploads first. The long one then lands on top, because the question about replacing is only asked before the upload starts. The short one is off the phone by then and the meeting no longer points at it.
2. **A recording the phone could not store is lost by leaving while it uploads,** if that upload then fails. Nobody is warned, and a menu link or a reload gives no warning either.
3. **One on its way looks as if it is still waiting.** Open the meeting again during the upload and its line still offers Write it up, so it can be sent twice. If the upload finishes first, pressing it makes the line vanish and the meeting looks as if it has no recording until it is opened again. Nothing is lost.

**The plan**
1. **A recording is only put on the meeting if the meeting still has what it had when the upload started** (`maiProcessAudio`: the update also matches the old `audio_path`). If another got there first: with the meeting open it asks, and Yes uses the file already sent; with nobody there to ask, it goes back to waiting on its line.
2. **A recording the phone could not store is kept in the app's memory for its meeting, not for the open screen,** from the moment Stop is pressed until it is sent. Going back to the list and opening the meeting again shows it, so the "is lost if you leave" question there goes. Only closing or reloading the page can lose it, and the browser warns first (an iPhone may not show that warning).
3. **A recording on its way says "Uploading now" with no buttons.** When it lands, or fails, the meeting updates by itself if it is on screen. Pressing Write it up on one sent from another tab reads the meeting again instead of showing it empty.

**Done means** (staging, `sales@staging.test`, Meetings)
1. On a slowed connection: record, Stop, leave, open the meeting again: its line says "Uploading now" with no buttons.
2. Record a short one there and let it land first: the first asks before taking its place. No keeps the short one on the meeting and the first on its own line; Yes swaps them.
3. The same, but leave the meeting before the slow one lands: the short one stays on the meeting, and the slow one has its line on coming back.
4. Stay on the meeting while one uploads after coming back: the line goes and the meeting shows the write-up starting, with no reload.
5. Phone storage blocked: record, Stop, go back to the list, upload fails, open the meeting: the line is there, and Write it up sends it. Reloading before that warns.
6. All of item 214's checks still pass.

Touches: `public/js/meeting-recorder.js`, `public/meetings.html` (the version number)

Overlaps: item 17 changed the same script and is on `staging`, not live. The fix goes off `main`, then the same chat carries it into `staging` by hand, as for item 214. Item 2 names the recorder but is not being built.

Kind: bug fix, straight into `main`. Migration no. Money, stock, RLS or payroll no.

Size: about an hour, one PR into `main`, then `main` into `staging`.

Test on staging: `sales@staging.test`, Meetings, the checks above. Checks 1 to 5 need a slowed or blocked connection, so the build chat runs them in a browser; by hand, record, Stop, go straight back and open the meeting again. The write-up itself needs the AssemblyAI key.

Simpler: one question fewer when leaving, nothing to press while it uploads, and nobody has to know that two uploads can cross. The question about replacing stays, because only a person knows which recording is the real one.

Best model: Opus 5.5, effort high, because the causes are known but it is about timing, and a mistake loses someone's recording.
