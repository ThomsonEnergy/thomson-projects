# 135. Materials from a PO with no stage show on the job's stage cards

**Status:** Planned 9 Dec 2026, waiting on yes.

**Stage:** waiting on you

Found 9 Dec 2026 on J7081 (owner: "the actual cost doesn't appear to show the materials").

**Summary:** A PO raised with no stage costs its lines to the job but to no stage, so on a job with two or more stages the stage cards show almost no materials while the job total is right

**What happens now.** `job_material_costs` returns one row per stage and one row with no stage. `jobApplyMaterialCosts` (`public/js/project-money.js`) gives the no-stage figure to the stage only when the job has one stage. J7081 has two (Battery and Backup, Switchboard RCBOs): PO2079 carried a stage and shows $249.92 on it; PO2026, PO2050, PO2065 and PO2080 carried none, so about $6,200 sits on the job and on neither card.

**Plan (to confirm with the owner).**
1. Create PO on a job with more than one stage asks for the stage (one pick, required); a job with one stage fills it in by itself.
2. The job's Summary shows a "Not on a stage" materials line when there is any, with each PO named and one tap to put that PO on a stage (moves what it costed too).
3. J7081: put PO2026, PO2050, PO2065 and PO2080 on the stages the owner names.

**Touches:** `public/js/project-money.js`, `public/js/po-lines.js`, `public/js/supabase-client.js` (Create PO panel), a small database function to move a PO's costed lines to a stage (migration).

**Overlaps (checked 10 Dec 2026):** PR 779 (`claude/brave-turing-smadcj`, a fix into `main`) edits the Create PO code in `public/js/supabase-client.js` and bumps its `?v=` on every page: build this only after 779 has merged, on a branch cut from it. Item 136 (`claude/negative-material-amounts-u5fdum`) shares no file but holds migration 20270104000000 and item 133 holds 20270103000000: this item takes 20270105000000.

