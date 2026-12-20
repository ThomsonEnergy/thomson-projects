# 155. Who built what: names on the Build board, open pull requests

**Status:** Built 17 Dec 2026, on `staging`, waiting for release night. No migration. Spec A42.

**By:** Jasper

Owner (17 Dec 2026): Cooper is to build through his own Claude Code chats with the owner's full say, "so that we know who did what" and "we're not stepping on each other's toes". The rule is `CLAUDE.md`, "Two people build"; his setup is `docs/CLAUDE_CODE_SETUP.md` (both live 17 Dec 2026, PR 893).

## What was there

Chats are private to each person. The Build board showed every item but not whose chat had it, and work a chat had pushed but not merged was nowhere on it.

## Built

1. **`**By:** <first name>`** under the Stage line of a backlog item: whose chat is building it. `/new-feature` writes it when the branch claims the item. `npm run check` fails when an item that is `building` or `on staging` has none, so it cannot be forgotten. `npm run docs` writes a By column into both indexes.
2. **The board shows the name** as a chip on the card in every column, and the search box finds a name.
3. **Open pull requests card** in the Building column: every open PR read from GitHub on each load (number, title, draft, which branch it goes into), with the name from the PR's own `Built for:` line or else the GitHub login that opened it. Tap one for its description. So each person sees what the other's chats have pushed before anything merges, with nobody writing anything.
4. The PR template has the `Built for:` line; the seven items already building or on staging are marked Jasper.

## Done means

1. Office > Build board: cards in Building and on staging show "Jasper".
2. Type a name in the search box: only that person's cards and pull requests stay.
3. The Building column has an Open pull requests card; tap a row and its description opens.
4. Remove the By line from an item that is building and run `npm run check`: it fails and names the file.

Touches: `build-board.html`, `get-build-board.js`, `build-board.js`, `docs-index.js`, `pull_request_template.md`
