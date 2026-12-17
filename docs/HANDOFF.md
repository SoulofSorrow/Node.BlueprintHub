# Handoff (2026-12-16)

## Done
Milestone 1 (core site) and Milestone 2 (social). 44 tests, type check and load test pass.
Checked in the browser for M2: blueprint page, diff, notifications, library, collection, search, home, embed,
save as image (download intercepted, PNG produced), mobile width and light theme.

## Not verified
- Docker build (Docker not installed on this PC).
- Google sign-in (needs the owner's OAuth client).
- Real SMTP delivery.
- Animation, Behavior Tree, Niagara, MetaSound and PCG rendering, summaries and thumbnails (no real samples yet).
- Discord preview card and embed on a real public host (needs a public `BASE_URL`).
- "Needs engine X" detection rules: written from knowledge of the text format, not checked against real
  pastes from each engine version.
- Fullscreen (needs a real click in a normal browser).

## Next
- Own graph viewer: `docs/VIEWER_PLAN.md`. Do not open `public/vendor/` while building it.
- M3 API + MCP, then M4 UE plugin (separate local repo, UE 5.6-5.9, versions later). See `FEATURES.md` and `docs/PLAN.md`.
- M3: call the functions in `src/functions/`; reads go through `getBlueprint`, `search` or `curatedList`.
  New writes need rate limits per API key.
- Owner to review terms and privacy drafts, set `DISCORD_URL` and `CONTACT_EMAIL`, and choose a licence for this repo.

## Gotchas
- `public/vendor/graph-render/render.js` is MIT-licensed (keep its LICENSE), minified and unmodified; all use goes through `public/js/graph-viewer.js`.
  "Save as image" clicks the viewer's own menu button.
- Sample graphs: `test/fixtures/`.
- Git Bash on Windows rejects very long heredoc commands; write files with the editor tool.
- `npm run dev` restarts on source changes; wait a few seconds before reloading a page.
- `DATA_DIR/media` holds blueprint images; back it up with the database.
