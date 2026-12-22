# 139. Thomson Energy Wrapped (year in numbers)

**Status:** Idea, parked 11 Dec 2026 for December 2027. Not built.

**Stage:** idea

**Why parked:** the owner: "we just post it next year because next year all of this information will be in TEops".

**Summary:** A "year wrapped" Instagram carousel (about 15 slides, 1080 x 1350, navy, blue and orange) built from TEops numbers, posted each December. Inspired by another electrical contractor's 2026 wrap the owner shared; ours uses our own look and adds solar stats they cannot show.

**Slides planned:** hours on the tools (tradie vs apprentice), most hours by person, overtime (days over 8 hours, longest day), nights away on remote jobs (`time_entries.stayed_overnight`), jobs completed, the biggest job by hours, project of the year, top cables in metres, greatest hits (downlights, RCBOs, smoke alarms, batteries, panels), kW of solar and kWh of batteries installed, STCs created, fuel (litres, fills, dollars, thirstiest vehicle: Bruce, Elliot, Smith, Walker), new to the crew, team photo and thanks.

**Why not 2026:** most of 2026 is in ServiceM8, Xero payroll and Formbay, not TEops. Checked 11 Dec 2026 (read only, production): timesheets go back to Dec 2025 but are thin before Oct 2026; Formbay data in TEops starts late Oct 2026; no fuel data at all.

**Where each number comes from in 2027:**
- Hours, overtime, overnight stays: `time_entries`.
- Jobs and biggest job: `projects`, `time_entries`.
- Cable and gear: `job_material_usage` with `materials`.
- STCs, kW, kWh: `job_stcs`, `formbay_forms`.
- Fuel: **gap.** TEops holds no fuel data. Fleet card statements would need importing (or a fuel line on each vehicle) during 2027, or the fuel slide comes from the card statements by hand.

**How to build it in Dec 2027:** first a one-off (read-only SQL on production, a page that exports each slide as PNG). If it is wanted every year, a TEops page that makes it by itself for any year. Needs the owner's OK on naming staff and clients, a team photo and one photo per highlight slide.

Touches: none yet (a one-off outside TEops); a yearly version would add its own page and read `time_entries`, `projects`, `job_material_usage`, `job_stcs`, `fleet_vehicles`.
