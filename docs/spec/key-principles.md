# Key principles

- Numbering is internal Postgres counters, independent of Xero.
- Run migrations before or with the deploy.
- Settings-driven values, not hardcoded.
- Credentials in `api_keys` (via `getIntegrationKey()`) or Netlify env vars, never in code.
- New tables: fast RLS (`(select auth.uid())`), one policy per action, index every FK.
- Sliders: no full re-render on drag; waterfall redistribution.
- Review before save for anything AI enters.
- Keep screens simple; small learning curve.
- "Admin can change it, the user can't" needs a BEFORE UPDATE trigger, not just RLS.
- Compress every image (`compressImage()`).
- Every build goes through the software factory (`docs/SOFTWARE_FACTORY.md`, 27 Oct 2026): own branch, code in the right place, proof with before and after screenshots, PR template, weekly cleanup. `npm run check` fails on new dead code and on a page over its weight budget.
