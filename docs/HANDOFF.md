# Handoff (2026-12-16)

## Done
Milestone 1 (core site). 28 tests, type check and load test pass. Checked in the browser: register, paste,
viewer, resize, PNG export, light/accent theme, portal, mobile width.

## Not verified
- Docker build (Docker not installed on this PC).
- Google sign-in (needs the owner's OAuth client).
- Real SMTP delivery.
- Animation, Behavior Tree, Niagara, MetaSound and PCG rendering (no real samples yet).
- Fullscreen (needs a real click in a normal browser).

## Next
- M2 social, then M3 API + MCP, then M4 UE plugin (separate local repo, UE 5.6-5.9, versions later). See `FEATURES.md` and `docs/PLAN.md`.
- Owner to review terms and privacy drafts, set `DISCORD_URL` and `CONTACT_EMAIL`, and choose a licence for this repo.

## Gotchas
- `render.js` is minified and unmodified; all use goes through `public/js/graph-viewer.js`.
- Sample graphs: `test/fixtures/`.
- Git Bash on Windows rejects very long heredoc commands; write files with the editor tool.
