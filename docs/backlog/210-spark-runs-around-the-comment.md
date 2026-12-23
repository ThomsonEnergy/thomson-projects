# 210. A spark runs around the comment you land on

**Status:** Building in `claude/great-sagan-9ut093`, to `staging`. Approved 24 Dec 2026 (Cooper).

**Stage:** building

**By:** Cooper

**Summary:** Tapping a notification lands on the comment and an amber spark runs around it once, in place of the flashing ring

Cooper, 24 Dec 2026, on the ring from item 209: "i want an amber dot to travel around the box sparking and lighting the box up but not flashing. make it go around twice in 2 seconds with a trail a bit brighter behind the dot as it goes around." Then, after seeing the mockup: "make it only go around once in the 2 seconds".

Mockup: `docs/mockups/210/spark-ring.html` (open it in a browser, it plays) and `spark-laptop.gif`.

**The plan**
1. The flashing ring goes. A bright amber dot starts at the top left of the box and runs clockwise, once around in 2 seconds, whatever size the box is. It plays once, then fades out in a third of a second.
2. Behind it a trail, brightest at the dot and thinning out over a bit under half the way round.
3. Gold sparks fly off the dot and fall, the same colours and fall as the cables behind the pages (`js/circuit-background.js`).
4. The whole edge stays lit an even amber, and a warm light inside the box follows the dot. Nothing blinks.
5. The same everywhere item 209 lands: feed posts and comments, View under Tags on Home, replies on Updates and ideas. Someone with motion turned off gets a steady amber ring for the 2 seconds.

**For the build chat:** all of it is in `js/land-on.js`; the drawing code in the mockup is written to move across (one canvas over the screen that ignores taps, removed at the end). The page still lands and holds as now. On a post taller than the screen the dot is out of sight for part of the lap; the lit edge still shows which post it is.

**Done means**
1. Tap a tag in the bell: the job opens at that comment, the dot goes round it once in about 2 seconds with sparks and a trail, then it is gone. Nothing blinks.
2. The same on a phone, and the page does not slide sideways.
3. Tap Like or the reply box while it is running: it works.
4. View under Tags on Home and a reply on Updates and ideas do the same.
5. With motion turned off on the device: a steady amber ring, no dot.

Touches: `public/js/land-on.js`, `public/js/feed.js`, `public/js/report-replies.js`, `public/bugs.html`, `public/js/supabase-client.js` (version numbers only, all but the first), `docs/spec/A19-feeds-meetings-job-extras.md`, `docs/MOTION.md`

Overlaps: none on `land-on.js`. Items 206 and 208 (Cooper, ready to build) change other parts of `feed.js`.

Kind: feature (looks only); migration no; money, stock, RLS and payroll no.

Size: small, under an hour, one PR.

Test on staging: staff@staging.test, tap a tag in the bell. No outside keys needed.

Simpler: nothing new to learn or switch on; the eye is led around the right comment without a flash.

Best model: Opus 5.6, effort medium, because the drawing is already written and only one file changes.
