# 202. Gear entry: say it, type it or tap it, in the Site report

**Status:** Built 24 Dec 2026 and on `staging`, spec A54. Waiting for Cooper's test and his release.

**Stage:** on staging

**By:** Cooper

**Slips fixed against the real code (24 Dec 2026):**
- Pick from a list is in `js/task-panel.js` (item 201 moved the task box there), not `js/job-tasks.js`. The word reading is its own file, `js/gear-words.js`, so `npm run check` can test it on 64 real part names.
- Words the tiles know are read on the phone first, and go in with no signal and no AI key. Anything else goes to the sorter, as planned.
- The From buttons sit as one small row under Say it and Photo. Mock-up picture 6 did not show them.
- A detail with no button for it ("3 pole" on an RCBO, a brand Stock does not have) is asked about, never dropped.
- Words left in the box or an open question stop the save with a plain message, so nothing said is lost.

**Check this plan before building (Cooper, 23 Dec 2026).** It was planned on Opus 5.6 at medium effort and is to be built at high or above, so read it as a careful draft, not as settled fact. Before writing any code: read the pages, functions and tables it names on `staging`, and check that the files are right, nothing on the live page is missing, the figures and sums still hold, and the Done means can really be clicked. Look hardest at: that every way in ends in `addLine`, that the save, prices and counts are untouched, and that nothing is added twice. Fix small slips in this file and carry on. If something changes what people see, a price, stock or hours, tell Cooper in plain words and wait for his answer. What he decided stands.

**Summary:** Part 2 of the Site report takes plain words, voice, label photos or quick tiles that ask for cores and sizes. Screens only: what is saved does not change

**From item 201, as built (24 Dec 2026):** the microphone is now its own file, `js/say-it.js` (`sayIt(button, { onText, onError })`), and `site-report.js` still has its own copy: switch it over and delete that copy here. Pick from a list goes in `box()` in `js/task-panel.js`, not `job-tasks.js`.

**Screens only (Cooper, 23 Dec 2026: "leave 4 to Jasper and fable or can we simplify it so my changes are only visual").** This takes the place of his earlier exception to the money rule. Everything here ends in the report's own `addLine` in `site-report.js`, with the same part, number, unit and place a person could add by hand today:
- **Not touched:** `site_report_save`, any database function or migration, prices, counts, the drum question, `site-report-read.js`, the sorting prompt. If the build finds it needs one of these, that piece goes to item 203, it is not built here.
- **Already there to use (checked on `staging`, 23 Dec 2026):** `addLine` adds to a line when the part is already on the report at the same place; `siteReportCall` does the voice and the sorting; the label photo is `stock-scan.js`.
- **Jasper's, on Fable:** cables set up by the metre and metres into lengths (item 203), editing a saved report (item 198).

Item 197 puts the Gear used button on the job page. This item changes what part 2 of the report looks like once open, from that button and at clock-out. Mock-ups: `docs/mockups/197/final-2-phone-tasks-and-gear.webp`, picture 6.

**Typing, voice and photo come first (Cooper, 23 Dec 2026: "I'd like to prioritise the text box and voice entry and photos", mock-ups 8 and 14):** part 2 opens with one text box, then two big buttons, Say it and Photo. The tiles are one closed line underneath, "Or pick from a list".
- The box takes plain words ("18 metres of 6 mil 4 core, two 20 amp RCBOs and a box of saddles") or a part name, which still lists Stock matches as they type. Say it puts the words in the same box. Both use the report's own voice and sorting (`site-report-read.js`), and come back as separate lines.
- Only what is not clear is asked (size, cores, how many), as buttons to tap. The buttons are the same choices as the tiles, so there is one list of sizes, not two.
- Photo is the label photo that is there now. Several labels in a row, one line each.
- Cable cores and sizes are asked for a typed or spoken line the same as a tile.
- The gear box sends its words to the same sorting and adds only the parts it finds; what comes back for work done and left to do is ignored, so What did you do is never written over. "Two more RCBOs" at 2 pm adds to the line, because it goes through `addLine`. Sort it out in part 1 keeps its rule of skipping a part already on the report, so talking through the day at clock-out does not add it twice.
- No signal: the words stay in the box on the phone and are sorted when there is signal; voice needs signal, typing and the list do not.

