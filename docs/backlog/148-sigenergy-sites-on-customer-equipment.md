# 148. Sigenergy sites live on Customer equipment (Sigen Cloud API, no Node-RED)

**Status:** Researched 15 Dec 2026, waiting on the owner to apply for Sigenergy developer access.

**Stage:** waiting on you

The step is in `docs/OWNER_TODOS.md`. The detailed plan is written once the key arrives and the open questions below are answered from the real documents.

**Summary:** TEops reads every Sigenergy site straight from Sigenergy's cloud and shows it on the customer's equipment (Assets): online or not, battery level, faults. A fault raises itself on the job. No Node-RED, no box on site.

Owner, 15 Dec 2026: "so no node red needed? Just straight sig api into teops same as VRM api and we could see each site and link it to the customer assets tab".

**What the research found (community write-ups of the official API, 15 Dec 2026; the official portal could not be opened from a cloud session, so check every point against it):**
- **There is an official API.** Sigen Developer Portal, `developer.sigencloud.com`. Sign in with the mySigen login, create an application, Sigenergy reviews it by hand (a few days; one source says an invitation code from Sigenergy is needed). Approval gives an AppKey and AppSecret.
- **Australia has its own host:** `openapi-aus.sigencloud.com` (push broker `mqtt-apac.sigencloud.com:8883`).
- **Calls seen working:** log in with the key (`POST /openapi/auth/login/key`, token lasts about 12 hours), list systems (`GET /openapi/system`), live figures for one system (`GET /openapi/systems/{id}/energyFlow`: solar, grid, battery, load, battery level), 5-minute history, alarms.
- **Each system is onboarded once** (`POST /openapi/board/onboard` with the system ID). The system owner gets an email and must click it before data flows; the link expires after a few days.
- **Slow by design:** about 1 request per endpoint every 5 minutes. Fine for a health line and alarms, not for a live dashboard. Faster data and alarms come by push (MQTT), which needs an always-on listener that TEops does not have.
- **Never turn on "Use in VPP Dispatch"** on the application: it locks the site's operating mode. TEops only reads; no control calls in this item.
- **VRM:** TEops has no Victron VRM link today (checked the code, 15 Dec 2026). VRM's API is public and well documented (a token on our VRM account lists every installation, with alarms), so it can be built the same way and share the same screens. Worth doing both in one design.

**Open questions (answer from the portal once access is granted):**
1. Does our installer account see the whole fleet in one call, or is every site onboarded one by one with the owner's click?
2. Is there a REST alarms call we can poll, or do alarms only arrive by push?
3. The real limits and any cost.
4. Do Sigenergy's terms allow an installer to hold this data for servicing?

**Outline (to be planned properly later):**
1. Key in the `api_keys` table. A scheduled Netlify function polls every 15 minutes, all on the server.
2. Each Sigenergy asset in `customer_assets` holds its Sigen system ID. Matched by itself where it can be (serial number or site address), otherwise picked once from a list. New installs get it at commissioning.
3. Customer equipment page and the job's Assets tab show one health line per system: online, battery level, last fault, last heard from.
4. A fault or a site offline for a set time raises itself: a red line on Home and a task on the job (J number). No one has to go looking.
5. Second slice: Victron sites through VRM on the same screens.

**Not in this item:** Node-RED or anything on site; controlling a system; RAPTOR skids with no internet (local Modbus, separate idea if ever needed).

Touches: `assets.html`, `public/js/assets.js`, `project.html` (Assets tab hooks only, no new inline code), `home.html`, new `netlify/functions/sigen-sync.js`, new `netlify/functions/_shared/sigen-client.js`, `netlify.toml`, `settings.html` (key entry only), migration (new columns on `customer_assets`, a readings table)
