# Changelog

## 0.3.0: graph viewer and editor (2026-12-17)

- Our own graph viewer, drawn like Unreal's: node shapes, colours, icons, pins, comments and enum names.
- Edit graphs in the browser: move, wire, delete and paste nodes, undo and redo, and save a new version.
- Change values on the graph: checkboxes, text and number boxes, enum lists and a node's raw text.
- Keep event graphs, functions, macros, the widget designer and C++ files in one blueprint.
- New graph types: function, function library, macro library and Widget Blueprint.
- Link calls, casts and macros to other blueprints, and mark variables Replicated, RepNotify or with a default value.
- Save a graph as a PNG, switch wire styles, go fullscreen, and see what a pin is by hovering it.
- Download your data or delete your account; cards and sections fold on phones.
- Feedback opens a GitHub issue form; longer terms of service and privacy policy.
- Maintainers sign in with a two-factor code.

**Upgrading a server**

- Existing maintainers must enrol at `/admin/setup` with `ADMIN_KEY` before the admin pages open again.
  `admin:reset-2fa` covers a lost phone.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` replace `SMTP_URL` and `MAIL_FROM`.
- The default port is now 3024, and data lives in `blueprinthub` instead of `data` (Docker volume included).
  Move your old folder before starting.

## 0.2.0: social (2026-12-16)

- Stars and forks, filed in your own categories; comments; most starred and most discussed lists.
- Collaborators who can edit a blueprint with you, with a node-by-node comparison between versions.
- Related blueprints, suggested from shared assets or linked by hand.
- Images, video links, embed code, save as image and link preview cards with a picture of the graph.
- A list of the variables, functions and assets a graph needs, and the oldest engine that takes it.
- Shareable collections; follow authors and tags and get notifications.
- Fixed: a multipart form could skip the anti-forgery check on forms that take no file.

## 0.1.0: core site (2026-12-16)

- Paste Unreal graphs and view them in the browser: Blueprint, Material, Animation, Behavior Tree, Niagara, MetaSound, PCG.
- Accounts, guest access and optional Google sign-in.
- Workspaces and projects, with public, unlisted and private visibility.
- Version history with protection against overwriting someone else's save.
- Search by text, type, engine, class, tag and author.
- Dark and light themes with your own accent and icon colors.
- Maintainer tools: bans, reports, cleanup, backups.
- Rate limiting on every page, with tighter limits on forms.
