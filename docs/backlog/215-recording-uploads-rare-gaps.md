# 215. Three rare gaps left in meeting recordings

**Status:** Found 24 Dec 2026 by the review of item 214, not planned yet. None is made worse by item 214.

**Stage:** idea

**Summary:** A slow upload can replace a newer recording, and two smaller gaps when leaving mid upload

All in `public/js/meeting-recorder.js`, worst first:

1. **A slow upload can take a newer recording's place without asking.** Stop a long one on poor signal, leave, reopen the meeting, record a short one that uploads first: the long one then lands on top. The question is only asked before the upload starts. Fix: attach it only if the meeting still has the recording it had at the start, otherwise keep it waiting.
2. **A recording the device could not keep is lost by leaving while it uploads,** if that upload then fails, with no warning. A menu link or a reload does not warn either. Fix: count it as not kept before the upload starts, and warn until it is sent.
3. **A line can vanish after an upload finishes behind the page,** and the meeting looks as if it has no recording until it is opened again. Nothing is lost. Fix: read the meeting again.

Touches: `public/js/meeting-recorder.js`
