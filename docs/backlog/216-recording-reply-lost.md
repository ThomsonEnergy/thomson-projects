# 216. A lost reply never breaks a meeting recording

**Status:** Planned 24 Dec 2026, waiting on a yes. Bug fix. Found by the review of item 215, older than items 214 and 215.

**Stage:** waiting on you

**By:** Cooper

**Summary:** When the signal drops just as a recording lands, the app checks what really happened instead of undoing it

**What goes wrong** (both reproduced on the live code, 24 Dec 2026, in `public/js/meeting-recorder.js`): the server does what it was asked, the signal drops before the answer comes back, and the app takes silence for a no.
1. **The meeting points at a deleted file.** The recording is on the meeting, but the app says "The upload failed" and deletes the file. It will not play or be written up until the phone's copy is sent again. A picked file has to be picked again.
2. **A write-up that is running is marked as failed.** The page writes "No signal" over it, so nobody collects the transcript, and trying again pays for a second one.

**The plan**
1. **Check before undoing** (`maiProcessAudio`): when saving the recording on the meeting gets no answer, read the meeting again. It has this recording: carry on as landed. It does not: take the file back, as now. It cannot be read either: keep the file and leave the recording waiting.
2. **The app knows its own recording again.** The file's name carries the recording's id (the time it started) as well as the time it was sent. A waiting recording the meeting already has is never sent twice and never asks to replace itself: opening the meeting, or pressing Write it up, clears its line and starts the write-up if none has started.
3. **Only a real no from the server marks a write-up as failed** (`maiTranscribe`). With no answer, the app reads the meeting: running means carry on. Otherwise it says so on screen and writes nothing on the meeting.
4. **A picked file** has no line to wait on, so if nothing can be read the message says to open the meeting again and check before picking it again, instead of "Nothing on the meeting has changed".

**Done means** (staging, `sales@staging.test`, Meetings)
1. The answer to the save is lost, signal back straight away: no "upload failed", the recording plays, and the write-up starts.
2. The answer is lost and the signal stays off: the message says it is still on this device and the file is kept. Open the meeting again with signal: the line goes by itself, no question, and the write-up starts once.
3. The save really fails: the file is taken back, the line stays, and Write it up sends it.
4. The answer to starting the write-up is lost: the meeting still says transcribing, and only one is started.
5. A picked file with the answer lost: it lands, or the message says to check the meeting first.
6. All the checks from items 214 and 215 still pass.

Touches: `public/js/meeting-recorder.js`, `public/meetings.html` (the version number)

Overlaps: item 17 changed the same script and is on `staging`, not live. The fix goes off `main`, then the same chat carries it into `staging` by hand, as for items 214 and 215. Item 2 names the recorder but is not being built. The old branch `claude/sweep-fixes` (24 Oct 2026) also edits it, and nobody is building on it.

Kind: bug fix, straight into `main`. Migration no. Money, stock, RLS or payroll no.

Size: about an hour, one PR into `main`, then `main` into `staging`.

Test on staging: `sales@staging.test`, Meetings. Losing an answer at the right moment cannot be done by hand, so the build chat runs checks 1 to 5 in a browser that drops it. By hand: record, Stop, and see it play and start its write-up as before. The write-up itself needs the AssemblyAI key.

Simpler: nobody sends a recording twice or works out whether it really failed. No new button, question or setting.

Not covered: the AI write-up step after the transcript copes already (no answer there, and the page offers a retry within a minute, measured 24 Dec 2026). A file sent in full whose own answer is lost is sent again, and the spare copy stays in storage. Nobody sees it.

Best model: Opus 5.5, effort high, because the cause is known but it is about timing, and a mistake loses someone's recording.
