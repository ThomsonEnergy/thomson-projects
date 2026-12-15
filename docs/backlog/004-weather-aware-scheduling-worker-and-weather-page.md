# 4. Weather-aware scheduling worker and Weather page

**Status:** Design agreed 28 Oct 2026, not started, waiting on yes.

**Stage:** waiting on you

**Summary:** Weather-aware scheduling worker and Weather page

**Status in full (as written 3 Dec 2026):** Not started

**High lead time:** N · **Depends on:** Job lat/long (not stored today), work type field

**Was headed:** Weather-aware scheduling worker and Weather page (design agreed 28 Oct 2026, build waiting on the owner's yes)

### Design agreed 28 Oct 2026
- **Source:** Willy Weather API (BOM forecasts and BOM warnings, pay per call). Key in `api_keys` (`willyweather`), read with `get-integration-key.js`. Open-Meteo only if hourly detail proves thin.
- **No twice-daily pull of every job.** Forecasts are fetched on demand (opening the Weather page, the schedule week view, or dropping a job on a day) and cached per Willy Weather location for 3 hours in a `weather_cache` table (location id, fetched_at, forecast json, warnings json). Jobs that resolve to the same Willy Weather location (suburb or town, BOM's own grouping) share one forecast; no 50 km radius maths. A call takes roughly half a second through the Netlify function.
- **One morning sweep** (`sweep-weather.js`, 6am Sydney, pg_cron) over jobs booked in the next 3 days, so a change (rain chance jumps, wind or heat warning) pushes "Thu J7006 roof install now 80% chance of 15mm, suggest swapping with indoor J7010" to the booker and the ops manager. This is the only scheduled pull. Tens of calls a day at most.
- **Job lat/long:** `projects.lat`, `projects.lng`, `projects.weather_location_id` saved from the existing Google Places autocomplete on the job address (`project.html` `p-address`, add `geometry` to the fields) and backfilled once by geocoding existing addresses.
- **Weather page** (`public/weather.html`, Team menu, every signed-in user): search a job (J number, client or address, the same picker as elsewhere) or type a suburb, and it shows that area's 7-day forecast (rain chance and mm, wind, min and max, UV) with BOM warnings on top, rain/wind/heat flags against the roof and heat limits from Settings, and the jobs booked there in the next 7 days. Defaults to the user's next booked job. Pull to refresh re-fetches past the cache.
- **Job Schedule tab** (owner, 28 Oct 2026, phase 1): each booked day in the job's Schedule tab (`js/job-schedule.js` on `project.html`) shows that day's forecast for the job's site (icon, rain chance and mm, wind, max) with a rain/wind/heat flag against the Settings limits, from the same cache. A "Full forecast" link opens the Weather page on that job.
- **Schedule page:** rain/wind/heat icon per day on `schedule.html`, from the same cache (phase 2).
- **Phases:** 1 lat/long plus Weather page plus job Schedule tab forecast plus cache (ships alone); 2 schedule page icons plus morning sweep plus alerts; 3 booking guard through the scheduling agent (suggestions only).

Touches: `public/weather.html` (new), `netlify/functions/weather-forecast.js` (new, `requireActiveUser`), `netlify/functions/_shared/weather.js` (new), `netlify/functions/sweep-weather.js` (new, phase 2), `public/project.html` (save lat/lng), `public/js/job-schedule.js` (forecast per booked day), `public/schedule.html` (phase 2), `public/settings.html` (thresholds, phase 2), `public/js/supabase-client.js` (nav item), one migration (`projects.lat`, `lng`, `weather_location_id`, `weather_cache` table with fast RLS, pg_cron in phase 2). Overlaps: none on main or staging; item 37 touches `settings.html` later (phase 2 only). Kind: feature (into `staging`); migration yes; money, stock, RLS or payroll: RLS yes (new table). Size: phase 1 medium, phase 2 medium. Test on staging: any staff login, Team, Weather, search J7006, see the 7-day forecast and the booked jobs; needs a Willy Weather key in the staging `api_keys`. Best model: Opus 5.5, effort high, because it is a feature build with a known design and one small migration.


**Goal:** flag rain, wind and heat risk on each booked job's site and stop outdoor work being booked on bad days. Small worker reporting to the ops manager, feeding the scheduling agent.

### How it works
- Per-site forecast from job lat/long.
- Work type on each job (or stage): Outdoor / Roof / Indoor. Roof and solar also check wind and extreme heat (safety).
- Checks each morning and midday (editable).
- **Notify on change only:** e.g. "Thu J7006 roof install now 80% chance of 15mm, suggest swapping with indoor J7010." Uses existing Web Push.
- **Booking guard:** scheduling agent avoids outdoor/roof work on high-risk days. Suggestions only, a human confirms.
- Rain/wind/heat icon per day on `schedule.html`.

### Horizon
- 1 to 3 days: act on it. 4 to 7 days: early warning. 7+: never acted on automatically.

### Admin settings
Rain probability % and mm, wind limit for roof (km/h), heat limit for roof (°C), check frequency, who gets notified.

### Data source
Open-Meteo (includes BOM model data; check commercial terms) or Willy Weather API (paid, AU-focused). A few dollars a month.

28 Oct 2026 recommendation (waiting on the owner's yes): **Willy Weather API** first. BOM forecasts for 17,000 Australian locations plus official BOM warnings in the same API, pay per call (our volume is roughly 2,000 calls a month, a few dollars at most; confirm on their cost calculator, the published rates are old), lat/long resolved to a location ID with one search call. Open-Meteo (BOM ACCESS-G and other models, hourly, 16 days, fixed monthly commercial fee, free tier is non-commercial only) as the second source if Willy Weather's hourly detail is thin. Ruled out: Early Warning Network (earlywarningnetwork.com.au), a quote-priced alerting service for councils, mines and insurers; we need a per-site forecast feed, not meteorologist alerts. BOM direct feeds: free but FTP/XML, not for third-party API use, and the 2025 site rebuild broke integrations.

**Dependencies**
- **Job lat/long is not stored today** (only `leads` has lat/lng). Build: save coordinates from address autocomplete on jobs, backfill existing jobs by geocoding. Shared with item 6 geofence.
- Work type field on jobs/stages (new).
- Weather alerts can ship before the scheduling agent.

**Open questions**
- [ ] Open-Meteo vs Willy Weather
- [ ] Default thresholds (what does the crew actually work in?)
- [ ] Work type per job or per stage?
- [ ] Notify the crew directly, or just Jasper and the site supervisor?
