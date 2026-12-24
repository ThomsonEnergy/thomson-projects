# 216. A meeting recording can point at a deleted file when the reply is lost

**Status:** Found 24 Dec 2026 by the review of item 215, not planned yet. Older than items 214 and 215.

**Stage:** idea

**Summary:** On poor signal a meeting can end up pointing at a recording file the app has just deleted

In `maiProcessAudio` (`public/js/meeting-recorder.js`): the upload finishes and the meeting is saved, but the signal drops before the answer comes back. The app takes that as a failure and deletes the file it just sent, so the meeting points at a file that is gone. The recording is not lost: it keeps its line on the phone and can be sent again. Until then the meeting's recording does not play or transcribe.

Fix: when the save looks failed, read the meeting first. If it has this file, carry on as landed. If it cannot be read either, keep the file and leave the recording waiting.

Touches: `public/js/meeting-recorder.js`
