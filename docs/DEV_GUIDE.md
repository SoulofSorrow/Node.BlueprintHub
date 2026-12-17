# Developer guide

## Layout

| Path | Holds |
| --- | --- |
| `src/server.ts` | Boot and shutdown only |
| `src/app.ts` | Fastify setup: security hooks, limits, views, route registration |
| `src/routes/` | HTTP only: read the request, call a function, render |
| `src/functions/` | All rules and SQL. The API and MCP server (M3) must call these, not repeat them |
| `src/libs/` | Database, crypto, errors, mail, markdown, request helpers |
| `screens/` | Eta templates |
| `public/` | CSS, browser scripts, vendored graph viewer |
| `test/` | `node:test` suites and the load test |

No build step: Node 24 strips the types. That is why `tsconfig.json` sets `erasableSyntaxOnly`
(no enums, no constructor parameter properties) and imports end in `.ts`.

## Decisions and why

**One connection plus a queue** (`libs/db.ts`). `node:sqlite` is synchronous, but transaction callbacks are
`async`. Without the queue another request could run queries inside an open transaction. Rule: inside
`db.tx(async (q) => ...)` use only `q`. Calling `db.*` there waits for itself and hangs.

**Async interface over a synchronous driver.** So a PostgreSQL implementation can replace it. SQL is mostly
portable; FTS5, `instr`, `group_concat` and `VACUUM INTO` are not.

**Slow work stays outside transactions.** Password hashing happens first, then the write. One writer at a time
means a slow transaction stalls everyone.

**Stale saves are rejected** (`updateBlueprint`). Editors send `base_version`. The check and the write share one
transaction, so two saves cannot both pass.

**Visibility is computed in one place** (`EFFECTIVE` and `LISTABLE` in `functions/blueprints.ts`). Every new list
or read must go through `search`, `myBlueprints` or `getBlueprint`. A hidden item returns 404, not 403, so
slugs are not confirmed.

**CSRF token = HMAC(secret, visitor cookie | session cookie).** Nothing to store, and it works before sign-in.
Every POST needs `_csrf`. Multipart handlers must call `checkCsrf` themselves, and the token field must come
before the file in the form.

**Rate limits** are per address (`tight()` on a route, 300/min otherwise) and in memory. Failed logins are also
counted per account (`libs/limiter.ts`). The window is short so nobody can lock a user out for long.
With a proxy, `TRUST_PROXY=true` is required.

**Google sign-in never links by email alone.** Local email addresses are not verified, so an attacker could
register yours first and wait for you to "sign in with Google" into their account.

**Vendored viewer is minified** and used unmodified. Only `public/js/graph-viewer.js` talks to it. Restyle with
CSS; to change node drawing you need a new renderer behind that file.

## Known limits
- Windows queues about 200 new connections at once; a burst larger than that is refused before reaching the app.
  Measured: 180 users saving at the same moment, 1,800 saves, none lost (local machine, 2026-12-16).
- One instance only (local database file, in-memory limits).
- Email addresses are not verified.
- Avatars are not in database backups.

## Add a page
1. Function in `src/functions/` if it needs data.
2. Route in `src/routes/`, ending in `reply.page('pages/name', { title })`.
3. Template starting with `<% layout('/partials/layout') %>`. Use `<%= %>` (escaped); `<%~ %>` only for
   partials and already-sanitised HTML.
4. Test in `test/`.

## Change the database
Append a new entry to `libs/migrations.ts`. Never edit a shipped one.
