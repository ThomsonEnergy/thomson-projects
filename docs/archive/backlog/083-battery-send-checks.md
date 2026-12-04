# 83. Battery send checks: accreditation by class, battery named on the quote, no Pylon on Battery proposals (bug, owner's yes 13 Nov 2026, LIVE straight to `main`)

**Summary:** Battery send checks: GCBS accreditation by class code, battery named on the quote's lines, no Pylon on Battery proposals

**Status when moved to the archive:** Fixed and LIVE 13 Nov 2026

**High lead time:** N · **Depends on:** None

Q1017 (a battery-only quote) was held back by two wrong checks. **Accreditation:** the check looked for "battery" in a licence name, so Jasper's "Solar Accreditation Australia - GCPV & GCBS Design & Install (Full) Accreditation" was missed. Owner: GCBS is batteries, GCPV solar, SAPS off-grid (`docs/BUSINESS_FACTS.md`). `accreditationFlags()` in `_shared/solar-compliance-rules.js` now matches the class code (battery checks need GCBS; the solar handover check needs GCPV plus an electrical licence) and is shared by `check-solar-compliance.js` and `create-default-job-tasks.js`, which each had their own copy. **Battery make and model:** passed only with a battery pulled from Pylon or a linked Pylon design; it now also passes when a stage line names the battery with a model or size figure (not labour; a bare "Battery" still fails). **Battery proposals** no longer show the Pylon card or the "No Pylon link" note on step 3 (`TEMPLATE_INFO.battery.showPylon` false), and the proposal's "About the battery" paragraph shows on every Battery proposal, not only when the battery came from Pylon. Touches: `_shared/solar-compliance-rules.js`, `check-solar-compliance.js`, `_shared/create-default-job-tasks.js`, `public/js/template-questions.js` (`?v=8` on `project.html`, `new-project.html`, `my-day.html`), `public/quote.html`.
