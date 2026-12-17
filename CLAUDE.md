# BlueprintHub

Node 24 + Fastify + SQLite site for sharing Unreal Engine graphs. Read `docs/HANDOFF.md` first, then `docs/DEV_GUIDE.md`.

| Task | Command |
| --- | --- |
| Run | `npm run dev` |
| Test | `npm test` |
| Types | `npm run typecheck` |
| Load | `npm run test:load` |

Rules:
- Rules and SQL go in `src/functions/`; routes stay thin.
- Inside `db.tx` use only the `q` argument.
- Every list or read of blueprints goes through the visibility rules in `functions/blueprints.ts`.
- Never edit `public/vendor/`; never add Unreal engine assets.
- Keep README, CHANGELOG, FEATURES and both guides current.
- Commit author `ohmcodes <ohmcodes@gmail.com>`, trailer `Co-authored-by: Mark-Oasan <markoasan@gmail.com>`. No Claude co-author. Do not push without being asked.
