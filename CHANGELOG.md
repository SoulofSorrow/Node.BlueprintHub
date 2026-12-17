# Changelog

## Unreleased

- Removed the third-party footer credit and notice file; the graph viewer now lives in `public/vendor/graph-render/` with its MIT licence.
- Scrolling over a graph now zooms it, with no Ctrl key needed.
- First part of our own graph viewer, tried with `?viewer=new`: engine-style nodes with a "Target is …" line.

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
