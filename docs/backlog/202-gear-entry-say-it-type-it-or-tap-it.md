# 202. Gear entry: say it, type it or tap it, in the Site report

**Status:** Planned 23 Dec 2026 (Cooper), split from item 197. Waiting on his yes. Build 4 of 4, in one chat with item 198.

**Stage:** waiting on you

**By:** Cooper

**Summary:** Part 2 of the Site report takes plain words, voice, label photos or quick tiles, asks for cores and sizes, and turns metres into the unit Stock counts in

**Cooper builds this one, on Opus (Cooper, 23 Dec 2026: "could I complete the gear entry build. Jasper is busy and if opus can handle it then I'll get it done").** This is his own exception, for items 202 and 198 only, to the rule in `CLAUDE.md` that money work is Jasper's on Fable. It sets what comes off stock and what a job is charged, so:
- The sum that turns metres into Stock units is one function on the server with its own tests, checked against every Stock item before it goes live. If an item's length is not in its name, the line is flagged for the office, never guessed.
- The report's own save, the stock take and the job cost (`site_report_save`, item 169) are used as they are. No second copy.
- That sum, the "adds to the line" rule and item 198's database function are built at effort `max`, then read by a fresh reviewer who did not write them.
- Backup before the production migration. The reply at the end names what ran on Opus, so Jasper can look over it later on Fable.

Item 197 puts the Gear used button on the job page. This item changes what part 2 of the report looks like once open, from that button and at clock-out. Mock-ups: `docs/mockups/197/final-2-phone-tasks-and-gear.webp`, picture 6.

**Typing, voice and photo come first (Cooper, 23 Dec 2026: "I'd like to prioritise the text box and voice entry and photos", mock-ups 8 and 14):** part 2 opens with one text box, then two big buttons, Say it and Photo. The tiles are one closed line underneath, "Or pick from a list".
- The box takes plain words ("18 metres of 6 mil 4 core, two 20 amp RCBOs and a box of saddles") or a part name, which still lists Stock matches as they type. Say it puts the words in the same box. Both use the report's own voice and sorting (`site-report-read.js`), and come back as separate lines.
- Only what is not clear is asked (size, cores, how many), as buttons to tap. The buttons are the same choices as the tiles, so there is one list of sizes, not two.
- Photo is the label photo that is there now. Several labels in a row, one line each.
- Lengths or metres, cable cores and the Stock unit sum below apply to a typed or spoken line the same as a tile.
- Two things to change in the sorting for use through the day: it now skips a part already on the report, so "two more RCBOs" at 2 pm would be lost: a new entry adds to the line. And at clock-out, talking through the day must not add gear already logged: that is shown as "already on the report", with one tap to add it as extra. A gear entry never writes over What did you do.
- No signal: the words stay in the box on the phone and are sorted when there is signal; voice needs signal, typing and the list do not.

