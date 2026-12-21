# 3. Native iPhone app (TEgo, Capacitor)

**Status:** Stage 1 built, never sent to Apple. Apple membership on (21 Dec 2026): owner doing the setup steps. Rename to TEops waiting on yes.

**Stage:** waiting on you

**Summary:** Native iPhone app (TEgo, Capacitor)

**Status in full (21 Dec 2026):** Stage 1 built and compiles (last built 18 Oct 2026), never signed or sent to Apple. Apple Developer membership is on (21 Dec 2026): the owner is doing the setup steps in `docs/IOS_APP.md`. Rename to TEops planned below, waiting on yes.

**High lead time:** Y · **Depends on:** Apple Developer enrolment approval, then `docs/IOS_APP.md` setup; offline sync design for stage 2

**Was headed:** Native iPhone app (Capacitor wrap)

**Today:** stage 1 built 18 Oct 2026 as **TEgo** (`tego-app/`, bundle ID `au.com.thomsonenergy.app`): loads the live site, native Apple push, black icon, cloud builds on GitHub. Waiting on Apple to approve the Developer account before it can be signed and installed. Setup steps, how it works and known gaps: `docs/IOS_APP.md`. Browsers keep the PWA and web push.

**Stage 1 decisions:** load the live site rather than bundling pages (one codebase, instant updates; bundle when offline mode is built); iPhone only, portrait; GitHub Actions on macOS for builds (free on this public repo), no Mac needed. Name TEgo can change any time; the bundle ID cannot.

**Decision:** wrap the existing web app with Capacitor, no rewrite. iOS only (whole team on iPhone). Keep the web app Capacitor-ready.

### Rename to TEops (owner, 21 Dec 2026: "we just call it teops too. Don't worry about Tego"), waiting on yes

One name everywhere, done before the first upload to Apple (after it, renaming the build workflow would reset the build number Apple needs to keep rising).

- The name a person sees: under the icon and in iPhone Settings (`capacitor.config.json`, `Info.plist` and its four permission sentences), the no-internet page, the two "turned off for TEgo" messages, the two labels on Settings > API Keys.
- The names in the code: folder `tego-app/` becomes `teops-app/`, workflow `tego-ios.yml` becomes `teops-ios.yml` ("TEops iOS"), `window.TEgoNative` becomes `window.TEopsNative`, the user agent marker `TEgoApp` becomes `TEopsApp`.
- Unchanged: the bundle ID `au.com.thomsonenergy.app` (it has no "tego" in it).
- At Apple: App Store Connect name `TEops` (if taken, `TEops Thomson Energy`), SKU `teops`. The app ID description and push key name are labels only the owner sees.

Done means: (1) Settings > API Keys says "TEops iPhone app"; (2) GitHub > Actions shows "TEops iOS" and its compile run on the PR is green; (3) a search of the repo for "TEgo" finds nothing outside `docs/archive/`; (4) on the first TestFlight install the icon says TEops (proved at step 8 of `docs/IOS_APP.md`).

Touches: `supabase-client.js` (the `notifications.js?v=` line, so its own `?v=` on every page), `settings.html` (two labels), `public/js/notifications.js`, `public/js/native.js`, `public/js/save-app-step.js`, `netlify/functions/_shared/push.js` and `apns.js` (comments), `tego-app/` (renamed to `teops-app/`), `.github/workflows/tego-ios.yml` (renamed), `README.md`, `docs/IOS_APP.md`, `docs/ENV_VARS.md`, `docs/EXTERNAL_ACCOUNTS.md`, this item and items 2 and 7, spec A38 and the overview. No migration.

**Before Apple's review (step 9):** the reviewer needs a login to look around, so a restricted review login has to exist on live by then. The first TestFlight install is also the first run on a real iPhone (login, photos, push, the security headers of item 15): expect a round of fixes.

### What native unlocks
- **Offline (main reason):** on-device SQLite iOS won't clear, proper photo file storage, background upload/sync after the app closes.
- **Push:** more reliable than web push; needed for team chat replacing WhatsApp.
- **CallKit + PushKit:** TEops calls ring like normal phone calls, even when locked (item 7).
- Home screen widgets, Siri App Intents. **iOS 27.3 (developer preview 3 Nov 2026) opens Siri to apps properly:** an app lists its actions through App Intents, Siri runs them and chains them ("App Skills") without the person naming the app, and can read what is on the app's screen. TEgo would declare Ask Sparky, Send a chat message and Open job, all calling the item 2 function. Needs a small Swift file in `tego-app/` and a TestFlight build; wait for the public release, early reports say support is uneven.
- Custom voice keyboard (iOS keyboards cannot use the mic, needs the "hop to the app" workaround). Lowest priority.

**Offline is still a design job:** save locally then sync: local queue, temp IDs, timestamps at the moment of action, conflict handling, chunked/retry photo uploads.

### Costs
- Apple Developer Program ~AU$150/yr, pay every year (lapsing pulls the app and risks push).
- Cloud macOS builds (GitHub Actions / Codemagic): ~$0 to $30/month.
- Private App Store listing (team only). Avoid long-term TestFlight (90-day expiry). Apple still reviews.
- Mac optional; buy (~AU$1,299 new) only if debugging gets painful.

### Sequencing
1. Web solid first: team chat, agents, offline queue pattern.
2. Capacitor wrap + native push + offline storage.
3. CallKit/PushKit for calls, widgets, Siri App Intents.
4. Voice keyboard.

**Dependencies:** Apple Developer organisation account (D-U-N-S 17 Oct 2026, enrolment submitted, Apple verifying); offline design decisions.

**Open questions**
- [x] Organisation account (D-U-N-S 17 Oct 2026)
- [x] Cloud build service: GitHub Actions (macOS runner)
- [x] Buy a Mac now or later: later, only if debugging gets painful
- [ ] Final app name (TEgo for now, can change any time)
- [ ] Offline conflicts: last write wins, or flag for review?
