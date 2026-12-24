# 214. Recording a meeting again can write over a recording not sent yet

**Status:** Found 24 Dec 2026 while building item 17, not planned yet.

**Stage:** idea

**Summary:** A meeting with a recording still waiting on the device loses part of it when someone records the same meeting again.

`js/meeting-recorder.js` keeps a safety copy of a recording on the device in numbered parts under the meeting's id (`maiPutChunk`). A second recording of the same meeting starts again at part 0, so it writes over the first parts of one that never uploaded. An older fault, not caused by item 17.

Likely fix: number the parts per recording, or send the waiting one first.

Touches: `public/js/meeting-recorder.js`
