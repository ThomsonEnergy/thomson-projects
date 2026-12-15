# 146. Mandatory licences: White Card for everyone, electrical licence for electricians

**Status:** Built 16 Dec 2026, on `staging`, waiting for release night. No migration.

**Stage:** on staging

**Summary:** Anyone missing a required licence gets the red licence bar on every page until they add it; Admin sees red "No White Card" / "No electrical licence" tags.

Owner, 16 Dec 2026: "Make white card mandatory for everyone so if they don't have one it shows up red asking them to add it", "Also make electrical license mandatory for electricians", "office staff too".

## What it does

- **Who needs what:** every active person (office included) needs a White Card. Anyone whose job title says Electrician, apprentices excepted, also needs an electrical licence. Changing a title moves them in or out by itself.
- **What counts:** a licence whose name has "white card" or "construction induction" (White Card), or "electric" (electrical licence), with a number, expiry or file. A blank row never counts.
- **Red bar** (the item 144 bar): "Please add your White Card and electrical licence. Add now", no close button, opens Settings, My licences. Combines with an Ask to update request in one line.
- **My licences** lists the missing ones first, already named, with a red "Required" note. A required row left empty is not saved. Saving clears the bar.
- **Team and staff pages** show red "No White Card" and "No electrical licence" tags on each person's card.
- On the live site on 16 Dec 2026: 8 of 11 active people had no White Card, 3 electricians had no electrical licence.

Touches: `public/js/supabase-client.js` (`REQUIRED_LICENCES`, `missingLicences`, `missingLicenceTags`, `myLicenceAlerts`, `showLicenceUpdateBar`), `public/settings.html`, `public/team.html`, `public/staff.html`, `?v=` on every page.
