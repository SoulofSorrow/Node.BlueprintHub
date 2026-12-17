# Changelog

## Unreleased

- Removed the third-party footer credit and notice file; the graph viewer now lives in `public/vendor/graph-render/` with its MIT licence.
- Scrolling over a graph now zooms it, with no Ctrl key needed.
- Right-clicking a graph no longer opens the browser menu.
- Pin tooltips on hover, node comment bubbles, variable nodes drawn like the editor, and a mark on replicated events.
- `npm run sync:engine-style` pulls the viewer's colours, icons, symbols, sizes and images from an installed engine.
- A "Replicated variables" field: list them and their Get and Set nodes show the replication mark.
- Our own graph viewer is now the default (`?viewer=old` shows the previous one): engine-style nodes with a "Target is …" line.
- The viewer follows the editor's colours, text sizes and node and pin images (`public/img/engine/`, Epic Games); comparisons, math and array functions draw as compact nodes.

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
