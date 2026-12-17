# BlueprintHub: build plan

## Context
BlueprintHub is a Node site for sharing Unreal Engine graphs. `D:\REPO\PublicREPO\Node.BlueprintHub` is empty. You chose: Fastify + SQLite, an existing MIT-licensed graph viewer with our own look, core site first, UE plugin for 5.6-5.9.

The original already has: paste/view for 7 graph types, versions and diff, public/unlisted/private, expiry, comments, tags, profiles, search, API key upload, legal pages.

## Graph viewer
- The graph viewer is our own, in `public/js/viewer/`.
- Pages reach it only through `public/js/graph-viewer.js`, which calls `mountBlueprint`.
- `render.js` is minified, so restyle through our own CSS. Node shapes stay theirs.
- Height handle (saved per user) and fullscreen button.
- Use our own logo and icons. Don't copy textures or icons out of the engine: the UE EULA limits redistributing them in a public repo.

## Milestone 1: core site (this session)

**Stack:** Node 24, TypeScript, Fastify, `node:sqlite` with FTS5 (check at startup), Eta templates, plain JS in the browser. No native builds.

**Layout** (your standard): `src/{routes,functions,libs}`, `screens/`, `public/`, `assets/`, `docs/`, `test/`, `deploy/`, plus `.env.example`, `Dockerfile`, `docker-compose.yaml`. A small `server.ts` only boots the app. Logic lives in `src/functions/` so the later API and MCP reuse it.

**Database** (`src/libs/db.ts`, numbered migrations): users, sessions, identities (Google), workspaces, projects, blueprints, blueprint_versions, tags, blueprint_tags, messages (contact/feedback), admin_log. Users carry `role` and `banned_at`; blueprints carry `hidden_at` and `deleted_at`.

**Simultaneous saves**
- SQLite: many readers at once, one writer at a time. Set `journal_mode=WAL`, `busy_timeout=5000`, `synchronous=NORMAL`, `foreign_keys=ON`; keep write transactions short (`BEGIN IMMEDIATE`), with password hashing and file handling outside them.
- Same blueprint edited twice: each save sends its `base_version`. If it is stale, reject with a conflict, keep the user's text in the form and show the newer version. M2 collaboration and the M3 API use the same check.
- Limits: one server with a local disk (no network share). All SQL sits in an async data layer (`src/libs/db.ts` plus repositories) so PostgreSQL can replace it later.

**Pages**
- `/` landing page: what BlueprintHub is, feature highlights, latest changelog entries (read from `CHANGELOG.md`), public blueprint list.
- `/create` paste form; `/blueprint/:slug` viewer; `/search`.
- `/portal` (signed in, guests included): all your blueprints, any visibility, filtered by workspace, project, type and visibility; manage workspaces and projects; edit, delete, profile and theme settings. Stars and forks appear here in M2.
- `/admin` (maintainers only, everyone else gets 404):
  - Users: search, ban and unban. A ban ends their sessions, blocks sign-in and hides their public content.
  - Blueprints: flag anomalies (does not parse as a graph, oversized, duplicate paste, link spam, very fast posting), then review, hide, delete or restore.
  - Cleanup: expired blueprints, old sessions and reset tokens, empty guest accounts, orphaned uploads, purge of items deleted over 30 days ago. Shows a preview count and asks to confirm.
  - Backup and export: consistent snapshot with `VACUUM INTO`, download it or keep timestamped copies on disk, plus a JSON export without password hashes. The full snapshot holds hashes and emails, so it asks for your password again.
  - Contact and feedback inbox, and a log of every admin action.
- The first maintainer is made from the server: `npm run admin:promote -- <email>`. No sign-up can grant it.

**Features**
- Accounts: register, login, password reset (link printed to the console when no SMTP is set), profile, avatar.
- Guest login: a temporary account that can post public/unlisted, and can later be upgraded keeping its posts.
- Google login: hidden until `GOOGLE_CLIENT_ID`/`SECRET` are set. You create the OAuth client.
- Workspaces > projects > blueprints. Public, unlisted, private; the most restrictive of the three levels wins.
- Paste, view, edit, delete. Copy-to-clipboard code. Every save writes a new version.
- Engine dropdown 4.0-5.9 (one config list). Graph type auto-detected.
- Class tag (Actor, Pawn, Character, GameInstance, GameMode, PlayerController, ActorComponent, Widget, AnimInstance, other) and free tags.
- Markdown description (README style, raw HTML disabled).
- Search with filters: text, type, engine, class, tag, author; sort newest or most viewed.
- Theme: dark/light, accent color picker, icon color dropdown, saved locally and on the account. Elegant futuristic style, SVG logo and icons.
- Header, footer, how-to page, terms, privacy (drafts for you to review), contact, feedback, Discord link from `.env`.
- Security: scrypt passwords, CSRF, rate limits, paste size limit, safe upload checks.

**Accepted suggestions in M1**
- Report button on each blueprint, feeding a moderation queue in `/admin`.
- Secret scan on paste: likely API keys, tokens and credentialed URLs in string pins trigger a warning the user must confirm before saving.
- Automatic database backup on a schedule (interval and number kept set in `.env`).

**Docs:** `README.md`, `CHANGELOG.md`, `FEATURES.md`, `docs/DEV_GUIDE.md` (with reasoning), `docs/USER_GUIDE.md`, `docs/IMPROVEMENTS.md`, `docs/HANDOFF.md`, project `CLAUDE.md`. `git init` with a local commit, no push.

## Later milestones (one fresh session each)
- **M2 social:** stars and forks with your own categories, comments, most stars / most discussed, collaborators shown on the page, collaborative editing with history and diff, links between related blueprints (detected from asset references, plus manual), image upload and video link, embed code, share as image. Also: variable and dependency summary, "needs engine X or newer" warning, shareable collections, Discord link preview cards with a graph thumbnail, follow authors and tags with notifications.
- **M3 API and MCP:** API keys, REST CRUD with OpenAPI docs, MCP server (search, read, create, update, delete, fork, star) over the same functions.
- **M4 UE plugin:** separate local repo, C++ editor plugin, UE 5.6-5.9. A toolbar/context-menu action exports the selected nodes to clipboard text and posts it with your API key. Later versions added afterwards.

## Later: other graph types in the node export (not scheduled)
The Add node menu has Blueprint and material nodes only. For each type below: export its nodes
(`tools/ue-export`), check the viewer draws them against real copy-paste samples, then add wiring rules and menu entries.
Suggested order: Animation (pins closest to Blueprint's), PCG, then the rest.
- **Animation:** nodes crash the export on an event graph; create them on a real Anim Blueprint's anim graph.
- **PCG:** enable the plugin in the export project and walk its node classes.
- **Behavior Tree:** task, decorator and service classes; drawn and connected as a tree, not by pins.
- **Niagara** and **MetaSound:** enable the plugins; MetaSound nodes come from its own registry.

## Verification (M1)
- `npm test` (`node:test` + `fastify.inject`): auth, guest upgrade, visibility rules for owner/other/anonymous, CRUD, versions, search filters, CSRF, admin access denied to non-maintainers, ban, cleanup, and a backup that opens and restores.
- Load test (`test/load`): many simultaneous saves against a running server; all succeed, none lost, report the timings. Two saves from the same base version: one succeeds, one gets a conflict.
- `npm run dev`, then in the built-in browser with test accounts: register, paste sample graphs (Blueprint and Material, plus other types if samples are available), resize and fullscreen the viewer, switch theme and accent, search, check a private post is hidden when logged out.
- Not verifiable here: Docker build (Docker not installed) and Google login (needs your client ID).