**Quick tiles, the second way in (Cooper, 23 Dec 2026, mock-ups 8 to 11):** closed until tapped, under the box, Say it and Photo. There from Gear used and at clock-out. Places, the drum question and Save stay as they are.
- Tiles to start with: Conduit, Saddles, Cable, RCBO, Breaker, Isolator, GPO, Switch, Light, Junction box.
- Tap one, then pick what it is: common sizes (Conduit 20, 25, 32, 40, 50) or Custom, then only the choices that matter for that part (kind, curve, poles, gangs, colour), how many, and from where. The size is never picked for them, so a wrong one is not added by habit.
- The picks find the real Stock item: one match is used, several are listed to choose from, none goes in as a typed part, the way the report does it now (New, office will price it). It is always named the same way ("25 mm solar conduit"), so the same part is not made twice. Stock today (322 items) has 8 conduit, 7 RCBO, 13 breaker and 27 GPO or socket items but only 25 and 40 mm conduit and one saddle, so some picks start as New.
- **Cable asks for the kind first, then what fits it (Cooper, 23 Dec 2026, "it can be 3 phase / 4C+E", mock-ups 12 and 13):** Flat TPS: 2C+E or 3C+E. Orange circular: 2C+E, 3C+E or 4C+E (marked "3 phase"). Building wire: colour, no cores. Solar DC: single or twin. Data: Cat 6 or Cat 6A. Then size (1.5 to 35 or Custom) and how much. Custom on cores too. The Stock match must agree on cores as well as size: 6 mm 2C+E and 6 mm 4C+E are never swapped, and Stock's own spellings all count as the same ("4 Core & Earth", "4C&E", "4C+E").
- Breaker and Isolator ask 1, 2, 3 or 4 pole the same way (3 pole marked "3 phase").
- **How many** says what Stock counts that part in today, as words only: conduit and duct "how many lengths", cable "how many metres", the rest a number. The switch between lengths and metres comes with item 203.
- **What goes to Stock** is what goes today for the same number typed by hand. No sum is done here.
- Edit tiles: each person drags, removes and adds their own, and changes a tile's sizes. Saved on their login (`profiles.ui_prefs.gear_tiles`, no migration), Back to standard restores the starting set.

**Pick from a list on tasks:** the same tiles go into Add task (item 201), where they only write a line and never touch Stock.

**Done means:**
- Gear used, Say it: "18 metres of 6 mil 4 core and two 20 amp RCBOs": two lines come back, 18 m and 2. Later type "two more 20 amp RCBOs": the line says 4. At clock-out say "used four RCBOs": it still says 4.
- Cable, Orange circular, 4C+E, 6: only 4 core items are offered from Stock, never the 2 core one.
- Add 2 lengths of 25 solar conduit, 18 m of 2.5 flat and an RCBO with the tiles, and the same three by hand on another job: the two saved reports, POs, job costs and counts are the same.
- Gear used, Conduit, 25, Solar, 2, Add: the Stock item is on the report. Conduit, Custom, 63: "63 mm conduit" is on it as New. Remove a tile on the phone: it is gone on the laptop too, and only for that person.
- Nothing in `supabase/` or `netlify/` is changed by the PR.
- Save on bad signal twice: stock comes off once.
- Type in the gear box with What did you do already written: its words are unchanged.
- Add task, Pick from a list, Conduit 25, 2 lengths: the line is on Before you leave and Stock has not changed.

Overlaps: item 169 (Jasper, on `staging`): starts from its copy. Items 201 and 197 first. Items 203 and 198 (Jasper) change the same file after this one.

Touches: `public/js/site-report.js`, `public/js/say-it.js`, `public/js/task-panel.js`, `public/js/job-onsite.js`, new `public/js/gear-tiles.js`, `public/js/gear-words.js`, `public/css/gear-tiles.css`, `scripts/gear-words-check.js`, `scripts/check.js`

Kind: feature into `staging`; migration no; money, stock and payroll no (the save is not touched).

Size: 2 to 3 hours of chat build time, one PR.

Test on staging: staff@staging.test on a phone, a job, Gear used: type "18 metres of 6 mil 4 core and two 20 amp RCBOs", then Cable from the tiles. Complete it, then as admin look at the job's cost and the van's count. Needs the `anthropic` key on the test site, and `assemblyai` for voice; the tiles work without.

Simpler: nobody has to know what Stock calls a part. Adds no switch.

Best model: Opus 5.6, effort high, because it is screens on top of a save that already works.
