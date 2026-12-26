// Netlify asks this before every build (netlify.toml, [build] ignore): exit 0 skips the build,
// exit 1 builds. Every live build costs credits, and most merges into `main` only change notes, so
// a live build is skipped when nothing but notes changed since the commit that is live now.
//
// The live commit is read from the live site itself (live-commit.txt, written by write-config.js).
// Netlify's own CACHED_COMMIT_REF follows its build cache, so after a cancelled or failed build it
// can point past code that never went live. Anything this script is not sure of builds.
//
// Try it by hand: node scripts/skip-notes-build.js <live commit> <new commit>
const { execFileSync } = require('child_process');

const NOTES = /^(docs\/|(CLAUDE|README|BUGS_AND_UPDATES)\.md$)/;
const LIVE_SITE = 'https://projects.thomsonenergy.com.au';
// A merge starts its build within seconds. An older commit means a person pressed Deploy in Netlify
// (after changing an env var, say), and that always builds.
const MERGE_MINUTES = 10;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).trim();

function build(why) {
  console.log(`skip-notes-build: building, ${why}`);
  process.exit(1);
}

function compare(live, next) {
  // --no-renames lists a file moved into docs/ under its old name too, so moving code out still builds.
  const files = git('diff', '--name-only', '--no-renames', live, next).split('\n').filter(Boolean);
  if (!files.length) build('no files differ from the live commit');
  const code = files.filter((f) => !NOTES.test(f));
  if (code.length) build(`${code.length} file(s) are not notes, first ${code[0]}`);
  console.log(`skip-notes-build: skipped, only notes changed since ${live.slice(0, 8)} (${files.length} file(s))`);
  process.exit(0);
}

async function main() {
  const [byHandLive, byHandNext] = process.argv.slice(2);
  if (byHandLive && byHandNext) return compare(byHandLive, byHandNext);

  if (process.env.CONTEXT !== 'production') build('not a live build');
  const next = process.env.COMMIT_REF || git('rev-parse', 'HEAD');
  const minutes = (Date.now() / 1000 - Number(git('show', '-s', '--format=%ct', next))) / 60;
  if (!(minutes < MERGE_MINUTES)) build('started by hand, not by a merge');

  const res = await fetch(`${LIVE_SITE}/live-commit.txt?t=${Date.now()}`, { signal: AbortSignal.timeout(10000) });
  const live = res.ok ? (await res.text()).trim() : '';
  if (!/^[0-9a-f]{40}$/.test(live)) build('the live site does not say which commit it is on');
  return compare(live, next);
}

main().catch((err) => build(`could not compare with the live site (${err.message.split('\n')[0]})`));
