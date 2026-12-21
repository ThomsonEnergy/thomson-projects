# Environment variables and keys

Names only. Values never go in the repo, in chat, or in a commit.

## Netlify (Site settings > Environment variables)

| Name | What it's for | Contexts |
|---|---|---|
| `SUPABASE_URL` | Supabase project URL used by functions | Production: live. Branch deploys / previews: staging branch URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side admin access for functions (bypasses RLS) | Production: live. Branch deploys / previews: staging branch key |
| `SUPABASE_ANON_KEY` | Public anon key. Optional in production (falls back to the live key in code). In other contexts it is required: `scripts/write-config.js` swaps it into the browser build and functions use it | Branch deploys / previews: staging branch anon key |
| `DEV_MODE_PASSWORD` | Unlocks Dev Mode (`verify-dev-mode.js`) | All |
| `INTERNAL_FUNCTION_SECRET` | Shared secret for calls between this site's own functions (the Gmail sync starting a background worker, warm-pdf, chat-ai-sweep, the invoice PDF refresh after a payment). Sent as the `x-internal-secret` header, checked by `requireInternal()` in `netlify/functions/_shared/require-internal.js`. Optional since 21 Dec 2026: when it is not set the functions work the secret out from `SUPABASE_SERVICE_ROLE_KEY` (the same on both ends, never sent to the browser), so the check is always on. Set it only to use a value of your own: any long random string, the same value in every context | All |
| `GITHUB_TOKEN` | Writes `BUGS_AND_UPDATES.md` to the repo (`sync-bugs-to-repo.js`); reads the backlog docs, the open pull requests and their `check` result for the Build board (`get-build-board.js`). A fine-grained token needs Contents read and write, Pull requests read and Checks read, or the PR ticks go grey | Production |
| `SERVICEM8_API_KEY` | Legacy SM8 functions and the SM8 import fallback | Production |
| `PDF_KEEP_BROWSER` | Optional PDF function tuning flag | Optional |
| `URL`, `DEPLOY_URL`, `CONTEXT` | Set by Netlify automatically | Automatic |

**Staging rule:** branch deploys and deploy previews must have the three `SUPABASE_*` values set to the staging branch, or they will read and write live data. Scheduled functions only run on the production deploy.

## Supabase `api_keys` table (Settings page in TEops, admin only)

Integration credentials live in the database, not env vars, read through `getIntegrationKey()` (`netlify/functions/_shared/get-integration-key.js`). A `<NAME>_API_KEY` env var is only a fallback.

Keys: `anthropic`, `assemblyai`, `abr_guid`, `servicem8`, `pylon`, `photoroom` (the picture editor's automatic cut-out, optional), `xero_client_id`, `xero_client_secret`, `xero_webhook_key`, `xero_bills_push` (`on` turns on the 15-minute push of approved supplier bills to Xero, item 83 part C; absent = off), `google_client_id`, `google_client_secret`, `google_refresh_token`, `google_history_id`, `google_oauth_pending_state`, `airwallex_api_key`, `airwallex_client_id`, `airwallex_webhook_secret`, `formbay`, `formbay_username`, `formbay_password`, `formbay_webhook_secret`, `vapid_public_key`, `vapid_private_key`, `apns_key_id`, `apns_team_id`, `apns_private_key` (Apple push for the TEgo iPhone app, see `docs/IOS_APP.md`).

The staging branch starts with an empty `api_keys` table, so Xero, Gmail, Airwallex, Formbay and push do nothing there. That is deliberate: staging can never email a customer or post to the live Xero. Add sandbox keys to staging only when testing that integration.

Future (not built): Twilio (`twilio_account_sid`, `twilio_auth_token`, `twilio_number`), speech-to-text provider, weather API.

## Claude Code cloud environment (claude.ai/code > environment settings)

| Name | What it's for |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Supabase CLI login (personal access token from supabase.com/dashboard/account/tokens) |
| `SUPABASE_PROJECT_REF` | Project the CLI links to. **Default to the staging branch ref `jpmaudhhsahjhnrufzez`.** Use the live ref `ziakpklnzkbbjjnqgkmz` only for an approved production migration |
| `SUPABASE_DB_PASSWORD` | Database password for the linked project |

`scripts/cloud-setup.sh` uses all three to link the CLI. Without them it still installs everything and runs `npm run check`.

## GitHub Actions secrets (TEgo iPhone app builds)

Repository > Settings > Secrets and variables > Actions. Only needed for the "Upload to TestFlight" run of `.github/workflows/tego-ios.yml`; the normal compile check needs none.

| Name | What it's for |
|---|---|
| `APPLE_TEAM_ID` | Apple Developer Team ID |
| `ASC_KEY_ID` | App Store Connect API key ID (Admin access) |
| `ASC_ISSUER_ID` | App Store Connect API Issuer ID |
| `ASC_KEY_P8` | The whole App Store Connect API .p8 key text |