**Quick tiles, the second way in (Cooper, 23 Dec 2026, mock-ups 8 to 11):** closed until tapped, under the box, Say it and Photo. There from Gear used and at clock-out. Places, the drum question and Save stay as they are.
- Tiles to start with: Conduit, Saddles, Cable, RCBO, Breaker, Isolator, GPO, Switch, Light, Junction box.
- Tap one, then pick what it is: common sizes (Conduit 20, 25, 32, 40, 50) or Custom, then only the choices that matter for that part (kind, curve, poles, gangs, colour), how many, and from where. The size is never picked for them, so a wrong one is not added by habit.
- The picks find the real Stock item: one match is used, several are listed to choose from, none goes in as a typed part, the way the report does it now (New, office will price it). It is always named the same way ("25 mm solar conduit"), so the same part is not made twice. Stock today (322 items) has 8 conduit, 7 RCBO, 13 breaker and 27 GPO or socket items but only 25 and 40 mm conduit and one saddle, so some picks start as New.
- **Cable asks for the kind first, then what fits it (Cooper, 23 Dec 2026, "it can be 3 phase / 4C+E", mock-ups 12 and 13):** Flat TPS: 2C+E or 3C+E. Orange circular: 2C+E, 3C+E or 4C+E (marked "3 phase"). Building wire: colour, no cores. Solar DC: single or twin. Data: Cat 6 or Cat 6A. Then size (1.5 to 35 or Custom) and how much. Custom on cores too. The Stock match must agree on cores as well as size: 6 mm 2C+E and 6 mm 4C+E are never swapped, and Stock's own spellings all count as the same ("4 Core & Earth", "4C&E", "4C+E").
- Breaker and Isolator ask 1, 2, 3 or 4 pole the same way (3 pole marked "3 phase").
- **Lengths or metres (Cooper, 23 Dec 2026, mock-ups 9, 12 and 13):** How much has a switch with the units that fit the part: conduit and duct lengths or metres, cable metres or whole roll, saddles and fixings each or box, everything else just a number. It opens on the unit that person last used for that tile, and the other shows underneath ("6 m, same as 1.5 lengths of 4 m"). The report shows what they typed.
- **The app turns it into the unit Stock counts in, before the save.** Stock is mixed today: 25 mm conduit is counted by the 4 m length, "2.5mm2 flat 100M" by the roll (8), "50mm Aluminium XLPE Per Metre" by the metre (600), and no cable is set to the Cable (by the drum) kind. Typing 18 against a roll item takes 18 rolls and costs the job 18 rolls, which the report allows now. The length is read from the item's name (4 Metre, L4M, 100M, Per Metre); where the name does not say, the line is flagged for the office, never guessed. The part lengths of the matched items are listed for Jasper to check once before it goes live, because they set job costs.
- Edit tiles: each person drags, removes and adds their own, and changes a tile's sizes. Saved on their login (`profiles.ui_prefs.gear_tiles`, no migration), Back to standard restores the starting set.

**Stock items whose name does not say how long they are (production, read only, 23 Dec 2026), for Cooper to answer:** the two "2 Core 4mm Solar DC Cable Tonglin", "IDEAL-BSG4MMDCTWINSOLAR", "CBL16XLPE" and "40mm duct with divider". The build lists every cable, conduit and duct item with the length it read, for one check before go live.

**Pick from a list on tasks:** the same tiles go into Add task (item 201), where they only write a line and never touch Stock.

**Done means:**
- Gear used, Say it: "18 metres of 6 mil 4 core and two 20 amp RCBOs": two lines come back, 18 m and 2. Later type "two more 20 amp RCBOs": the line says 4. At clock-out say "used four RCBOs": it still says 4.
- Cable, Orange circular, 4C+E, 6: only 4 core items are offered from Stock, never the 2 core one.
- Conduit 25 solar, Metres, 6: the report says 6 m and 1.5 comes off a 4 m item in Stock. Cable 2.5 flat, Metres, 18: 0.18 of a 100 m roll is taken and costed, not 18 rolls.
- Gear used, Conduit, 25, Solar, 2, Add: the Stock item is on the report. Conduit, Custom, 63: "63 mm conduit" is on it as New. Remove a tile on the phone: it is gone on the laptop too, and only for that person.
- A cable with no length in its name, 18 metres: the line says the office will check it, and no stock is taken for a guess.
- Save on bad signal twice: stock comes off once.
- Every cable, conduit and duct item in Stock: the length the app read matches the list Cooper checked.
- Add task, Pick from a list, Conduit 25, 6 metres: the line is on Before you leave and Stock has not changed.

Overlaps: item 169 (Jasper, on `staging`): starts from its copy, and both go live together. Item 198 (same file, same batch). Items 201 and 197 first.

Touches: `public/js/site-report.js`, new `public/js/gear-tiles.js`, `public/js/job-tasks.js` (Pick from a list), `netlify/functions/site-report-read.js`, `netlify/functions/_shared/site-report-sort.js`, `agents/prompts/site-report-sort.js` and its eval set, a new shared units file with tests

Kind: feature into `staging`; migration not expected here (item 198 has one); stock and job costs yes: backup before release. Payroll no.

Size: 3 to 4 hours of chat build time, one PR, plus item 198's 3.

Test on staging: staff@staging.test on a phone, a job, Gear used: type "18 metres of 6 mil 4 core and two 20 amp RCBOs", then Cable from the tiles. Complete it, then as admin look at the job's cost and the van's count. Needs the `anthropic` key on the test site, and `assemblyai` for voice; the tiles work without.

Simpler: nobody has to know what Stock calls a part, or how it is counted. Adds no switch.

Best model: Opus 5.5, effort max, because it sets stock and job costs (Cooper chose Opus; the screens alone are high).
