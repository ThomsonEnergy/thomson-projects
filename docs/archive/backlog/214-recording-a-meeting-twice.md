# 214. Recording a meeting again can lose the first recording

**Status:** Built 24 Dec 2026, live on `main`. Spec A19. Found while building item 17.

**By:** Cooper

**Summary:** A recording still waiting on the phone is kept safe when someone records the same meeting again

**What goes wrong (live now, an older fault):** a recording is saved on the device in 5 second parts, so a dropped upload or a closed page does not lose it. The parts are filed under the meeting only, not the recording (`maiPutChunk` in `public/js/meeting-recorder.js`). So while one is still waiting there ("There is an unsaved recording from earlier"):
- Record again: the new parts write over the first ones from the start. If the first was longer, its tail is left joined to the new one.
- Once the second one, or a file picked with Upload a recording, is sent, `maiClearChunks` deletes every part for that meeting, so the first is gone completely.
- Leaving while it records says the recording "would be lost". It is kept, so people are told the wrong thing.

**The plan**
1. **Each recording is filed on its own,** by the time it started. A new one never touches another.
2. **Only the recording that was sent is cleared.** One still waiting stays until it is sent or deleted.
3. **Each waiting recording has its own line,** in place of the one box with a count of parts: "Recorded 24 Dec, 10:42 am, about 34 min", with Write it up and Delete. Recordings already waiting on a phone today still show and still send.
4. **Writing one up when the meeting already has a recording asks first,** because it takes that one's place, as it does today without a word.
5. **The leave message tells the truth:** "The recording stops here. It stays on this device, so you can write it up later."

6. **Found while testing:** with no internet the upload threw an error, so the page stayed on "Uploading..." for good. It now says so and the recording waits. If the meeting itself cannot be saved after the upload, the recording is kept too.
7. **From the review:** one being recorded in another tab is left out until it stops; Write it up sends all that is on the device at that moment; leaving straight after Stop still sends it; a recording the device cannot keep stays on the page with a warning before leaving; leaving during the microphone question never records onto the next meeting.

Not in it: sending a waiting recording by itself when the meeting opens. It could send one that someone left on purpose, or half of one still being recorded in another tab. Joining two recordings into one write-up is also left out. Sound already written over cannot be brought back.

**Done means** (staging, `sales@staging.test`, Meetings)
1. Record a meeting for 10 seconds, leave the page, say yes to the message (it says the recording stays on the device), open the meeting again: one line with its time and length.
2. Record again for 10 seconds and leave: two lines, each with its own time.
3. Turn the internet off, record, press Stop: the upload fails, and all three lines are there.
4. Internet on, Write it up on one: it uploads and its line goes. The others are still there after a reload.
5. Upload a recording from a file on a meeting with one waiting: the waiting one is still there.
6. Delete on a line removes only that one.

Touches: `public/js/meeting-recorder.js`, `public/meetings.html` (the leave message and the version number)

Overlaps: item 17 changed the same two files and is on `staging`, not live. The fix goes off `main`, then the same chat carries it into `staging` by hand. Item 2 names the recorder but is not being built.

Kind: bug fix, straight into `main`. Migration no. Money, stock, RLS or payroll no.

Size: under an hour, one PR into `main`, then `main` into `staging`.

Test on staging: `sales@staging.test`, the six checks above. The write-up itself needs the AssemblyAI key, the rest does not.

Simpler: nobody has to know not to record twice, or work out which recording is which. Write it up stays a press, because only a person knows which one is the real meeting.

Best model: Opus 5.5, effort high, because the cause is known but a mistake loses someone's recording.
