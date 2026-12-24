# A54. Gear entry: say it, type it or tap it (backlog item 202, built 24 Dec 2026, no migration)

Cooper, 23 Dec 2026: words, voice and photos come first, the tiles second. This is part 2 of the Site report (A43), from Gear used and at clock-out. Screens only: every way in ends in the report's own `addLine`, and the save, prices, counts and the drum question are as they were.

## The box, Say it and Photo
- One box takes a part's name (Stock matches list as it is typed) or plain words: "18 m of 6 mm 4 core, two 20 amp RCBOs". Say it puts the words in the same box. Photo is the label photo. From is one row of buttons under them.
- **Read on the phone first** (`js/gear-words.js`): when every word is one the tiles know, it goes in at once, with no signal and no AI. Anything else goes to the sorter (`site-report-read.js`), and only the parts it finds are used: What did you do is never written over.
- **What the sorter sends back is checked against the words.** A size or cores nobody said is asked for. A Stock item of another size or cores is let go. A detail with no button (3 pole, a brand not in Stock) is asked about. Spoken words never become a new part's name without the sorter reading them.
- **Only what is missing is asked,** in an amber box with the same buttons as the tiles: size, cores, how many, or which one when several fit. One match is used. "Two more 20 amp RCBOs" goes on the one already on the report; without "more" that one is listed first and still asked.
- **No signal:** the words stay on the phone and go in by themselves (tried again every 15 seconds and when the phone is back online). Closing the report keeps the words, the lines and the open questions, and the Gear used count includes them. Save waits until the box is empty and nothing is being asked.
- **Sort it out** (part 1) skips a part already on the report: "used four RCBOs" at clock-out is the four that are there. A different size is never taken for the same part. It also answers a question still open in part 2.

## Or pick from a list
- One closed line: Conduit, Saddles, Cable, RCBO, Breaker, Isolator, GPO, Switch, Light, Junction box, then Recent. A tile asks only what matters for that part. No size is ever picked for the person, and cable starts with no metres.
- Cable asks the kind, then what fits it: 4C+E (3 phase) only on orange circular. Stock's spellings count as the same ("4 Core & Earth", "4C&E", "4C+E"), and cores and size must both agree.
- Conduit counts in lengths and cable in metres, as Stock does today. Changing between them is item 203.
- Not in Stock: it goes on as New under one standing name ("63 mm conduit"), so it is not made twice.
- **Edit tiles:** drag, remove, add your own, change a tile's sizes, Back to standard. Saved on the login (`profiles.ui_prefs.gear_tiles`), with a copy on the phone.

## Add task
Pick from a list under Subtasks (Add task and an open task) has the same tiles. It writes a subtask ("2 lengths of 25 mm conduit"), which Before you leave then lists (A13), and never looks at or changes Stock.

## Where it lives
`js/gear-words.js` (what fits, names, reading words), `js/gear-tiles.js` (tiles, questions, Edit tiles), `css/gear-tiles.css`, `js/site-report.js`, `js/task-panel.js`, `js/say-it.js` (now the only microphone). `scripts/gear-words-check.js` runs in `npm run check`: a new way of naming a part goes in there first. The report still opens when the tiles or microphone cannot load.
